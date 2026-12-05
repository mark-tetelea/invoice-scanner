from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_permission
from app.database import get_db
from app.appconfig import get_settings_row
from app.models import AppSettings
from app.schemas import AppSettingsOut, AppSettingsUpdate

router = APIRouter(prefix="/settings", tags=["settings"])


async def _get_or_create_settings(db: AsyncSession) -> AppSettings:
    return await get_settings_row(db)


@router.get("", response_model=AppSettingsOut, dependencies=[Depends(require_permission("view"))])
async def get_settings(db: AsyncSession = Depends(get_db)):
    return await _get_or_create_settings(db)


@router.patch("", response_model=AppSettingsOut, dependencies=[Depends(require_permission("approve"))])
async def update_settings(body: AppSettingsUpdate, db: AsyncSession = Depends(get_db)):
    row = await _get_or_create_settings(db)
    if body.auto_approve_enabled is not None:
        row.auto_approve_enabled = body.auto_approve_enabled
    if body.auto_approve_threshold is not None:
        row.auto_approve_threshold = max(0.0, min(1.0, body.auto_approve_threshold))
    if body.custom_fields is not None:
        row.custom_fields = body.custom_fields
    if body.rejection_codes is not None:
        row.rejection_codes = body.rejection_codes
    if body.restrict_actions_to_uploader is not None:
        row.restrict_actions_to_uploader = body.restrict_actions_to_uploader
    await db.commit()
    await db.refresh(row)
    return row
