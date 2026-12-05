# Architecture

A short tour of how Invoice Scanner is built, written from the code.

## Components

```mermaid
flowchart LR
    subgraph Browser
      D[Desktop pages<br>frontend/desktop]
      M[Phone capture<br>frontend/mobile]
      S[Setup page<br>frontend/setup]
    end
    T[Telegram bot<br>telegram_bot/] -->|HTTP API| B
    D & M & S -->|/api/...| B[FastAPI backend<br>backend/app]
    B --> P[(PostgreSQL)]
    B --> F[(Upload folder<br>/data/uploads)]
    B -.optional.-> AI[AI provider<br>cloud or local]
    B -.optional.-> W[Your webhook URL]
```

- **Backend**: one FastAPI app (`backend/app/main.py`). It serves the JSON API under
  `/api`, the static frontends under `/desktop`, `/mobile`, `/setup` and `/shared`,
  and `/health`. API docs are at `/api/docs`.
- **Frontends**: plain HTML, CSS and JavaScript, no build step. `/` redirects to
  `/setup/` until the first account exists, then to `/mobile/` for phones and
  `/desktop/` for everything else.
- **PostgreSQL**: all data and settings.
- **Upload folder** (`UPLOAD_DIR`, a Docker volume): page images and the logo.
- **Telegram bot** (optional, separate container): forwards photos and PDFs to the
  upload API, logged in as a normal account.

In Docker Compose these are the `db`, `backend`, and optional `caddy` (profile
`https`) and `telegram_bot` (profile `telegram`) services.

## Data flow of one invoice

1. **Upload** (`POST /api/invoices`, `routers/invoices.py`). Photos and PDFs are saved;
   each PDF page is rendered to a JPEG (PyMuPDF, 200 dpi). Several files in one upload
   become one invoice with several pages. Size is capped by `MAX_UPLOAD_MB`.
2. **Preprocessing** (`pipeline/preprocessing.py`). Orientation fix, deskew, crop to the
   content with a small margin. A color copy is kept for display and a grayscale,
   higher-contrast copy goes to OCR. The invoice is saved with status `processing` and
   the upload request returns; the rest runs in a background task.
3. **OCR** (`pipeline/ocr.py`). Tesseract reads each page twice, normal and
   color-inverted (to catch light text on colored boxes).
4. **Extraction** (`pipeline/extraction.py`):
   - If the OCR text contains a saved template's anchor (the supplier name) and that
     template has patterns, the template's regexes read the fields. No AI call.
   - Otherwise, if an AI provider is set up: the page images go to the vision model;
     if that fails, the OCR text goes to the text model. On success a starter template
     is saved for that supplier.
   - Otherwise the fields stay empty for a person to fill in.
   - Missing currency is filled from the default currency. Where possible, each value
     is located on the page image so the review screen can highlight it.
5. **Validation** (`pipeline/validation.py`). Required/recommended fields, duplicates,
   line items vs. total, VAT rate. Produces `validation_errors` (block approval) and
   `validation_warnings`.
6. **Auto-approve** (if turned on in Settings) or status `pending`. A `processed`
   webhook is sent.
7. **Review** on the desktop. A person corrects fields (each change is logged in
   `field_corrections`), can **teach** the template by dragging over a value
   (`pipeline/teach.py` turns the selection into a regex next to the nearest label),
   then approves or rejects (`routers/approval.py`). An `approved` or `rejected`
   webhook is sent.
8. **Export** as CSV (`routers/export.py`) or via the webhooks (`webhooks.py`).

If processing crashes, the invoice is put in `pending` with a warning, so it never
stays stuck in `processing`.

## Database tables

Defined in `backend/app/models.py`. Tables are created on startup with
`create_all`; columns added later are added by `ALTER TABLE ... IF NOT EXISTS`
statements in `main.py` (there is no separate migration tool).

