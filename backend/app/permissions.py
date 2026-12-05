"""Cross-cutting permission checks that don't fit app.auth's per-endpoint
permission-flag model, because they depend on invoice state rather than just
who the caller is."""

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AppSettings, Invoice, User


async def check_invoice_actionable(db: AsyncSession, invoice: Invoice, user: User) -> None:
    """When Settings' "restrict to uploader" is on, only the invoice's own
    uploader may approve/reject/correct/delete/teach it — no exception, not
    even for admins (a deliberate stricter lock, not part of the normal
    permission tiers). Invoices with no recorded uploader (uploaded_by is
    null) aren't restricted, since there's no uploader identity to compare
    against."""
    settings_row = await db.get(AppSettings, 1)
    if settings_row is None or not settings_row.restrict_actions_to_uploader:
        return
    if invoice.uploaded_by and invoice.uploaded_by != user.username:
        raise HTTPException(
            status_code=403,
            detail="Only the person who uploaded this invoice can act on it",
        )
