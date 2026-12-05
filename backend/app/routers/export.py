"""CSV export of invoices - opens directly in Excel, LibreOffice or Google Sheets."""

import csv
import io
from datetime import date, datetime, time, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.appconfig import get_settings_row
from app.auth import require_permission
from app.database import get_db
from app.models import Invoice, InvoiceStatus

router = APIRouter(prefix="/export", tags=["export"])

_BASE_COLUMNS = [
    "id", "status", "vendor_name", "invoice_number", "invoice_date", "currency",
    "total_amount", "vat_amount",
]
_TAIL_COLUMNS = [
    "uploaded_by", "decided_by", "decided_at", "created_at", "rejection_code",
    "rejection_reason", "warnings", "original_filename",
]


def _fmt(value) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(value, list):
        return "; ".join(str(v) for v in value)
    return str(value)


@router.get("/invoices.csv", dependencies=[Depends(require_permission("view"))])
async def export_invoices(
    status: list[str] = Query(default=["approved"]),
    date_from: date | None = None,
    date_to: date | None = None,
    line_items: bool = False,
    db: AsyncSession = Depends(get_db),
):
    """One row per invoice (or per line item with `line_items=true`).
    `status` may repeat (`status=approved&status=rejected`); `status=all` means every status.
    `date_from`/`date_to` filter on the decision date (upload date for pending)."""
    if "all" in status:
        statuses: list[InvoiceStatus] = []
    else:
        try:
            statuses = [InvoiceStatus(s) for s in status]
        except ValueError:
            allowed = ", ".join(["all"] + [s.value for s in InvoiceStatus])
            raise HTTPException(status_code=422, detail=f"status must be one of: {allowed}")

    settings_row = await get_settings_row(db)
    custom_names = [f["name"] for f in (settings_row.custom_fields or []) if f.get("name")]

    query = select(Invoice).options(selectinload(Invoice.line_items)).order_by(Invoice.created_at)
    if statuses:
        query = query.where(Invoice.status.in_(statuses))
    invoices = (await db.execute(query)).scalars().all()

    def in_range(inv: Invoice) -> bool:
        when = inv.decided_at or inv.created_at
        if when is None:
            return True
        if date_from and when < datetime.combine(date_from, time.min, tzinfo=timezone.utc):
            return False
        if date_to and when > datetime.combine(date_to, time.max, tzinfo=timezone.utc):
            return False
        return True

    columns = _BASE_COLUMNS + custom_names + _TAIL_COLUMNS
    if line_items:
        columns += ["line_description", "line_quantity", "line_unit_price", "line_total"]

    buf = io.StringIO()
    buf.write("﻿")  # BOM so Excel detects UTF-8 (accents, Cyrillic...)
    writer = csv.writer(buf)
    writer.writerow(columns)
    for inv in filter(in_range, invoices):
        extracted = inv.extracted_fields or {}
        base = {
            "id": inv.id,
            "status": inv.status.value,
            "vendor_name": inv.vendor_name,
            "invoice_number": inv.invoice_number,
            "invoice_date": inv.invoice_date,
            "currency": inv.currency,
            "total_amount": inv.total_amount,
            "vat_amount": inv.vat_amount,
            "uploaded_by": inv.uploaded_by,
            "decided_by": inv.approved_by,
            "decided_at": inv.decided_at,
            "created_at": inv.created_at,
            "rejection_code": inv.rejection_code,
            "rejection_reason": inv.rejection_reason,
            "warnings": inv.validation_warnings,
            "original_filename": inv.original_filename,
        }
        for name in custom_names:
            base[name] = extracted.get(name)
        rows = [base]
        if line_items and inv.line_items:
            rows = [
                {
                    **base,
                    "line_description": li.description,
                    "line_quantity": li.quantity,
                    "line_unit_price": li.unit_price,
                    "line_total": li.line_total,
                }
                for li in inv.line_items
            ]
        for row in rows:
            writer.writerow([_fmt(row.get(col)) for col in columns])

    filename = f"invoices-{datetime.now().strftime('%Y%m%d-%H%M')}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
