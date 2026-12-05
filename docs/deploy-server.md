# Run it on a server with your own domain

This puts Invoice Scanner on a rented server (a VPS) at an address like
`https://invoices.example.com`, with a free HTTPS certificate that renews by itself.

**Why HTTPS matters:** phones only let a web page use the camera over HTTPS.
Without it the mobile capture page can't take photos (uploading saved photos still works).

You need:

- A server with Ubuntu or Debian, 1 GB RAM or more, and SSH access.
- A domain (or subdomain) you control.

## 1. Point your domain at the server

In your domain provider's DNS settings, add an **A record**:

| Type | Name       | Value                    |
|------|------------|--------------------------|
| A    | `invoices` | your server's IP address |

That makes `invoices.example.com` lead to the server. It can take a few minutes
to an hour to work. Check with `ping invoices.example.com`.

## 2. Open ports 80 and 443

The HTTPS certificate is fetched over port 80, and the site is served on 443.
If the server uses `ufw`:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Many hosting providers also have their own firewall in their web panel. Open 80 and 443 there too.

## 3. Install Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
```

## 4. Get Invoice Scanner and set it up

```bash
git clone https://github.com/mark-tetelea/invoice-scanner.git
cd invoice-scanner
cp .env.example .env
nano .env
```

In `.env`, set these three lines:

```ini
DOMAIN=invoices.example.com
APP_PORT=127.0.0.1:8080
POSTGRES_PASSWORD=pick-a-long-random-password
```

- `DOMAIN` is the address you set up in step 1.
- `APP_PORT=127.0.0.1:8080` keeps the plain-HTTP port private, so people can
  only reach the app through HTTPS.
- Set `POSTGRES_PASSWORD` **now**, before the first start. Changing it later
  is a manual job (see [backup-and-upgrade.md](backup-and-upgrade.md)).

## 5. Start it

```bash
docker compose --profile https up -d
```

Open `https://invoices.example.com`. The first visit shows the setup page,
where you create the admin account. The certificate can take a minute on the first start.

Want the Telegram bot too? Add its profile: `docker compose --profile https --profile telegram up -d`
(see [telegram_bot/README.md](../telegram_bot/README.md)).

## If something is wrong

```bash
docker compose ps                 # is everything running?
docker compose logs -f caddy      # certificate problems show up here
docker compose logs -f backend    # app problems show up here
```

- **No certificate:** check that the A record points at this server and that
  ports 80 and 443 are open in every firewall.
- **Big uploads fail:** the limit is 25 MB per upload. Change it with `MAX_UPLOAD_MB` in `.env`.

Next: set up backups. See [backup-and-upgrade.md](backup-and-upgrade.md).

Prefer no Docker? See [install-without-docker.md](install-without-docker.md).
