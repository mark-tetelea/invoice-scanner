# Invoice Scanner

Self-hosted invoice capture: snap or upload an invoice, the app reads the fields,
a person checks them and approves.

![The approval queue](docs/screenshots/desktop-queue.png)

## What it does

- **Photo or PDF in.** Upload from the desktop, or take a picture with a phone camera
  straight from the browser (no app to install). Multi-page PDFs and several photos of
  one invoice are supported.
- **Reads the fields for you.** Tesseract OCR, plus an optional AI model (cloud or local)
  for suppliers it hasn't seen before: supplier, number, date, total, VAT, currency, line items.
- **Teach a supplier once.** Drag over a value on the invoice to show where it is. The app
  saves a template and reads that supplier's next invoices on its own, with no AI.
- **A person approves.** Every invoice waits in a Pending queue with its checks (missing
  fields, duplicates, totals, VAT rate) until someone approves or rejects it.
- **Gets data out.** CSV export for Excel or accounting, and HMAC-signed webhooks on
  approve / reject / processed.
- **Telegram bot.** Staff can send invoice photos to a bot instead of using the web page.
- **English, Romanian and Russian** interface, picked per browser.
- **Rebrandable.** Name, logo and colors are set in the app, no code changes.

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose.

```bash
git clone https://github.com/mark-tetelea/invoice-scanner.git
cd invoice-scanner
docker compose up -d
```

Open <http://localhost:8080> and follow the setup page. It creates your admin account
and asks which AI provider to use. Tick **Add 3 sample invoices** to try it right away
without an AI key.

No `.env` file is needed to start. The first start can take a few minutes while
Postgres creates its database.

## How it works

```mermaid
flowchart LR
    A[Upload<br>photo / PDF] --> B[Clean up image<br>+ Tesseract OCR]
    B --> C{Known supplier?}
    C -- yes --> D[Read with saved template]
    C -- no --> E{AI set up?}
    E -- yes --> F[AI reads page images,<br>or OCR text if that fails]
    E -- no --> G[Empty fields,<br>filled in by hand]
    F --> H[Save template<br>for next time]
    D --> I[Validation rules]
    H --> I
    G --> I
    I --> J[Pending queue]
    J --> K{Approve / reject}
    K --> L[CSV export<br>+ webhook]
```

Details: [docs/architecture.md](docs/architecture.md).

## Screenshots

| Review an invoice | Customize page |
|---|---|
| <img src="docs/screenshots/invoice-review.png" width="420" alt="Invoice review screen"> | <img src="docs/screenshots/customize.png" width="420" alt="Customize page"> |
| **First-run setup** | **Phone capture** |
| <img src="docs/screenshots/setup.png" width="420" alt="Setup page"> | <img src="docs/screenshots/mobile.png" width="180" alt="Phone capture page"> |

## Choosing an AI provider

AI is optional. It is only used for suppliers without a saved template.

| Provider | Needs a key? | Cost / notes |
|---|---|---|
| None | No | Free. New suppliers arrive with empty fields; teach a template once and it reads them after that. |
| OpenRouter | Yes | Many models, including free ones. Default models: `openai/gpt-oss-20b:free`, `nvidia/nemotron-nano-12b-v2-vl:free` for images. |
| OpenAI | Yes | Paid per use. Pick a vision-capable model. |
| Anthropic Claude | Yes | Paid per use. Default model `claude-opus-5-5`. |
| Ollama | No | Free, runs on your own computer. Use a vision model such as `qwen2.5vl`. |
| LM Studio | No | Free, runs on your own computer. |
| Other OpenAI-compatible server | Depends | vLLM, LiteLLM, a company gateway and so on. Give the server address. |

Set it on the setup page, change it later on **Customize → AI reading** (with a
**Test connection** button), or set `LLM_*` variables in `.env` (see below). Settings
saved in the app win; the `.env` values fill in anything left blank.

Ollama and LM Studio on the same computer as Docker are reached at
`http://host.docker.internal:11434/v1` and `http://host.docker.internal:1234/v1`.
These addresses are filled in for you.

## Configuration

