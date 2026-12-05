"""The Customize page: branding, AI provider, validation rules and webhooks.

Also serves the small public bits every page needs before login - colors,
name, language, logo - as `/api/public-config.js`, loaded synchronously in
each page's <head> so there is no flash of the default look.
"""

import json
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession

from app import ai as ai_providers
from app import appconfig, webhooks
from app.auth import require_admin
from app.config import settings
from app.database import get_db
from app.routers.setup import setup_required

router = APIRouter(tags=["customize"])

_LOGO_DIR = Path(settings.upload_dir) / "branding"
_LOGO_TYPES = {"PNG": ".png", "JPEG": ".jpg", "WEBP": ".webp", "GIF": ".gif"}
_MAX_LOGO_BYTES = 2 * 1024 * 1024


def logo_path() -> Path | None:
    for ext in (".png", ".jpg", ".webp", ".gif", ".svg"):
        path = _LOGO_DIR / f"logo{ext}"
        if path.exists():
            return path
    return None


@router.get("/public-config.js", include_in_schema=False)
async def public_config_js(db: AsyncSession = Depends(get_db)):
    cfg = await appconfig.get_config(db)
    data = appconfig.public_view(cfg)
    logo = logo_path()
    data["logo_url"] = f"/api/branding/logo?v={int(logo.stat().st_mtime)}" if logo else ""
    data["setup_required"] = await setup_required(db)
    body = "window.APP_CONFIG = " + json.dumps(data, ensure_ascii=False) + ";\n"
    return Response(body, media_type="application/javascript", headers={"Cache-Control": "no-cache"})


@router.get("/branding/logo", include_in_schema=False)
async def get_logo():
    logo = logo_path()
    if logo is None:
        raise HTTPException(status_code=404, detail="No logo uploaded")
    return FileResponse(logo)


@router.post("/config/logo", dependencies=[Depends(require_admin)])
async def upload_logo(file: UploadFile = File(...)):
    contents = await file.read()
    if len(contents) > _MAX_LOGO_BYTES:
        raise HTTPException(status_code=413, detail="Logo must be smaller than 2 MB")
    _LOGO_DIR.mkdir(parents=True, exist_ok=True)
    tmp = _LOGO_DIR / "upload.tmp"
    tmp.write_bytes(contents)
    try:
        with Image.open(tmp) as image:
            ext = _LOGO_TYPES.get(image.format or "")
            image.verify()
    except Exception:
        ext = None
    if ext is None:
        tmp.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="Logo must be a PNG, JPG, WEBP or GIF image")
    for old in _LOGO_DIR.glob("logo.*"):
        old.unlink(missing_ok=True)
    tmp.replace(_LOGO_DIR / f"logo{ext}")
    return {"ok": True}


@router.delete("/config/logo", status_code=204, dependencies=[Depends(require_admin)])
async def delete_logo():
    for old in _LOGO_DIR.glob("logo.*"):
        old.unlink(missing_ok=True)


@router.get("/config", dependencies=[Depends(require_admin)])
async def get_config(db: AsyncSession = Depends(get_db)):
    return appconfig.admin_view(await appconfig.get_config(db))


@router.patch("/config", dependencies=[Depends(require_admin)])
async def update_config(update: dict, db: AsyncSession = Depends(get_db)):
    current = await appconfig.get_config(db)
    try:
        new_cfg = appconfig.merge_update(current, update)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    row = await appconfig.get_settings_row(db)
    row.config = new_cfg.model_dump()
    await db.commit()
    return appconfig.admin_view(new_cfg)


@router.post("/config/test-ai", dependencies=[Depends(require_admin)])
async def test_ai(update: dict | None = None, db: AsyncSession = Depends(get_db)):
    """Tests the saved AI settings, or unsaved ones from the form if given
    (a blank key in the form means "use the saved key")."""
    current = await appconfig.get_config(db)
    candidate = current.ai.model_dump()
    for key, value in (update or {}).items():
        if key == "api_key" and not value:
            continue
        candidate[key] = value
    resolved = ai_providers.resolve(candidate)
    try:
        reply = await ai_providers.test_connection(resolved)
    except Exception as exc:
        return {"ok": False, "message": str(exc)}
    return {"ok": True, "message": f"Connected - {resolved.model} replied: {reply}"}


@router.post("/config/test-webhook", dependencies=[Depends(require_admin)])
async def test_webhook(db: AsyncSession = Depends(get_db)):
    cfg = await appconfig.get_config(db)
    if not cfg.integrations.webhook_url:
        return {"ok": False, "message": "Save a webhook URL first"}
    ok, message = await webhooks.deliver(cfg, "test", {"message": "Test event from Invoice Scanner"})
    return {"ok": ok, "message": message}
