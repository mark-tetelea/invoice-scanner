import asyncio
import logging
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from PIL import Image
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app import appconfig, webhooks
from app.auth import get_current_user, require_permission
from app.config import settings
from app.database import async_session, get_db
from app.models import FieldCorrection, Invoice, InvoicePage, InvoiceStatus, LineItem, User, VendorTemplate
from app.permissions import check_invoice_actionable
from app.pipeline import extraction, ocr, preprocessing, teach, validation
from app.schemas import InvoiceListOut, InvoiceOut, InvoiceUpdate, TeachRequest

router = APIRouter(prefix="/invoices", tags=["invoices"])
log = logging.getLogger("invoice_scanner.invoices")


def _pages_from_path(path: str) -> list[tuple[Image.Image, Image.Image]]:
    """Returns one (display, ocr) image pair per page - a PDF contributes one pair
    per page, any other file type exactly one. Leaves `path` itself in place.
    Synchronous (Tesseract orientation check) - see add_invoice_from_file."""
    if Path(path).suffix.lower() == ".pdf":
        pairs = []
        for page_index in range(preprocessing.pdf_page_count(path)):
            page_path = os.path.join(settings.upload_dir, f"{uuid.uuid4()}.jpg")
            preprocessing.render_pdf_page(path, page_index, page_path)
            pairs.append(preprocessing.preprocess(page_path))
            os.remove(page_path)
        return pairs
    return [preprocessing.preprocess(path)]


def _bytes_to_page_images(filename: str | None, contents: bytes) -> list[tuple[Image.Image, Image.Image]]:
    ext = Path(filename or "invoice.jpg").suffix.lower() or ".jpg"
    raw_path = os.path.join(settings.upload_dir, f"{uuid.uuid4()}{ext}")
    with open(raw_path, "wb") as f:
        f.write(contents)
    try:
        return _pages_from_path(raw_path)
    finally:
        os.remove(raw_path)


def _check_upload_size(total_bytes: int) -> None:
    limit_mb = settings.max_upload_mb
    if limit_mb > 0 and total_bytes > limit_mb * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=(
                f"This upload is {total_bytes / (1024 * 1024):.1f} MB - the limit is {limit_mb} MB. "
                "Send fewer or smaller files (an administrator can raise MAX_UPLOAD_MB)."
            ),
        )


async def create_invoice(
    db: AsyncSession,
    page_pairs: list[tuple[Image.Image, Image.Image]],
    original_filename: str,
    uploaded_by: str | None,
) -> Invoice:
    """Stores the page images and adds a `processing` invoice for them. The
    caller schedules `_process_invoice` (OCR + extraction) to fill it in."""
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    # Store the color, same-size-as-OCR preprocessed image for each page — same
    # orientation/crop as what OCR read (so click-to-teach coordinates line up),
    # but keeps original color instead of the grayscale OCR view, for readability.
    # The background task re-derives the OCR view from these saved images.
    page_paths = []
    for display_image, _ in page_pairs:
        page_path = os.path.join(settings.upload_dir, f"{uuid.uuid4()}.jpg")
        display_image.convert("RGB").save(page_path, "JPEG", quality=90)
        page_paths.append(page_path)

    cfg = await appconfig.get_config(db)
    invoice = Invoice(
        original_filename=original_filename,
        storage_path=page_paths[0],
        uploaded_by=uploaded_by,
        currency=cfg.default_currency or None,
        extracted_fields={},
        field_confidence={},
        validation_warnings=[],
        validation_errors=[],
        status=InvoiceStatus.processing,
    )
    for page_number, page_path in enumerate(page_paths[1:], start=2):
        invoice.pages.append(InvoicePage(page_number=page_number, storage_path=page_path))

    db.add(invoice)
    await db.commit()
    await db.refresh(invoice, attribute_names=["line_items", "pages"])
    return invoice


async def add_invoice_from_file(
    db: AsyncSession, background_tasks: BackgroundTasks, path: str, uploaded_by: str | None
) -> Invoice:
    """Same as an upload, but for a file already on disk (used for the sample
    invoices). The file itself is left untouched."""
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    page_pairs = await asyncio.to_thread(_pages_from_path, path)
    invoice = await create_invoice(db, page_pairs, Path(path).name, uploaded_by)
    background_tasks.add_task(_process_invoice, invoice.id)
    return invoice