Most settings live in the app: name, logo, colors, language, currency, AI provider,
validation rules and webhooks are on the **Customize** page; custom fields, rejection
codes and auto-approve are on **Settings**; users are on **Admin**. See
[docs/customization.md](docs/customization.md).

The `.env` file is only for things needed before the app starts, and for scripted
installs. Copy [.env.example](.env.example) to `.env` and change what you need:

| Variable | Default | What it does |
|---|---|---|
| `APP_PORT` | `8080` | Port on this computer. `127.0.0.1:8080` hides it from the network. |
| `POSTGRES_PASSWORD` | `invoice_scanner` | Database password. Set it **before** the first start. |
| `DOMAIN` | – | Your domain for the `https` profile (Caddy gets a free certificate). |
| `IMAGE_TAG` | `latest` | Which published image to run: `latest`, `1.2.3`, `1.2`. |
| `MAX_UPLOAD_MB` | `25` | Largest upload, all files of one invoice together. |
| `AUTH_USERNAME` / `AUTH_PASSWORD` | `admin` / empty | Set both to create the first admin without the setup page. |
| `APP_NAME`, `DEFAULT_LANGUAGE`, `DEFAULT_CURRENCY` | `Invoice Scanner`, `en`, empty | Starting values for a new install. |
| `LLM_BACKEND` | `openrouter` | `none`, `openrouter`, `openai`, `anthropic`, `ollama`, `lmstudio` or `custom`. |
| `LLM_API_KEY`, `LLM_MODEL`, `LLM_VISION_MODEL`, `LLM_BASE_URL` | empty | Key, models and server address. Blank means the provider's default. |
| `VISION_EXTRACTION` | `true` | Send page images to the model (more accurate on photos). |
| `LLM_TIMEOUT_SECONDS` | `180` | How long to wait for the AI. Raise it for slow local models. |
| `OCR_LANGUAGES` | `eng` | Tesseract languages joined with `+`, e.g. `eng+deu+ron`. The image has eng, deu, fra, spa, ita, por, nld, pol, ron, rus, ukr. |
| `TELEGRAM_BOT_TOKEN`, `INVOICE_API_USERNAME`, `INVOICE_API_PASSWORD` | empty | For the Telegram bot. |

## Customizing

Branding, rules, AI, custom fields, webhooks and CSV export, plus where to change
the code for deeper changes: [docs/customization.md](docs/customization.md).

## More guides

- **On a server with your own domain and HTTPS** (phones need HTTPS for the camera): [docs/deploy-server.md](docs/deploy-server.md)
- **Without Docker** (Ubuntu/Debian, systemd, Caddy or nginx): [docs/install-without-docker.md](docs/install-without-docker.md), example files in [deploy/](deploy/)
- **Backups, restore and upgrades:** [docs/backup-and-upgrade.md](docs/backup-and-upgrade.md)
- **Telegram bot:** [telegram_bot/README.md](telegram_bot/README.md)

## Tech stack

Python 3.12, FastAPI, async SQLAlchemy with asyncpg, PostgreSQL 16, Tesseract,
Pillow, PyMuPDF. The frontend is plain HTML, CSS and JavaScript with no build step.

## Project layout

```
backend/app/
  main.py            app start, table setup, static pages
  config.py          environment variables
  appconfig.py       settings edited on the Customize page
  ai.py              AI providers
  webhooks.py        outgoing webhooks
  routers/           API endpoints (/api/...)
  pipeline/          preprocessing, OCR, extraction, teach, validation
  demo/              sample invoices for the setup page
frontend/
  desktop/           review queue, Customize, Settings, Admin, Templates
  mobile/            phone camera capture
  setup/             first-run setup page
  shared/            theme, translations, branding
telegram_bot/        optional Telegram bot
deploy/              systemd, Caddy and nginx examples
docs/                guides
```

## Contributing

Bug reports and small pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).
Security problems: please report them privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).

## Credits

The color palette is inspired by the cover of King Crimson's album
*In the Court of the Crimson King* (painting by Barry Godber). Only the colors are
borrowed. More in [docs/color-palette.md](docs/color-palette.md).
