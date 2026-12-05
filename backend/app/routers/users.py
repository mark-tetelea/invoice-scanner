from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user, hash_password, require_admin
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas import PersonalRejectionCodesUpdate, TelegramResolveOut, UserCreate, UserOut, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return user


@router.get("/by-telegram/{telegram_id}", response_model=TelegramResolveOut)
async def resolve_telegram_user(
    telegram_id: int, _: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    """Used by the Telegram bot to find which account a sender is linked to
    (set via the Admin page), so uploads are attributed to the real person
    instead of the bot's own shared login. Requires valid API credentials
    (the bot's own account) but not any specific permission."""
    result = await db.execute(select(User).where(User.telegram_id == telegram_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="No account linked to this Telegram ID")
    return TelegramResolveOut(username=user.username)


@router.patch("/me/rejection-codes", response_model=UserOut)
async def update_my_rejection_codes(
    body: PersonalRejectionCodesUpdate, current: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    """Self-service — no permission gate beyond being logged in, since these
    codes are private to the account that made them and don't affect anyone
    else (unlike AppSettings.rejection_codes, the shared/default list)."""
    current.personal_rejection_codes = body.personal_rejection_codes
    await db.commit()
    await db.refresh(current)
    return current


@router.get("", response_model=list[UserOut], dependencies=[Depends(require_admin)])
async def list_users(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).order_by(User.username))
    return result.scalars().all()


@router.post("", response_model=UserOut, dependencies=[Depends(require_admin)])
async def create_user(body: UserCreate, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.username == body.username))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="Username already exists")

    user = User(
        username=body.username,
        password_hash=hash_password(body.password),
        is_admin=body.is_admin,
        can_view=body.can_view,
        can_approve=body.can_approve,
        can_correct=body.can_correct,
        can_delete=body.can_delete,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut, dependencies=[Depends(require_admin)])
async def update_user(
    user_id: str, body: UserUpdate, current: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    # A regular admin can't touch another admin's account — only a protected
    # (star) account can, or the admin editing their own account.
    if not current.is_protected and user.is_admin and user.id != current.id:
        raise HTTPException(status_code=403, detail="Admins cannot modify other admin accounts")

    # A protected account keeps full access permanently — block turning off any
    # tier (View, Approve & Delete, Admin), not just Admin.
    if user.is_protected and (
        body.is_admin is False
        or body.can_view is False
        or body.can_approve is False
        or body.can_correct is False
        or body.can_delete is False
    ):
        raise HTTPException(status_code=403, detail="Cannot remove permissions from a protected account")
    if user.is_protected and body.username is not None and body.username != user.username:
        # The protected flag is re-applied on startup to whichever user matches
        # AUTH_USERNAME (see main.py lifespan) — renaming it would desync that.
        raise HTTPException(status_code=403, detail="Cannot rename a protected account")

    if body.is_protected is not None and body.is_protected != user.is_protected:
        # Only an existing protected (star) account can grant or revoke star status.
        if not current.is_protected:
            raise HTTPException(status_code=403, detail="Only a protected account can grant protected status")
        if body.is_protected is False and settings.auth_password and user.username == settings.auth_username:
            # This account is re-protected on every startup (see main.py lifespan)
            # because it matches AUTH_USERNAME — revoking it here wouldn't stick.
            raise HTTPException(status_code=403, detail="Cannot remove protection from the root admin account")

    if body.username is not None and body.username != user.username:
        existing = await db.execute(select(User).where(User.username == body.username))
        if existing.scalar_one_or_none() is not None:
            raise HTTPException(status_code=409, detail="Username already exists")

    changes = body.model_dump(exclude_unset=True, exclude={"password"})
    for field_name, value in changes.items():
        setattr(user, field_name, value)
    if body.password:
        user.password_hash = hash_password(body.password)

    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=204, dependencies=[Depends(require_admin)])
async def delete_user(
    user_id: str, current: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    if user_id == current.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    if user.is_protected:
        raise HTTPException(status_code=403, detail="Cannot delete a protected account")
    if not current.is_protected and user.is_admin:
        raise HTTPException(status_code=403, detail="Admins cannot delete other admin accounts")
    await db.delete(user)
    await db.commit()