@router.post("", response_model=InvoiceOut)
async def upload_invoice(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    # Set by the Telegram bot to the sender's Telegram ID, so the invoice can be
    # attributed to the real person (via User.telegram_id) instead of the bot's
    # shared login. Any other client just omits this.
    telegram_user_id: int | None = Form(None),
    current: User = Depends(require_permission("view")),
    db: AsyncSession = Depends(get_db),
):
    """Saves the uploaded page images and returns immediately with a `processing`
    invoice. The slow work (OCR + LLM extraction) runs in the background via
    `_process_invoice`, which flips the invoice to `pending`/`approved` when done.
    Clients poll the invoice/queue to see it fill in."""
    # Cheap check first (sizes known from the multipart parser), exact one after reading.
    _check_upload_size(sum(f.size or 0 for f in files))
    contents = [await f.read() for f in files]
    _check_upload_size(sum(len(c) for c in contents))

    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    page_pairs: list[tuple[Image.Image, Image.Image]] = []
    for f, data in zip(files, contents):
        page_pairs.extend(_bytes_to_page_images(f.filename, data))

    if not page_pairs:
        raise HTTPException(status_code=400, detail="No pages found in the uploaded file(s)")

    page_count = len(page_pairs)
    if len(files) == 1 and page_count == 1:
        original_filename = files[0].filename or "invoice"
    else:
        original_filename = f"{files[0].filename or 'invoice'} (+{page_count - 1} more page{'s' if page_count != 2 else ''})"

    uploaded_by = current.username
    if telegram_user_id is not None:
        result = await db.execute(select(User).where(User.telegram_id == telegram_user_id))
        linked_user = result.scalar_one_or_none()
        if linked_user is not None:
            uploaded_by = linked_user.username

    invoice = await create_invoice(db, page_pairs, original_filename, uploaded_by)
    background_tasks.add_task(_process_invoice, invoice.id)
    return invoice


def _locate_evidence_boxes(page_paths: list[str], evidence: dict) -> dict:
    """For each field with an evidence snippet, find its bounding box on the first
    page where it matches. Box coordinates are in the stored image's pixel space
    (same space click-to-teach uses); `page` is the 0-based index into
    [main image, *extra pages]. Synchronous — call via asyncio.to_thread."""
    remaining = {k: v for k, v in evidence.items() if isinstance(v, str) and v.strip()}
    boxes: dict = {}
    for page_index, path in enumerate(page_paths):
        if not remaining:
            break
        if not os.path.exists(path):
            continue
        display_image = Image.open(path).convert("RGB")
        ocr_image = preprocessing.enhance_contrast(display_image)
        words = teach.get_words(ocr_image)
        found = teach.locate_evidence(words, remaining)
        for field_name, box in found.items():
            boxes[field_name] = {"page": page_index, **box}
            remaining.pop(field_name, None)
    return boxes


def _ocr_pages(page_paths: list[str]) -> list[str]:
    """Reads each stored page image and runs OCR. Synchronous (blocking) — call
    via asyncio.to_thread from the async background worker."""
    ocr_adapter = ocr.get_ocr_adapter()
    texts = []
    for path in page_paths:
        if not os.path.exists(path):
            continue
        display_image = Image.open(path).convert("RGB")
        ocr_image = preprocessing.enhance_contrast(display_image)
        texts.append(ocr_adapter.extract_text(ocr_image))
    return texts


