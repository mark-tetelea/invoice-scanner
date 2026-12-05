from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select, text, update
from sqlalchemy.exc import IntegrityError

from app import appconfig
from app.auth import hash_password
from app.config import settings
from app.database import Base, async_session, engine
from app.models import User
from app.routers import (
    approval,
    customize,
    export,
    invoices,
    settings as settings_router,
    setup,
    templates,
    users,
)


async def _column_exists(conn, table: str, column: str) -> bool:
    result = await conn.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_name = :table AND column_name = :column"
        ),
        {"table": table, "column": column},
    )
    return result.first() is not None


@asynccontextmanager
async def lifespan(app: FastAPI):
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)

    async with engine.begin() as conn:
        # create_all first so fresh databases get every table before the column
        # patches run; it only creates missing TABLES - columns added to the model
        # after a database already exists need the explicit ALTERs below.
        await conn.run_sync(Base.metadata.create_all)
        for statement in (
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_protected BOOLEAN NOT NULL DEFAULT FALSE",
            "ALTER TABLE invoices ADD COLUMN IF NOT EXISTS field_confidence JSON NOT NULL DEFAULT '{}'",
            "ALTER TABLE invoices ADD COLUMN IF NOT EXISTS rejection_code VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS personal_rejection_codes JSON NOT NULL DEFAULT '[]'",
            "ALTER TABLE invoices ADD COLUMN IF NOT EXISTS uploaded_by VARCHAR",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_id BIGINT",
            "ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS "
            "restrict_actions_to_uploader BOOLEAN NOT NULL DEFAULT FALSE",
        ):
            await conn.execute(text(statement))

        if not await _column_exists(conn, "app_settings", "config"):
            # Upgrading an install from before the Customize page existed. Those
            # installs always filled a missing currency with MDL - keep that so
            # nothing changes for them until an admin picks something else.
            await conn.execute(text("ALTER TABLE app_settings ADD COLUMN config JSON NOT NULL DEFAULT '{}'"))
            legacy_currency = (settings.default_currency or "MDL").upper()[:3]
            await conn.execute(
                text("UPDATE app_settings SET config = CAST(:cfg AS JSON)"),
                {"cfg": f'{{"default_currency": "{legacy_currency}"}}'},
            )

    # Add the 'processing' invoice status to the existing Postgres enum type.
    # On a fresh DB create_all already includes it (no-op via IF NOT EXISTS);
    # on an existing DB the type predates it, so this adds it. Runs in its own
    # committed transaction because the new label can't be used until commit.
    async with engine.begin() as conn:
        await conn.execute(text("ALTER TYPE invoice_status ADD VALUE IF NOT EXISTS 'processing'"))

    async with async_session() as session:
        await appconfig.get_settings_row(session)

        # Headless install: AUTH_USERNAME + AUTH_PASSWORD set -> create the first
        # admin automatically. Otherwise the browser setup page (/setup/) does it.
        if settings.auth_password:
            user_count = await session.scalar(select(func.count()).select_from(User))
            if not user_count:
                session.add(
                    User(
                        username=settings.auth_username,
                        password_hash=hash_password(settings.auth_password),
                        is_admin=True,
                        is_protected=True,
                        can_view=True,
                        can_approve=True,
                        can_correct=True,
                        can_delete=True,
                    )
                )
                try:
                    await session.commit()
                except IntegrityError:
                    # Another worker's startup won the race - fine.
                    await session.rollback()

            # The env-defined root account stays protected across restarts.
            await session.execute(
                update(User).where(User.username == settings.auth_username).values(is_protected=True)
            )
            await session.commit()

    yield


app = FastAPI(
    title="Invoice Scanner",
    description="Self-hosted invoice capture, AI extraction and approval.",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

for router in (
    invoices.router,
    approval.router,
    users.router,
    templates.router,
    settings_router.router,
    customize.router,
    export.router,
    setup.router,
):
    app.include_router(router, prefix="/api")

_FRONTEND = Path(settings.frontend_dir)
for mount in ("mobile", "desktop", "shared", "setup"):
    app.mount(f"/{mount}", StaticFiles(directory=_FRONTEND / mount, html=True), name=mount)


@app.middleware("http")
async def no_stale_frontend(request: Request, call_next):
    """Browsers must re-check frontend files on every load (cheap - answered with
    304 when unchanged), so an upgrade is never half-cached."""
    response = await call_next(request)
    if request.url.path.startswith(("/mobile", "/desktop", "/shared", "/setup")):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


@app.get("/api/logout", include_in_schema=False)
async def logout():
    return Response(status_code=401, headers={"WWW-Authenticate": 'Basic realm="Invoice Scanner"'})


@app.get("/favicon.ico", include_in_schema=False)
async def favicon():
    logo = customize.logo_path()
    if logo is not None:
        return FileResponse(logo)
    return FileResponse(_FRONTEND / "shared" / "favicon.svg", media_type="image/svg+xml")


_MOBILE_USER_AGENT_HINTS = ("android", "iphone", "ipod", "mobi", "blackberry", "windows phone")


@app.get("/", include_in_schema=False)
async def root(request: Request):
    async with async_session() as session:
        if await setup.setup_required(session):
            return RedirectResponse(url="/setup/")
    # Phones land on the camera-capture page, everything else on the review queue.
    user_agent = request.headers.get("user-agent", "").lower()
    is_mobile = any(hint in user_agent for hint in _MOBILE_USER_AGENT_HINTS)
    return RedirectResponse(url="/mobile/" if is_mobile else "/desktop/")
