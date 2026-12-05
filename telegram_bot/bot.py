"""Telegram bot front-end for invoice submission. Staff send a photo (or PDF) of
an invoice to the bot; it's forwarded to the same `/invoices` upload endpoint the
desktop/mobile apps use, then lands in the normal review queue.

Photos sent together as a Telegram album (same `media_group_id`) are buffered for
a short debounce window and submitted as one multi-page invoice, matching how the
web apps treat multiple files selected together.

Authorization is DB-backed, not env-var-based: a Telegram user may submit
invoices once an admin links their Telegram ID to an account on the Admin page
(the ID comes from this bot's own /whoami command). No bot restart or .env edit
needed to add someone — the bot checks the app's database on every message.
"""

import asyncio
import logging
import os

import httpx
from telegram import Update
from telegram.ext import ApplicationBuilder, CommandHandler, ContextTypes, MessageHandler, filters

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("invoice_telegram_bot")

TELEGRAM_BOT_TOKEN = os.environ["TELEGRAM_BOT_TOKEN"]
INVOICE_API_URL = os.environ.get("INVOICE_API_URL", "http://backend:8000/api").rstrip("/")
INVOICE_API_USERNAME = os.environ["INVOICE_API_USERNAME"]
INVOICE_API_PASSWORD = os.environ["INVOICE_API_PASSWORD"]
_API_AUTH = (INVOICE_API_USERNAME, INVOICE_API_PASSWORD)

_MEDIA_GROUP_DEBOUNCE_SECONDS = 1.5

# media_group_id -> {"files": [(bytes, filename, mime), ...], "message": Message, "task": Task}
_pending_groups: dict[str, dict] = {}


async def _linked_username(telegram_id: int) -> str | None:
    """Looks up whether this Telegram ID is linked to an account (set via the
    Admin page's Telegram ID field). Returns the linked username, or None if
    nobody has linked this ID yet — the caller treats None as "not authorized"."""
    async with httpx.AsyncClient(timeout=15) as client:
        try:
            response = await client.get(
                f"{INVOICE_API_URL}/users/by-telegram/{telegram_id}", auth=_API_AUTH
            )
        except Exception:
            logger.exception("Telegram ID lookup failed")
            return None
    if response.status_code == 404:
        return None
    response.raise_for_status()
    return response.json()["username"]


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.effective_message.reply_text(
        "Send a photo or PDF of an invoice and it'll be queued for review. "
        "Send multiple photos together (as an album) for a multi-page invoice.\n\n"
        "Not receiving a confirmation? Use /whoami and ask an admin to link your ID "
        "on the Admin page (Telegram ID field on your account)."
    )


async def whoami(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    user = update.effective_user
    linked = await _linked_username(user.id)
    status = f"linked to account \"{linked}\"" if linked else "not linked to any account yet"
    await update.effective_message.reply_text(
        f"Your Telegram user ID: {user.id}\n({status})\n\n"
        "Give this number to an admin — they paste it into the Telegram ID field "
        "on your account, on the Admin page."
    )


def _extract_file(update: Update) -> tuple[str, str, str] | None:
    """Returns (file_id, filename, mime_type) for the incoming photo/document, or None."""
    message = update.effective_message
    if message.photo:
        photo = message.photo[-1]
        return photo.file_id, f"{photo.file_unique_id}.jpg", "image/jpeg"
    if message.document:
        doc = message.document
        return doc.file_id, doc.file_name or f"{doc.file_unique_id}", doc.mime_type or "application/octet-stream"
    return None


async def _submit_invoice(files: list[tuple[bytes, str, str]], telegram_id: int, update: Update) -> None:
    message = update.effective_message
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                f"{INVOICE_API_URL}/invoices",
                auth=_API_AUTH,
                files=[("files", (name, data, mime)) for data, name, mime in files],
                data={"telegram_user_id": str(telegram_id)},
            )
        response.raise_for_status()
        page_note = f" ({len(files)} pages)" if len(files) > 1 else ""
        await message.reply_text(
            f"Received{page_note} — queued for processing. It'll appear in the review queue shortly."
        )
    except httpx.HTTPStatusError as exc:
        logger.exception("Upload rejected by API")
        await message.reply_text(f"Upload failed ({exc.response.status_code}). Ask an admin to check the logs.")
    except Exception:
        logger.exception("Upload failed")
        await message.reply_text("Something went wrong uploading that invoice. Please try again.")


async def _flush_group_after_delay(group_id: str, context: ContextTypes.DEFAULT_TYPE) -> None:
    await asyncio.sleep(_MEDIA_GROUP_DEBOUNCE_SECONDS)
    entry = _pending_groups.pop(group_id, None)
    if entry:
        await _submit_invoice(entry["files"], entry["telegram_id"], entry["update"])


async def handle_media(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    user = update.effective_user
    linked = await _linked_username(user.id)
    if linked is None:
        await update.effective_message.reply_text(
            f"You're not authorized to submit invoices. Your Telegram ID is {user.id} — "
            "ask an admin to paste it into the Telegram ID field on your account, on the Admin page."
        )
        return

    extracted = _extract_file(update)
    if extracted is None:
        return
    file_id, filename, mime = extracted

    tg_file = await context.bot.get_file(file_id)
    data = bytes(await tg_file.download_as_bytearray())

    group_id = update.effective_message.media_group_id
    if group_id is None:
        await _submit_invoice([(data, filename, mime)], user.id, update)
        return

    entry = _pending_groups.setdefault(group_id, {"files": [], "update": update, "telegram_id": user.id})
    entry["files"].append((data, filename, mime))
    existing_task = entry.get("task")
    if existing_task:
        existing_task.cancel()
    entry["task"] = asyncio.create_task(_flush_group_after_delay(group_id, context))


def main() -> None:
    app = ApplicationBuilder().token(TELEGRAM_BOT_TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("whoami", whoami))
    app.add_handler(MessageHandler(filters.PHOTO | filters.Document.IMAGE | filters.Document.PDF, handle_media))
    logger.info("Invoice Telegram bot starting (API: %s)", INVOICE_API_URL)
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