async def _process_invoice(invoice_id: str) -> None:
    """Background worker: OCR + extraction + validation + auto-approve, run after
    the upload response is already sent. Uses its own DB session because the
    request's session is closed once the response returns."""
    async with async_session() as db:
        invoice = await _get_or_none(db, invoice_id)
        if invoice is None:
            return
        try:
            page_paths = [invoice.storage_path] + [p.storage_path for p in invoice.pages]
            # OCR is CPU/IO-bound and synchronous — run it off the event loop so
            # queue polling and other requests stay responsive while it works.
            page_texts = await asyncio.to_thread(_ocr_pages, page_paths)
            text = "\n\n--- page break ---\n\n".join(page_texts)

            app_settings = await appconfig.get_settings_row(db)
            cfg = appconfig.parse_config(app_settings.config)
            ai = appconfig.resolved_ai(cfg)
            custom_fields = app_settings.custom_fields or []

            templates = await _load_templates(db)
            vendor_name = extraction.detect_vendor(text, templates)
            extraction_failed = False
            extraction_note = ""
            field_confidence: dict = {}
            if vendor_name:
                fields, field_confidence = extraction.extract_with_template(text, templates[vendor_name])
            else:
                # Vision first (reads the actual page images - far more reliable on
                # photos than OCR text), then the OCR-text LLM path, then blank.
                fields = None
                if ai.enabled and ai.vision_enabled:
                    try:
                        fields, field_confidence = await extraction.extract_with_vision(
                            ai, page_paths, custom_fields
                        )
                    except Exception as exc:
                        log.warning("Vision extraction failed for %s: %s", invoice_id, exc)
                        fields = None
                if fields is None and ai.enabled:
                    try:
                        fields, field_confidence = await extraction.extract_with_llm(ai, text, custom_fields)
                    except Exception as exc:
                        log.warning("Text extraction failed for %s: %s", invoice_id, exc)
                        fields = None
                        extraction_note = "Automatic extraction was unavailable - all fields need manual entry"
                if fields is None:
                    if not extraction_note:
                        extraction_note = (
                            "No AI provider is set up - enter the fields by hand, or use "
                            "Drag and show to teach a template for this supplier"
                        )
                    fields = {field: None for field in extraction.EXTRACTION_FIELDS}
                    fields["line_items"] = []
                    fields["evidence"] = {}
                    extraction_failed = True
                if not extraction_failed and fields.get("vendor_name"):
                    await _save_template(db, fields["vendor_name"], fields)

            fields["currency"] = fields.get("currency") or cfg.default_currency or None

            # Locate each field's evidence snippet on the page images so the UI can
            # highlight where a value was read from. Best-effort: unmatched fields
            # just have no box. Runs off the event loop (Tesseract word data).
            if not extraction_failed and fields.get("evidence"):
                try:
                    fields["boxes"] = await asyncio.to_thread(
                        _locate_evidence_boxes, page_paths, fields["evidence"]
                    )
                except Exception:
                    fields["boxes"] = {}

            existing_keys = await _existing_keys(db, cfg.rules.duplicate_check, exclude_id=invoice_id)
            warnings, errors = validation.validate_invoice(fields, existing_keys, cfg.rules)
            if extraction_failed:
                warnings.insert(0, extraction_note)

            # Auto-approve if enabled and all standard field confidences meet threshold
            auto_approved = False
            if (
                app_settings.auto_approve_enabled
                and not errors
                and not extraction_failed
                and field_confidence
            ):
                threshold = app_settings.auto_approve_threshold
                checked = set(cfg.rules.required_fields) | {
                    "vendor_name", "invoice_number", "invoice_date", "total_amount"
                }
                auto_approved = all(field_confidence.get(f, 0.0) >= threshold for f in checked)

            now = datetime.now(timezone.utc)
            invoice.vendor_name = fields.get("vendor_name")
            invoice.invoice_number = fields.get("invoice_number")
            invoice.invoice_date = fields.get("invoice_date")
            invoice.total_amount = fields.get("total_amount")
            invoice.vat_amount = fields.get("vat_amount")
            invoice.currency = fields.get("currency")
            invoice.raw_ocr_text = text
            invoice.extracted_fields = fields
            invoice.field_confidence = field_confidence
            invoice.validation_warnings = warnings
            invoice.validation_errors = errors
            invoice.status = InvoiceStatus.approved if auto_approved else InvoiceStatus.pending
            invoice.approved_by = "auto-approve" if auto_approved else None
            invoice.approved_at = now if auto_approved else None
            invoice.decided_at = now if auto_approved else None
            for item in fields.get("line_items") or []:
                invoice.line_items.append(
                    LineItem(
                        description=item.get("description"),
                        quantity=item.get("quantity"),
                        unit_price=item.get("unit_price"),
                        line_total=item.get("line_total"),
                    )
                )
            await db.commit()
            await webhooks.send_invoice_event(cfg, "processed", invoice)
            if auto_approved:
                await webhooks.send_invoice_event(cfg, "approved", invoice)
        except Exception:
            # Don't leave the invoice stuck in `processing` — surface it for manual entry.
            await db.rollback()
            stuck = await db.get(Invoice, invoice_id)
            if stuck is not None:
                stuck.status = InvoiceStatus.pending
                stuck.validation_warnings = ["Automatic processing failed — please enter the fields manually."]
                await db.commit()


