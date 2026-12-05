# Customizing Invoice Scanner

Almost everything is changed inside the app, with no restart. Three pages:

- **Customize** (admins only): look, AI, rules and webhooks. Saved in the database.
- **Settings** (gear icon at the top of the queue): custom fields, rejection codes,
  auto-approve, restrict to uploader. Anyone can open it; saving needs the
  **Approve** permission. "My rejection codes" can be changed by everyone.
- **Admin** (admins only): user accounts and their permissions.

At the end: [deeper changes for developers](#deeper-changes-for-developers).

---

## Customize → Look

### Name and logo

- **App name**: shown in the sidebar, the login screen and the browser tab. Up to 60 characters.
- **Logo**: PNG, JPG, WEBP or GIF, up to 2 MB. A wide, short image works best. It also
  becomes the browser tab icon. **Remove logo** goes back to the name only.

### Colors

Three colors, each with a picker and a hex box (`#302233` style):

| Color | Used for | Default |
|---|---|---|
| Accent | Upload button, selected invoice, active menu item | `#de727b` |
| Button | Approve, Save and other main buttons | `#a05b65` |
| Sidebar | The left menu and the top bar on phones | `#302233` |

Changes show on the page right away so you can try them; others see them after you
save. A warning appears if text on a color would be hard to read. **Reset to default
colors** brings back the Crimson King palette ([color-palette.md](color-palette.md)).

### Language and currency

- **Default language**: English, Romanian or Russian. Used until a person picks their
  own language; each browser remembers its choice.
- **Default currency**: a 3-letter code like `EUR`. Used when an invoice doesn't show
  its currency. Leave empty for none.

## Customize → AI reading

The AI is only used for suppliers without a saved template. Suppliers with a template
are never sent to it.

- **Provider**: None, OpenRouter, OpenAI, Anthropic Claude, Ollama, LM Studio, or any
  other OpenAI-compatible server. With **None**, invoices from new suppliers arrive with
  empty fields; fill them in, or teach a template.
- **Server address**: filled in for each provider. Ollama and LM Studio on the same
  computer as Docker are reached through `host.docker.internal`.
- **API key**: kept on the server and never shown again. **Remove saved key** clears it.
- **Model** and **Model for pictures**: the exact model names. Empty means the
  provider's default. The picture model must understand images.
- **Read straight from the picture**: sends the page images to the model (up to 8 pages,
  scaled to 1600 px). Much more accurate on phone photos. If it fails, the app sends the
  OCR text to the text model instead.
- **Extra instructions**: up to 4000 characters of plain notes added to the prompt,
  for example "Our invoices show dates as day/month/year."
- **Test connection**: sends a tiny request using what is in the form now, even before saving.

Anything left blank here falls back to the `LLM_*` variables in `.env`.

After a successful AI read, the app saves a starter template for that supplier, so the
next invoice from them is read without the AI.

## Customize → Rules

These checks run on every invoice after it is read. **Errors** block approval until
fixed. **Warnings** are shown in amber and don't block.

| Rule | What it does | Default |
|---|---|---|
| Required information | For each standard field: **Must have** (missing = error), **Nice to have** (missing = warning) or **Not checked**. | Must have: invoice number, total. Nice to have: supplier, date. |
| Duplicate invoices | **Same invoice number** anywhere, **same supplier and same number**, or **don't check**. A duplicate is an error. | Same invoice number |
| Check line items against the total | Adds up the line totals and compares with total minus VAT. A gap is a warning. | On |
| Allowed difference | Gap allowed for that check, in the invoice's currency. | 0.05 |
| VAT rates (%) | If set, VAT divided by the net amount must match one of the rates (within 0.6 points), else a warning. Empty skips this. | Empty |

VAT larger than the total is always an error.

## Customize → Connections (webhook)

When something happens to an invoice, the app POSTs its data as JSON to your URL.
Use it to feed an ERP, an accounting tool, n8n, Zapier, Make or your own script.

- **Address (URL)**: where to send. Empty sends nothing.
- **Secret** (optional): used to sign each message. Kept on the server, never shown again.
- **Send when**: any of `approved`, `rejected`, `processed` (reading finished and the
  invoice entered the queue). Default: approved and rejected.
- **Send test message**: sends a `test` event right away.

Delivery is one attempt with a 10-second timeout. Failures are logged, not retried.
An auto-approved invoice sends `processed` and then `approved`.

### Headers

```
Content-Type: application/json
X-InvoiceScanner-Event: approved | rejected | processed | test
X-InvoiceScanner-Signature: sha256=<hex HMAC-SHA256 of the raw body>   (only when a secret is set)
```

### Body

```json
{
  "event": "approved",
  "sent_at": "2026-03-12T10:15:00.123456+00:00",
  "data": {
    "id": "0b6c...-uuid",
    "status": "approved",
    "vendor_name": "Northwind Supplies",
    "invoice_number": "NW-2026-0142",
    "invoice_date": "2026-03-12",
    "total_amount": 1366.8,
    "vat_amount": 227.8,
    "currency": "EUR",
    "custom_fields": {"po_number": "PO-7781"},
    "line_items": [
      {"description": "Paper A4", "quantity": 10.0, "unit_price": 5.5, "line_total": 55.0}
    ],
    "uploaded_by": "anna",
    "decided_by": "admin",
    "rejection_code": null,
    "rejection_reason": null,
    "created_at": "2026-03-12T10:12:40+00:00",
    "decided_at": "2026-03-12T10:15:00+00:00",
    "warnings": [],
    "errors": []
  }
}
```

The `test` event's `data` is `{"message": "Test event from Invoice Scanner"}`.
`decided_by` is `auto-approve` for auto-approved invoices.

### Checking the signature (Python)

Compute the HMAC over the **raw** request body, before parsing the JSON:

```python
import hashlib
import hmac

SECRET = b"the secret from the Customize page"

def is_genuine(raw_body: bytes, signature_header: str) -> bool:
    expected = "sha256=" + hmac.new(SECRET, raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header or "")

# Flask:   is_genuine(request.get_data(), request.headers.get("X-InvoiceScanner-Signature"))
# FastAPI: is_genuine(await request.body(), request.headers.get("X-InvoiceScanner-Signature"))
```

---

## Settings page

### Auto-approve

Off by default. When on, an invoice is approved with no human review if:

- it has no errors, and the reading did not fail, and
- the confidence of supplier, number, date, total and every **Must have** field is at
  or above the **confidence threshold** (default 92%).

Template reads score 95% for each field they find, so with the default threshold a
fully taught supplier is auto-approved. Only turn this on if you trust your templates.

### Restrict to uploader

When on, only the person who uploaded an invoice can approve, reject, correct, teach
or delete it. There is no admin exception. Invoices with no recorded uploader are not
restricted.

### Rejection codes

When rejecting, a person picks a code and can add a note.

- **Shared rejection reason codes**: seen by everyone. Default: Duplicate Invoice,
  Amount Mismatch, Missing/Invalid Information.
- **My rejection reason codes**: only you see them.

### Custom extraction fields

Extra fields you want read from every invoice, for example `po_number` with the
description "Purchase order number, usually near the top". Each has a name and a
description for the AI.

- They are read by the AI only; templates don't read them.
- They appear on the review screen, in the webhook (`custom_fields`) and as extra
  columns in the CSV.

## Admin page: users and permissions

Each account has a username, password and any of these permissions:

| Permission | Allows |
|---|---|
| View | See invoices, upload, export CSV |
| Approve | Approve and reject; save the Settings page |
| Correct | Edit fields; teach templates by dragging on the invoice |
| Delete | Delete invoices |
| Admin | Everything, plus Customize, Admin and editing templates |

The first admin (from the setup page or `AUTH_USERNAME`/`AUTH_PASSWORD`) is
**protected**: it cannot be deleted, renamed or lose permissions. Only a protected
account can change other admins or make another account protected; a normal admin
can manage non-admin users and their own account. An account can also be linked to a Telegram user ID,
so invoices sent through the [Telegram bot](../telegram_bot/README.md) show that
person's name.

## CSV export

Use the **Export CSV** button on the Approved & Rejected page, or call the URL directly
(it uses the same login, so a browser or `curl -u user:password` works):

```
GET /api/export/invoices.csv
```

| Parameter | Values | Default |
|---|---|---|
| `status` | `approved`, `rejected`, `pending`, `processing`, or `all`. Repeat it for several: `status=approved&status=rejected`. | `approved` |
| `date_from`, `date_to` | `YYYY-MM-DD`. Filters on the decision date (upload date for undecided invoices). | none |
| `line_items` | `true` gives one row per line item instead of one per invoice. | `false` |

Example: `/api/export/invoices.csv?status=all&date_from=2026-01-01&line_items=true`

Columns: id, status, vendor_name, invoice_number, invoice_date, currency,
total_amount, vat_amount, then one column per custom field, then uploaded_by,
decided_by, decided_at, created_at, rejection_code, rejection_reason, warnings,
original_filename (plus the line_* columns with `line_items=true`). The file is UTF-8
with a BOM, so Excel shows accents and Cyrillic correctly.

---

## Deeper changes for developers

There is no frontend build step: edit a file, reload the browser. Backend changes need
`docker compose up -d --build`.

| What | Where |
|---|---|
| Colors, spacing, components | `frontend/shared/theme.css` (design tokens), then `frontend/desktop/style.css`, `frontend/mobile/style.css`, `frontend/setup/setup.css`. Guide: [design-system.md](design-system.md). |
| Runtime branding (applies Customize colors and name) | `frontend/shared/branding.js` |
| Interface text, all languages | `frontend/shared/i18n.js` |
| AI prompts | `_build_llm_prompt` and `_build_vision_prompt` in `backend/app/pipeline/extraction.py` |
| Template reading, number and date parsing | `backend/app/pipeline/extraction.py`, `backend/app/pipeline/teach.py` |
| Validation checks | `backend/app/pipeline/validation.py` |
| Settings shape and defaults | `backend/app/appconfig.py` (adding a field there needs no migration) |
| AI providers and their defaults | `PROVIDERS` in `backend/app/ai.py` |
| Another OCR engine | Subclass `OcrAdapter` in `backend/app/pipeline/ocr.py` and return it from `get_ocr_adapter()` |

### Adding a language

1. In `frontend/shared/i18n.js`, add the code and name to `LANG_NAMES`, for example
   `de: "Deutsch"`.
2. Add a `de: "..."` entry to each string in the same file. Missing ones fall back to
   English, so you can do it in steps.
3. In `backend/app/appconfig.py`, add the same code to `LANGUAGES`, so it can be the
   default language on the Customize and setup pages.
4. Optional: to read invoices in that language, add it to `OCR_LANGUAGES`
   (for example `eng+deu`). If it isn't in the image yet, add its Debian code to the
   `TESSERACT_LANGS` build argument in the `Dockerfile`.

See [architecture.md](architecture.md) for how the pieces fit together.
