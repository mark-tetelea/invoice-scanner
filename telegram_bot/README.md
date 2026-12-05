# Telegram bot (optional)

Staff can send a photo or PDF of an invoice to a Telegram bot instead of using
the mobile page. It lands in the normal Pending queue, under the sender's own
name. Photos sent together as one album become one multi-page invoice.

The bot only makes outgoing connections, so it needs no open port, domain or HTTPS.

## Set up

1. **Create the bot.** In Telegram, message [@BotFather](https://t.me/BotFather),
   send `/newbot` and copy the token it gives you.
2. **Create an account for the bot** on the Admin page (Users), for example
   `telegram-bot`. The "View" permission is enough.
3. **Add three lines to `.env`:**

   ```ini
   TELEGRAM_BOT_TOKEN=123456:ABC-your-token
   INVOICE_API_USERNAME=telegram-bot
   INVOICE_API_PASSWORD=the-bot-account-password
   ```

4. **Start it** together with the app:

   ```bash
   docker compose --profile telegram up -d
   ```

   Using HTTPS too? Name both profiles: `docker compose --profile https --profile telegram up -d`.

## Let people use it

The bot only accepts invoices from people linked to an account:

1. The person sends `/whoami` to the bot. It replies with their Telegram ID.
2. An admin opens the Admin page, finds that person's account and pastes the
   number into the **Telegram ID** field.

It works right away. No restart needed. Invoices they send show their name, not the bot's.

## Without Docker

Run `bot.py` with Python 3.12 and `pip install -r requirements.txt`, and set the
same three variables plus `INVOICE_API_URL`, the app's address followed by `/api`
(for example `http://127.0.0.1:8000/api`).

## If it doesn't answer

```bash
docker compose logs -f telegram_bot
```

Most often the token or the bot account's password in `.env` is wrong. Fix it,
then run the `up -d` command again.