_SORT_COLUMNS = {"created_at": Invoice.created_at, "decided_at": Invoice.decided_at}


@router.get("", response_model=list[InvoiceListOut], dependencies=[Depends(require_permission("view"))])
async def list_invoices(
    status: list[InvoiceStatus] = Query(default=[]),
    sort_by: str = "created_at",
    order: str = "desc",
    db: AsyncSession = Depends(get_db),
):
    query = select(Invoice)
    if status:
        query = query.where(Invoice.status.in_(status))

    sort_column = _SORT_COLUMNS.get(sort_by, Invoice.created_at)
    query = query.order_by(sort_column.asc() if order == "asc" else sort_column.desc())

    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{invoice_id}", response_model=InvoiceOut, dependencies=[Depends(require_permission("view"))])
async def get_invoice(invoice_id: str, db: AsyncSession = Depends(get_db)):
    invoice = await _get_or_404(db, invoice_id)
    return invoice


@router.get("/{invoice_id}/image", dependencies=[Depends(require_permission("view"))])
async def get_invoice_image(invoice_id: str, db: AsyncSession = Depends(get_db)):
    invoice = await _get_or_404(db, invoice_id)
    if not os.path.exists(invoice.storage_path):
        raise HTTPException(status_code=404, detail="Invoice image not found on disk")
    return FileResponse(invoice.storage_path)


_THUMB_WIDTH = 96


@router.get("/{invoice_id}/thumbnail", dependencies=[Depends(require_permission("view"))])
async def get_invoice_thumbnail(invoice_id: str, db: AsyncSession = Depends(get_db)):
    """Small queue thumbnail, generated once beside the stored image and cached."""
    invoice = await _get_or_404(db, invoice_id)
    if not os.path.exists(invoice.storage_path):
        raise HTTPException(status_code=404, detail="Invoice image not found on disk")
    thumb_path = invoice.storage_path + ".thumb.jpg"
    if not os.path.exists(thumb_path):
        image = Image.open(invoice.storage_path).convert("RGB")
        scale = _THUMB_WIDTH / image.width
        image = image.resize((_THUMB_WIDTH, max(1, round(image.height * scale))))
        # Write to a temp file and rename into place — two concurrent requests
        # for the same not-yet-cached thumbnail would otherwise both write
        # thumb_path directly and a third request could read it mid-write.
        tmp_path = f"{thumb_path}.{uuid.uuid4()}.tmp"
        image.save(tmp_path, "JPEG", quality=70)
        os.replace(tmp_path, thumb_path)
    return FileResponse(thumb_path)


@router.get("/{invoice_id}/pages/{page_id}/image", dependencies=[Depends(require_permission("view"))])
async def get_invoice_page_image(invoice_id: str, page_id: str, db: AsyncSession = Depends(get_db)):
    invoice = await _get_or_404(db, invoice_id)
    page = next((p for p in invoice.pages if p.id == page_id), None)
    if page is None:
        raise HTTPException(status_code=404, detail="Page not found")
    if not os.path.exists(page.storage_path):
        raise HTTPException(status_code=404, detail="Page image not found on disk")
    return FileResponse(page.storage_path)


