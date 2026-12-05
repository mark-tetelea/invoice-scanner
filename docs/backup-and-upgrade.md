# Backups and upgrades (Docker)

Invoice Scanner keeps everything in two places:

- **the database** (invoices, users, settings, supplier templates), in the `db` container
- **the `uploads` volume** (the invoice images)

Back up both. Run every command below from the folder with `docker-compose.yml`.

## Before the first start: set the database password

Put a password of your own in `.env` **before** you start the app for the first time:

```ini
POSTGRES_PASSWORD=pick-a-long-random-password
```

The database is created with this password on the very first start. Changing
`.env` later does not change it. If you must change it later, change it inside
the database first, then in `.env`:

```bash
docker compose exec db psql -U invoice_scanner -c "ALTER USER invoice_scanner PASSWORD 'new-password';"
# now set POSTGRES_PASSWORD=new-password in .env, then:
docker compose up -d
```

## Back up

```bash
# 1. The database, as one file
docker compose exec -T db pg_dump -U invoice_scanner -Fc invoice_scanner > invoices-$(date +%F).dump

# 2. The invoice images, as one file
docker compose run --rm --no-deps -v "$PWD:/backup" backend \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data uploads
```

Copy both files somewhere off the server. To do it every night, put the two
commands in a script and run it from `cron`.

## Restore

Stop the app (the database keeps running), restore, start again:

```bash
docker compose stop backend

docker compose exec -T db pg_restore -U invoice_scanner -d invoice_scanner --clean --if-exists < invoices-2026-03-12.dump

docker compose run --rm --no-deps -v "$PWD:/backup" backend \
  tar xzf /backup/uploads-2026-03-12.tar.gz -C /data

docker compose up -d
```

Moving to a new server? Copy the repo folder with its `.env`, run
`docker compose up -d` once so the database exists, then do the restore above.

## Upgrade

Back up first. Then pick the way you installed:

**From source (you cloned the repo):**

```bash
git pull
docker compose up -d --build
```

**Ready-made images (no building):**

```bash
docker compose pull
docker compose up -d
```

If you use the extra profiles, name them in both commands, for example
`docker compose --profile https --profile telegram pull`.

To stay on one version instead of always the newest, set `IMAGE_TAG` in `.env`
(for example `IMAGE_TAG=1.2` for every 1.2.x update, or a full version like `1.2.3`).

The app updates its own database tables when it starts. Nothing else to do.

Old images pile up over time. Free the space with `docker image prune`.
