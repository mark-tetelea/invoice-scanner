import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_admin, require_permission
from app.database import get_db
from app.models import VendorTemplate
from app.pipeline import teach
from app.schemas import VendorTemplateOut, VendorTemplateSimpleUpdate, VendorTemplateUpdate

router = APIRouter(prefix="/templates", tags=["templates"])

# Fields a non-technical user can configure per vendor, in display order.
SIMPLE_TEMPLATE_FIELDS = ["invoice_number", "invoice_date", "total_amount", "vat_amount", "currency"]


@router.get(
    "", response_model=list[VendorTemplateOut], dependencies=[Depends(require_permission("view"))]
)
async def list_templates(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(VendorTemplate).order_by(VendorTemplate.vendor_name))
    return result.scalars().all()


@router.patch(
    "/{template_id}",
    response_model=VendorTemplateOut,
    dependencies=[Depends(require_admin)],
)
async def update_template(
    template_id: str, body: VendorTemplateUpdate, db: AsyncSession = Depends(get_db)
):
    template = await db.get(VendorTemplate, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found")

    # Catch a broken regex here, at save time, instead of silently accepting it
    # and only finding out on the next invoice from this vendor when extraction
    # throws mid-request.
    patterns = body.template.get("patterns", {}) if isinstance(body.template, dict) else {}
    for field_name, pattern in patterns.items():
        if not pattern:
            continue
        try:
            re.compile(pattern)
        except re.error as exc:
            raise HTTPException(status_code=400, detail=f"Invalid pattern for '{field_name}': {exc}")

    template.template = body.template
    await db.commit()
    await db.refresh(template)
    return template


@router.put(
    "/{template_id}/simple",
    response_model=VendorTemplateOut,
    dependencies=[Depends(require_admin)],
)
async def update_template_simple(
    template_id: str, body: VendorTemplateSimpleUpdate, db: AsyncSession = Depends(get_db)
):
    """Friendly template edit. Rebuilds the extraction pattern for each field the
    user set a label for, and remembers the labels so the UI can show them back.
    Fields not included keep whatever they had (auto-built or taught)."""
    template = await db.get(VendorTemplate, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found")

    tmpl = dict(template.template or {})
    patterns = dict(tmpl.get("patterns", {}))
    labels = dict(tmpl.get("field_labels", {}))

    for field, label in body.field_labels.items():
        if field not in SIMPLE_TEMPLATE_FIELDS:
            continue
        label = (label or "").strip()
        if label:
            patterns[field] = teach.build_pattern(field, label)
            labels[field] = label
        else:
            # Cleared -> this field won't be auto-read for this vendor.
            patterns.pop(field, None)
            labels.pop(field, None)

    vendor_name = body.vendor_name.strip()
    recognize = (body.recognize_text or vendor_name).strip()
    if not vendor_name:
        raise HTTPException(status_code=400, detail="Supplier name cannot be empty")

    tmpl["vendor_name"] = vendor_name
    tmpl["anchors"] = [recognize] if recognize else []
    tmpl["patterns"] = patterns
    tmpl["field_labels"] = labels
    template.template = tmpl
    template.vendor_name = vendor_name

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Another template already uses that supplier name")
    await db.refresh(template)
    return template


@router.delete(
    "/{template_id}", status_code=204, dependencies=[Depends(require_admin)]
)
async def delete_template(template_id: str, db: AsyncSession = Depends(get_db)):
    template = await db.get(VendorTemplate, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found")
    await db.delete(template)
    await db.commit()
