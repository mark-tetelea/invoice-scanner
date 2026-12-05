# Security

## Reporting a problem

Please report security problems **privately**, not in a public issue: open the
repository's **Security** tab and choose **Report a vulnerability** (GitHub private
vulnerability reporting). Describe the problem, how to reproduce it, and which
version or commit you used.

You will get an answer as soon as possible. Fixes go into the latest version only.

## Running it safely

Invoice Scanner is self-hosted, so how safe it is depends on how you run it:

- **Put it behind HTTPS** for anything beyond `localhost`. Logins are sent with every
  request, so plain HTTP exposes passwords on the network. The `https` profile in
  `docker-compose.yml` does this for you, see [docs/deploy-server.md](docs/deploy-server.md).
- Set a strong `POSTGRES_PASSWORD` before the first start, and don't publish the
  database port.
- Give each person their own account with only the permissions they need.
- Set a webhook secret and check the `X-InvoiceScanner-Signature` header on the
  receiving side, see [docs/customization.md](docs/customization.md).
- Keep backups and upgrade regularly, see [docs/backup-and-upgrade.md](docs/backup-and-upgrade.md).
