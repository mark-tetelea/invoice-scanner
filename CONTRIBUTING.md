# Contributing

Thanks for helping. Bug reports, fixes, translations and small features are welcome.

## Run it locally

```bash
git clone https://github.com/mark-tetelea/invoice-scanner.git
cd invoice-scanner
docker compose up -d --build
```

Open <http://localhost:8080>. After changing Python code, run
`docker compose up -d --build` again. Logs: `docker compose logs -f backend`.

To start over with an empty database: `docker compose down -v` (this deletes all
invoices and settings in the local volumes).

## Where things are

- `backend/app/` - FastAPI app. `routers/` holds the API, `pipeline/` the image,
  OCR, extraction and validation steps.
- `frontend/` - plain HTML, CSS and JavaScript. **No build step**: edit a file and
  reload the browser. Please keep it that way (no bundlers or frameworks).
- `frontend/shared/i18n.js` - all interface text. New text needs English at least;
  Romanian and Russian too if you can.
- `docs/architecture.md` - how the pieces fit together.

## Pull requests

- Keep each PR small and about one thing. Open an issue first for bigger changes.
- Say what you changed and how you checked it (which page, which steps).
- Don't commit `.env` files, real invoices, keys, or server addresses.
- CI builds the Docker image, starts it and checks that it answers. Make sure
  `docker compose up -d --build` works before you open the PR.

By contributing you agree that your work is released under the [MIT license](LICENSE).
