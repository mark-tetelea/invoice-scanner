"""Outgoing webhooks: POST a JSON event to a URL of your choice when an invoice
is approved, rejected or finished processing. Use it to feed an ERP, an
accounting tool, n8n / Zapier / Make, a Slack bot - anything that accepts HTTP.

Each request carries:
  X-InvoiceScanner-Event:      approved | rejected | processed | test
  X-InvoiceScanner-Signature:  sha256=<hex HMAC of the raw body>  (only if a secret is set)

Verify the signature by computing HMAC-SHA256(secret, raw_body) yourself.
Delivery is best-effort: one attempt, 10 s timeout, failures are logged.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
from datetime import datetime, timezone

import httpx

from app.appconfig import AppConfig
from app.models import Invoice

log = logging.getLogger("invoice_scanner.webhooks")


def invoice_payload(invoice: Invoice) -> dict:
    custom = {
        k: v
        for k, v in (invoice.extracted_fields or {}).items()
        if k not in ("evidence", "boxes", "line_items")
        and k not in {"vendor_name", "invoice_number", "invoice_date", "total_amount", "vat_amount", "currency"}
    }
    return {
        "id": invoice.id,
        "status": invoice.status.value if hasattr(invoice.status, "value") else str(invoice.status),
        "vendor_name": invoice.vendor_name,
        "invoice_number": invoice.invoice_number,
        "invoice_date": invoice.invoice_date,
        "total_amount": float(invoice.total_amount) if invoice.total_amount is not None else None,
        "vat_amount": float(invoice.vat_amount) if invoice.vat_amount is not None else None,
        "currency": invoice.currency,
        "custom_fields": custom,
        "line_items": [
            {
                "description": li.description,
                "quantity": float(li.quantity) if li.quantity is not None else None,
                "unit_price": float(li.unit_price) if li.unit_price is not None else None,
                "line_total": float(li.line_total) if li.line_total is not None else None,
            }
            for li in (invoice.line_items or [])
        ],
        "uploaded_by": invoice.uploaded_by,
        "decided_by": invoice.approved_by,
        "rejection_code": invoice.rejection_code,
        "rejection_reason": invoice.rejection_reason,
        "created_at": invoice.created_at.isoformat() if invoice.created_at else None,
        "decided_at": invoice.decided_at.isoformat() if invoice.decided_at else None,
        "warnings": invoice.validation_warnings or [],
        "errors": invoice.validation_errors or [],
    }


async def deliver(cfg: AppConfig, event: str, data: dict) -> tuple[bool, str]:
    url = cfg.integrations.webhook_url
    if not url:
        return False, "No webhook URL configured"
    body = json.dumps(
        {"event": event, "sent_at": datetime.now(timezone.utc).isoformat(), "data": data},
        ensure_ascii=False,
        default=str,
    ).encode()
    headers = {"Content-Type": "application/json", "X-InvoiceScanner-Event": event}
    secret = cfg.integrations.webhook_secret
    if secret:
        digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
        headers["X-InvoiceScanner-Signature"] = f"sha256={digest}"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(url, content=body, headers=headers)
    except httpx.HTTPError as exc:
        log.warning("Webhook %s to %s failed: %s", event, url, exc)
        return False, f"Could not reach {url}: {exc.__class__.__name__}"
    if response.status_code >= 400:
        log.warning("Webhook %s to %s returned %s", event, url, response.status_code)
        return False, f"{url} answered {response.status_code}"
    return True, f"{url} answered {response.status_code}"


async def send_invoice_event(cfg: AppConfig, event: str, invoice: Invoice) -> None:
    """Fire-and-forget helper for routers; never raises."""
    if not cfg.integrations.webhook_url or event not in cfg.integrations.webhook_events:
        return
    try:
        await deliver(cfg, event, invoice_payload(invoice))
    except Exception:  # pragma: no cover - a webhook must never break approval
        log.exception("Webhook %s crashed", event)