@router.patch("/{invoice_id}", response_model=InvoiceOut, dependencies=[Depends(require_permission("correct"))])
async def update_invoice(
    invoice_id: str,
    update: InvoiceUpdate,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    invoice = await _get_or_404(db, invoice_id)
    await check_invoice_actionable(db, invoice, current)
    changes = update.model_dump(exclude={"corrected_by"}, exclude_unset=True)
    for field_name, new_value in changes.items():
        old_value = getattr(invoice, field_name)
        if field_name in ("total_amount", "vat_amount") and old_value is not None and new_value is not None:
            # Decimal("1366.80") vs 1366.8: same amount, not a correction.
            changed = float(old_value) != float(new_value)
        else:
            changed = str(old_value) != str(new_value)
        if changed:
            db.add(
                FieldCorrection(
                    invoice_id=invoice.id,
                    field_name=field_name,
                    old_value=str(old_value) if old_value is not None else None,
                    new_value=str(new_value) if new_value is not None else None,
                    corrected_by=update.corrected_by,
                )
            )
            setattr(invoice, field_name, new_value)

    cfg = await appconfig.get_config(db)
    existing_keys = await _existing_keys(db, cfg.rules.duplicate_check, exclude_id=invoice.id)
    warnings, errors = validation.validate_invoice(
        {
            "invoice_number": invoice.invoice_number,
            "vendor_name": invoice.vendor_name,
            "invoice_date": invoice.invoice_date,
            "total_amount": invoice.total_amount,
            "vat_amount": invoice.vat_amount,
            "line_items": [
                {"line_total": li.line_total} for li in invoice.line_items
            ],
        },
        existing_keys,
        cfg.rules,
    )
    invoice.validation_warnings = warnings
    invoice.validation_errors = errors

    await db.commit()
    await db.refresh(invoice, attribute_names=["line_items", "pages"])
    return invoice


@router.post(
    "/{invoice_id}/teach", response_model=InvoiceOut, dependencies=[Depends(require_permission("correct"))]
)
async def teach_template(
    invoice_id: str,
    body: TeachRequest,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """A human drag-selects the correct text on the image instead of typing a fix —
    this updates the vendor's saved template so future invoices read it correctly too."""
    invoice = await _get_or_404(db, invoice_id)
    await check_invoice_actionable(db, invoice, current)
    # With no AI, a new supplier's invoice arrives with every field empty: showing
    # the supplier name is then the first step, and it starts the template.
    if not invoice.vendor_name and body.field_name != "vendor_name":
        raise HTTPException(
            status_code=400,
            detail="Show the supplier name first (or type it in and save), then the other fields",
        )

    page_path = invoice.storage_path
    if body.page_id:
        page = next((p for p in invoice.pages if p.id == body.page_id), None)
        if page is None:
            raise HTTPException(status_code=404, detail="Page not found")
        page_path = page.storage_path
    if not os.path.exists(page_path):
        raise HTTPException(status_code=404, detail="Invoice image not found on disk")

    image = Image.open(page_path).convert("RGB")
    # Re-derive the same grayscale+contrast view production OCR used — same size as
    # the stored color image, so word coordinates still line up with the user's click.
    ocr_image = preprocessing.enhance_contrast(image)
    words = teach.get_words(ocr_image)
    box = (body.x, body.y, body.x + body.width, body.y + body.height)
    selected = teach.words_in_box(words, box)
    if not selected:
        raise HTTPException(status_code=400, detail="No text found in the selected region")

    selected = teach.sort_reading_order(selected)
    selected_text = " ".join(w["text"] for w in selected)
    new_value = teach.normalize_value(body.field_name, selected_text)

    if body.field_name == "vendor_name" and not new_value:
        raise HTTPException(status_code=400, detail="No text found in the selected region")
    template_name = invoice.vendor_name or new_value
    result = await db.execute(select(VendorTemplate).where(VendorTemplate.vendor_name == template_name))
    template_row = result.scalar_one_or_none()
    if template_row is None:
        template_row = VendorTemplate(
            vendor_name=template_name,
            template={
                "vendor_name": template_name,
                "anchors": [template_name],
                "patterns": {},
            },
        )
        db.add(template_row)

    if body.field_name == "vendor_name":
        # Vendor name is matched by the template's anchor, not a regex pattern —
        # extract_with_template always copies it straight from template.vendor_name.
        # Fixing it means renaming the template's anchor, not adding a pattern.
        template_row.vendor_name = new_value
        template_row.template = {**template_row.template, "vendor_name": new_value, "anchors": [new_value]}
    else:
        label = teach.find_label(words, selected)
        pattern = teach.build_pattern(body.field_name, label)
        patterns = dict(template_row.template.get("patterns", {}))
        patterns[body.field_name] = pattern
        template_row.template = {**template_row.template, "patterns": patterns}

    old_value = getattr(invoice, body.field_name, None)
    if str(old_value) != str(new_value):
        db.add(
            FieldCorrection(
                invoice_id=invoice.id,
                field_name=body.field_name,
                old_value=str(old_value) if old_value is not None else None,
                new_value=str(new_value) if new_value is not None else None,
                corrected_by="teach-template",
            )
        )
    setattr(invoice, body.field_name, new_value)

    cfg = await appconfig.get_config(db)
    existing_keys = await _existing_keys(db, cfg.rules.duplicate_check, exclude_id=invoice.id)
    warnings, errors = validation.validate_invoice(
        {
            "invoice_number": invoice.invoice_number,
            "vendor_name": invoice.vendor_name,
            "invoice_date": invoice.invoice_date,
            "total_amount": invoice.total_amount,
            "vat_amount": invoice.vat_amount,
            "line_items": [{"line_total": li.line_total} for li in invoice.line_items],
        },
        existing_keys,
        cfg.rules,
    )
    invoice.validation_warnings = warnings
    invoice.validation_errors = errors

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Another template already uses that supplier name")
    await db.refresh(invoice, attribute_names=["line_items", "pages"])
    return invoice


@router.delete("/{invoice_id}", status_code=204, dependencies=[Depends(require_permission("delete"))])
async def delete_invoice(
    invoice_id: str,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Locked so a concurrent approve/reject on this invoice can't commit against
    # a row that's about to be deleted out from under it (or vice versa).
    result = await db.execute(
        select(Invoice)
        .where(Invoice.id == invoice_id)
        .options(selectinload(Invoice.line_items), selectinload(Invoice.pages))
        .with_for_update()
    )
    invoice = result.scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    await check_invoice_actionable(db, invoice, current)
    for path in (invoice.storage_path, invoice.storage_path + ".thumb.jpg"):
        if os.path.exists(path):
            os.remove(path)
    for page in invoice.pages:
        if os.path.exists(page.storage_path):
            os.remove(page.storage_path)
    await db.delete(invoice)
    await db.commit()


async def _get_or_none(db: AsyncSession, invoice_id: str) -> Invoice | None:
    result = await db.execute(
        select(Invoice)
        .where(Invoice.id == invoice_id)
        .options(selectinload(Invoice.line_items), selectinload(Invoice.pages))
    )
    return result.scalar_one_or_none()


async def _get_or_404(db: AsyncSession, invoice_id: str) -> Invoice:
    invoice = await _get_or_none(db, invoice_id)
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return invoice


async def _existing_keys(db: AsyncSession, mode: str, exclude_id: str | None = None) -> set[tuple]:
    """Duplicate-check keys (see validation.duplicate_key) of every other invoice."""
    if mode == "off":
        return set()
    query = select(Invoice.vendor_name, Invoice.invoice_number).where(Invoice.invoice_number.is_not(None))
    if exclude_id:
        query = query.where(Invoice.id != exclude_id)
    result = await db.execute(query)
    keys = set()
    for vendor, number in result.all():
        key = validation.duplicate_key(vendor, number, mode)
        if key is not None:
            keys.add(key)
    return keys


async def _load_templates(db: AsyncSession) -> dict[str, dict]:
    result = await db.execute(select(VendorTemplate))
    return {row.vendor_name: row.template for row in result.scalars().all()}


async def _save_template(db: AsyncSession, vendor_name: str, fields: dict) -> None:
    # ON CONFLICT DO NOTHING instead of check-then-insert: two invoices from the
    # same brand-new vendor processed concurrently would otherwise both pass the
    # "no existing template" check, and the second's insert would raise
    # IntegrityError at the caller's commit — rolling back that invoice's
    # already-successful extraction along with it.
    template = extraction.build_template_from_extraction(vendor_name, fields)
    stmt = (
        pg_insert(VendorTemplate)
        .values(vendor_name=vendor_name, template=template)
        .on_conflict_do_nothing(index_elements=["vendor_name"])
    )
    await db.execute(stmt)