| Table | Holds |
|---|---|
| `invoices` | One row per invoice: file path of page 1, uploader, the six standard fields, raw OCR text, `extracted_fields` (JSON, includes custom fields, evidence and highlight boxes), `field_confidence`, warnings, errors, status (`processing`, `pending`, `approved`, `rejected`), rejection code and reason, who decided and when. |
| `invoice_pages` | Pages 2 onward of multi-page invoices. |
| `line_items` | Description, quantity, unit price, line total per invoice. |
| `field_corrections` | Every field a person changed: old value, new value, who. |
| `vendor_templates` | One per supplier: anchors and one regex per field, as JSON. |
| `users` | Username, bcrypt password hash, permission flags, protected flag, Telegram ID, personal rejection codes. |
| `app_settings` | A single row (id 1): auto-approve, custom fields, shared rejection codes, restrict-to-uploader, and `config` (see below). |

## How settings are stored

Two layers:

1. **Environment variables** (`backend/app/config.py`, read from the environment or a
   `.env` file). Only what is needed before start: database URL, upload folder, upload
   limit, OCR languages, AI timeouts, the first admin, and starting values for name,
   language, currency and AI provider.
2. **`app_settings.config`**, one JSON document edited on the Customize page. Its shape
   and defaults are the Pydantic models in `backend/app/appconfig.py`: `branding`,
   `rules`, `ai`, `integrations` and `default_currency`.
   - Missing keys fall back to the model defaults, so a new option needs no migration.
   - A stored value that no longer validates is dropped back to its default instead of
     breaking the app.
   - Updates are merged section by section. Secrets (AI key, webhook secret) are never
     sent back to the browser; an empty value in an update keeps the saved one.
   - For AI settings, any blank value falls back to the `LLM_*` environment variables,
     then to the provider's built-in default (`resolve()` in `backend/app/ai.py`).

The older columns on `app_settings` (auto-approve, custom fields, rejection codes,
restrict to uploader) belong to the Settings page and are read and written through
`/api/settings`.

Public bits (name, colors, language, currency, logo URL, whether setup is needed) are
served without login as `/api/public-config.js`, loaded in each page's `<head>` so the
right colors show from the first paint.

## Authentication and permissions

- **Login**: HTTP Basic on every API request, checked against the `users` table
  (bcrypt). The web pages keep the login in the browser's local storage and send it
  with each request. Use HTTPS for anything beyond `localhost`.
- **First admin**: created by the setup page (only while no accounts exist; afterwards
  `/api/setup` answers 409), or from `AUTH_USERNAME`/`AUTH_PASSWORD` at startup.
- **Permissions** (`backend/app/auth.py`), checked per endpoint:

  | Flag | Endpoints |
  |---|---|
  | `can_view` | list and read invoices, upload, templates list, CSV export, read Settings |
  | `can_approve` | approve, reject, save Settings |
  | `can_correct` | edit fields, teach templates |
  | `can_delete` | delete invoices |
  | `is_admin` | all of the above, plus Customize (`/api/config`), users, template edits |

- **Protected accounts**: the first admin is protected. It cannot be deleted, renamed or
  lose permissions, and only a protected account can change other admins.
- **Restrict to uploader** (`backend/app/permissions.py`): when on, only an invoice's
  uploader may act on it, with no admin bypass.

## Pipeline modules

| Module | Job |
|---|---|
| `pipeline/preprocessing.py` | PDF to images, orientation, deskew, crop, contrast |
| `pipeline/ocr.py` | Tesseract adapter; subclass `OcrAdapter` for another engine |
| `pipeline/extraction.py` | Template matching, AI prompts and response parsing, amount and date normalizing, starter templates |
| `pipeline/teach.py` | Turns a drag on the image into a template regex; finds where values sit on the page |
| `pipeline/validation.py` | The rule checks |
| `ai.py` | Provider presets; one OpenAI-compatible client plus the Anthropic SDK |
| `webhooks.py` | Payload, HMAC signature, delivery |
| `demo/` | The sample supplier template and 3 sample invoices for the setup page |
