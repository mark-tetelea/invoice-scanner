# Install without Docker (Ubuntu / Debian)

Docker is the easy way (see the main README). Use this guide if you'd rather
run everything straight on the machine. Commands are for Ubuntu 24.04; Debian 12
works the same (it has Python 3.11, which is fine).

Everything goes in `/opt/invoice-scanner` and runs as its own user, `invoice`.

## 1. Install the system packages

```bash
sudo apt update
sudo apt install -y git python3 python3-venv postgresql tesseract-ocr
```

Tesseract reads English out of the box. Add a package for each other language
your invoices use (`deu` German, `fra` French, `ron` Romanian, `rus` Russian...):

```bash
sudo apt install -y tesseract-ocr-deu tesseract-ocr-ron
```

## 2. Create the database

Pick your own password instead of `change-me`:

```bash
sudo -u postgres psql -c "CREATE USER invoice_scanner WITH PASSWORD 'change-me';"
sudo -u postgres psql -c "CREATE DATABASE invoice_scanner OWNER invoice_scanner;"
```

## 3. Get the code and install Python packages

```bash
sudo useradd --system --create-home --home-dir /opt/invoice-scanner --shell /usr/sbin/nologin invoice
sudo -u invoice git clone https://github.com/mark-tetelea/invoice-scanner.git /opt/invoice-scanner/app
sudo -u invoice python3 -m venv /opt/invoice-scanner/venv
sudo -u invoice /opt/invoice-scanner/venv/bin/pip install -r /opt/invoice-scanner/app/backend/requirements.txt
```

## 4. Settings

The app reads a `.env` file from the repo folder. Create it:

```bash
sudo -u invoice nano /opt/invoice-scanner/app/.env
```

```ini
DATABASE_URL=postgresql+asyncpg://invoice_scanner:change-me@localhost:5432/invoice_scanner
FRONTEND_DIR=/opt/invoice-scanner/app/frontend
UPLOAD_DIR=/opt/invoice-scanner/uploads
OCR_LANGUAGES=eng
```

- `DATABASE_URL`: use the password from step 2. Keep the `postgresql+asyncpg://` start.
- `FRONTEND_DIR` **must** point at the repo's `frontend` folder, or the app won't start.
  (The default, `/app/frontend`, only exists inside Docker.)
- `UPLOAD_DIR`: where invoice images are kept. It's created on first start.
- `OCR_LANGUAGES`: the Tesseract languages to read, joined with `+`, for example `eng+deu+ron`.
  Each one must be installed (step 1).

Optional: `MAX_UPLOAD_MB` (default 25), and the AI settings from `.env.example`.
Most other settings are on the Customize page in the app.

## 5. Try it

The app must be started from the `backend` folder:

```bash
sudo -u invoice sh -c 'cd /opt/invoice-scanner/app/backend && /opt/invoice-scanner/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000'
```

On the same machine, open `http://127.0.0.1:8000`. You should see the setup page.
Stop it with Ctrl+C.

## 6. Run it as a service

[`deploy/invoice-scanner.service`](../deploy/invoice-scanner.service) starts the app
at boot and restarts it if it crashes:

```bash
sudo cp /opt/invoice-scanner/app/deploy/invoice-scanner.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now invoice-scanner
systemctl status invoice-scanner
```

Logs: `journalctl -u invoice-scanner -f`

## 7. Put HTTPS in front

The app listens only on `127.0.0.1:8000`. A web server in front gives it your
domain and HTTPS (phones need HTTPS for the camera). First point your domain at
the server and open ports 80 and 443 (steps 1 and 2 of
[deploy-server.md](deploy-server.md)). Then pick one:

**Caddy (simplest, HTTPS is automatic)**

```bash
sudo apt install -y caddy
sudo cp /opt/invoice-scanner/app/deploy/Caddyfile.example /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile        # put your domain in
sudo systemctl reload caddy
```

**nginx**

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp /opt/invoice-scanner/app/deploy/nginx.conf.example /etc/nginx/sites-available/invoice-scanner
sudo nano /etc/nginx/sites-available/invoice-scanner    # put your domain in
sudo ln -s /etc/nginx/sites-available/invoice-scanner /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d invoices.example.com           # adds HTTPS
```

## Updating

```bash
sudo -u invoice git -C /opt/invoice-scanner/app pull
sudo -u invoice /opt/invoice-scanner/venv/bin/pip install -r /opt/invoice-scanner/app/backend/requirements.txt
sudo systemctl restart invoice-scanner
```

Backups: copy the `UPLOAD_DIR` folder, and dump the database with
`sudo -u postgres pg_dump -Fc invoice_scanner > invoice_scanner.dump`.
More in [backup-and-upgrade.md](backup-and-upgrade.md).
