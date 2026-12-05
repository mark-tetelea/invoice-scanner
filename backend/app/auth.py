"""Per-account authentication backed by the users table, plus permission gates
(view/approve/correct/delete) checked on top of it. Admins bypass all gates."""

import bcrypt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User

security = HTTPBasic()

# bcrypt hard-errors on passwords longer than 72 bytes instead of truncating —
# without this guard that raises an unhandled ValueError (500) out of both
# login and account creation.
_MAX_PASSWORD_BYTES = 72

# Checked against when the username doesn't exist, so a login attempt always
# pays the same bcrypt cost either way — without this, "no such user" returns
# almost instantly while "wrong password for a real user" takes noticeably
# longer, letting someone map out valid usernames just by timing responses.
_DUMMY_HASH = bcrypt.hashpw(b"no-such-account", bcrypt.gensalt()).decode()


def hash_password(password: str) -> str:
    if len(password.encode()) > _MAX_PASSWORD_BYTES:
        raise ValueError(f"Password must be at most {_MAX_PASSWORD_BYTES} bytes")
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    if len(password.encode()) > _MAX_PASSWORD_BYTES:
        return False
    return bcrypt.checkpw(password.encode(), password_hash.encode())


async def get_current_user(
    credentials: HTTPBasicCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    result = await db.execute(select(User).where(User.username == credentials.username))
    user = result.scalar_one_or_none()
    password_hash = user.password_hash if user is not None else _DUMMY_HASH
    password_ok = verify_password(credentials.password, password_hash)
    if user is None or not password_ok:
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Basic"},
        )
    return user


require_auth = get_current_user


def require_permission(permission: str):
    async def checker(user: User = Depends(get_current_user)) -> User:
        if user.is_admin:
            return user
        if not getattr(user, f"can_{permission}", False):
            raise HTTPException(status_code=403, detail=f"Missing '{permission}' permission")
        return user

    return checker


async def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user
