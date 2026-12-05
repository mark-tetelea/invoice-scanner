"""First-run setup, done in the browser at /setup/.

Only usable while the database has no accounts at all: it creates the first
(protected) admin and saves the basic choices - name, language, currency and
AI provider. After that every endpoint here refuses with 409.
"""

import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app import ai as ai_providers
from app import appconfig, demo
from app.auth import hash_password
from app.database import get_db
from app.models import User

router = APIRouter(prefix="/setup", tags=["setup"])
log = logging.getLogger("invoice_scanner.setup")


async def setup_required(db: AsyncSession) -> bool:
    count = await db.scalar(select(func.count()).select_from(User))
    return not count


class SetupAI(BaseModel):
    provider: str = "none"
    base_url: str = ""
    api_key: str = ""
    model: str = ""
    vision_model: str = ""


class SetupRequest(BaseModel):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=8, max_length=72)
    app_name: str = Field(default="Invoice Scanner", max_length=60)
    default_language: str = "en"
    default_currency: str = ""
    ai: SetupAI = SetupAI()
    # Add the demo supplier and 3 sample invoices to the Pending queue.
    load_samples: bool = False


@router.get("/status")
async def status(db: AsyncSession = Depends(get_db)):
    required = await setup_required(db)
    data: dict = {"setup_required": required}
    if required:
        cfg = await appconfig.get_config(db)
        view = appconfig.admin_view(cfg)
        data["providers"] = view["providers"]
        data["languages"] = view["languages"]
        data["ai_effective"] = view["ai_effective"]
    return data


@router.post("/test-ai")
async def test_ai(body: SetupAI, db: AsyncSession = Depends(get_db)):
    if not await setup_required(db):
        raise HTTPException(status_code=409, detail="Setup is already complete")
    resolved = ai_providers.resolve(body.model_dump())
    try:
        reply = await ai_providers.test_connection(resolved)
    except Exception as exc:  # surfaced to the user as-is
        return {"ok": False, "message": str(exc)}
    return {"ok": True, "message": f"Connected - {resolved.model} replied: {reply}"}


@router.post("", status_code=201)
async def complete_setup(
    body: SetupRequest, background_tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)
):
    # Serialize concurrent first-run submissions so only one admin is created.
    await db.execute(text("SELECT pg_advisory_xact_lock(7311)"))
    if not await setup_required(db):
        raise HTTPException(status_code=409, detail="Setup is already complete")

    cfg = await appconfig.get_config(db)
    update = {
        "default_currency": body.default_currency,
        "branding": {
            "app_name": body.app_name.strip() or "Invoice Scanner",
            "default_language": body.default_language,
        },
        "ai": {
            "provider": body.ai.provider,
            "base_url": body.ai.base_url,
            "api_key": body.ai.api_key,
            "model": body.ai.model,
            "vision_model": body.ai.vision_model,
        },
    }
    try:
        new_cfg = appconfig.merge_update(cfg, update)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    row = await appconfig.get_settings_row(db)
    row.config = new_cfg.model_dump()
    username = body.username.strip()
    db.add(
        User(
            username=username,
            password_hash=hash_password(body.password),
            is_admin=True,
            is_protected=True,
            can_view=True,
            can_approve=True,
            can_correct=True,
            can_delete=True,
        )
    )
    await db.commit()

    samples = 0
    if body.load_samples:
        # The admin exists now - a problem with the samples must not undo setup.
        try:
            samples = await demo.load_samples(db, background_tasks, username)
        except Exception:
            log.exception("Could not add the sample invoices")
            await db.rollback()
    return {"ok": True, "samples": samples}
