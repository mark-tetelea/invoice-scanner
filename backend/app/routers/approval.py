from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import appconfig, webhooks
from app.auth import get_current_user, require_permission
from app.database import get_db
from app.models import Invoice, InvoiceStatus, User
from app.permissions import check_invoice_actionable
from app.schemas import ApproveRequest, InvoiceOut, RejectRequest

router = APIRouter(prefix="/invoices", tags=["approval"])


@router.post(
    "/{invoice_id}/approve",
    response_model=InvoiceOut,
    dependencies=[Depends(require_permission("approve"))],
)
async def approve_invoice(
    invoice_id: str,
    body: ApproveRequest,
    background_tasks: BackgroundTasks,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    invoice = await _get_pending_invoice(db, invoice_id)
    await check_invoice_actionable(db, invoice, current)
    if invoice.validation_errors:
        raise HTTPException(
            status_code=400,
            detail="Invoice has blocking validation errors and cannot be approved",
        )

    now = datetime.now(timezone.utc)
    invoice.status = InvoiceStatus.approved
    invoice.approved_by = body.approved_by or current.username
    invoice.approved_at = now
    invoice.decided_at = now
    await db.commit()
    await db.refresh(invoice, attribute_names=["line_items", "pages"])
    cfg = await appconfig.get_config(db)
    background_tasks.add_task(webhooks.send_invoice_event, cfg, "approved", invoice)
    return invoice


@router.post(
    "/{invoice_id}/reject",
    response_model=InvoiceOut,
    dependencies=[Depends(require_permission("approve"))],
)
async def reject_invoice(
    invoice_id: str,
    body: RejectRequest,
    background_tasks: BackgroundTasks,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    invoice = await _get_pending_invoice(db, invoice_id)
    await check_invoice_actionable(db, invoice, current)
    invoice.status = InvoiceStatus.rejected
    invoice.rejection_reason = body.reason
    invoice.rejection_code = body.rejection_code
    invoice.approved_by = body.rejected_by or current.username
    invoice.decided_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(invoice, attribute_names=["line_items", "pages"])
    cfg = await appconfig.get_config(db)
    background_tasks.add_task(webhooks.send_invoice_event, cfg, "rejected", invoice)
    return invoice


async def _get_pending_invoice(db: AsyncSession, invoice_id: str) -> Invoice:
    # FOR UPDATE serializes concurrent approve/reject/delete on the same invoice —
    # without it, two requests can both read "pending" and both commit, or an
    # approve can race a delete and return 200 for a row that's already gone.
    result = await db.execute(select(Invoice).where(Invoice.id == invoice_id).with_for_update())
    invoice = result.scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status != InvoiceStatus.pending:
        raise HTTPException(status_code=409, detail=f"Invoice is already {invoice.status.value}")
    return invoice
