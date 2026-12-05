"""Everything an admin can change at runtime from the Customize page.

Stored as one JSON document in `app_settings.config`, so adding a new option
is just adding a field below with a default - no database migration needed.
Missing keys always fall back to these defaults.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app import ai as ai_providers
from app.config import settings
from app.models import DEFAULT_REJECTION_CODES, AppSettings

LANGUAGES = {"en": "English", "ro": "Română", "ru": "Русский"}

STANDARD_FIELD_NAMES = ["vendor_name", "invoice_number", "invoice_date", "total_amount", "vat_amount", "currency"]

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class Branding(BaseModel):
    app_name: str = Field(default_factory=lambda: settings.app_name or "Invoice Scanner", max_length=60)
    # "Crimson King" theme (frontend/shared/theme.css, docs/design-system.md)
    accent_color: str = "#de727b"  # coral-rose - highlights, upload button, active item
    action_color: str = "#a05b65"  # dusty mauve - approve / primary buttons
    sidebar_color: str = "#302233"  # deep aubergine - sidebar and mobile header
    default_language: str = Field(default_factory=lambda: settings.default_language or "en")

    @field_validator("accent_color", "action_color", "sidebar_color")
    @classmethod
    def _hex(cls, v: str) -> str:
        if not _HEX.match(v or ""):
            raise ValueError("Colors must look like #302233")
        return v.lower()

    @field_validator("default_language")
    @classmethod
    def _lang(cls, v: str) -> str:
        return v if v in LANGUAGES else "en"


class Rules(BaseModel):
    # Missing -> blocks approval. Recommended-but-missing -> amber warning only.
    required_fields: list[str] = ["invoice_number", "total_amount"]
    recommended_fields: list[str] = ["vendor_name", "invoice_date"]
    # off | number (same invoice number anywhere) | vendor_and_number
    duplicate_check: Literal["off", "number", "vendor_and_number"] = "number"
    check_line_items: bool = True
    # Allowed gap between the line-items sum and (total - VAT).
    total_tolerance: float = Field(default=0.05, ge=0)
    # VAT rates in percent, e.g. [20, 8, 0]. Empty = don't check the rate.
    vat_rates: list[float] = []


class AISettings(BaseModel):
    # None = never configured in the UI -> environment variables decide.
    provider: str | None = None
    base_url: str = ""
    api_key: str = ""
    model: str = ""
    vision_model: str = ""
    vision_enabled: bool | None = None
    extra_instructions: str = Field(default="", max_length=4000)


class Integrations(BaseModel):
    webhook_url: str = ""
    webhook_secret: str = ""
    webhook_events: list[str] = ["approved", "rejected"]


class AppConfig(BaseModel):
    default_currency: str = Field(default_factory=lambda: (settings.default_currency or "").upper()[:3])
    branding: Branding = Field(default_factory=Branding)
    rules: Rules = Field(default_factory=Rules)
    ai: AISettings = Field(default_factory=AISettings)
    integrations: Integrations = Field(default_factory=Integrations)

    @field_validator("default_currency")
    @classmethod
    def _currency(cls, v: str) -> str:
        v = (v or "").strip().upper()
        if v and not re.fullmatch(r"[A-Z]{3}", v):
            raise ValueError("Currency must be a 3-letter code like EUR")
        return v


WEBHOOK_EVENTS = ["approved", "rejected", "processed"]
SECRET_FIELDS = {("ai", "api_key"), ("integrations", "webhook_secret")}


async def get_settings_row(db: AsyncSession) -> AppSettings:
    row = await db.get(AppSettings, 1)
    if row is None:
        row = AppSettings(
            id=1,
            auto_approve_enabled=False,
            auto_approve_threshold=0.92,
            custom_fields=[],
            rejection_codes=list(DEFAULT_REJECTION_CODES),
            restrict_actions_to_uploader=False,
            config={},
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return row


def parse_config(raw: dict | None) -> AppConfig:
    """Never raises: a stored value that no longer validates is dropped back
    to its default rather than breaking every page."""
    raw = raw or {}
    try:
        return AppConfig.model_validate(raw)
    except Exception:
        cleaned: dict = {}
        for key, value in raw.items():
            try:
                AppConfig.model_validate({key: value})
                cleaned[key] = value
            except Exception:
                continue
        return AppConfig.model_validate(cleaned)


async def get_config(db: AsyncSession) -> AppConfig:
    row = await get_settings_row(db)
    return parse_config(row.config)


def merge_update(current: AppConfig, update: dict) -> AppConfig:
    """Section-by-section merge. Secret fields are only replaced when the update
    contains them, so the UI can omit a saved key instead of echoing it back."""
    data = current.model_dump()
    for section, value in update.items():
        if isinstance(value, dict) and isinstance(data.get(section), dict):
            for key, inner in value.items():
                data[section][key] = inner
        else:
            data[section] = value
    return AppConfig.model_validate(data)


def public_view(cfg: AppConfig) -> dict:
    """What any visitor (even before login) may see: looks, language, currency."""
    return {
        "app_name": cfg.branding.app_name,
        "accent_color": cfg.branding.accent_color,
        "action_color": cfg.branding.action_color,
        "sidebar_color": cfg.branding.sidebar_color,
        "default_language": cfg.branding.default_language,
        "default_currency": cfg.default_currency,
        "languages": LANGUAGES,
    }


def admin_view(cfg: AppConfig) -> dict:
    """Full config for the Customize page, with secrets replaced by a flag."""
    data = cfg.model_dump()
    data["ai"]["api_key_set"] = bool(cfg.ai.api_key)
    data["ai"]["api_key"] = ""
    data["integrations"]["webhook_secret_set"] = bool(cfg.integrations.webhook_secret)
    data["integrations"]["webhook_secret"] = ""
    resolved = ai_providers.resolve(cfg.ai.model_dump())
    data["ai_effective"] = {
        "provider": resolved.provider,
        "base_url": resolved.base_url,
        "model": resolved.model,
        "vision_model": resolved.vision_model,
        "vision_enabled": resolved.vision_enabled,
        "api_key_set": bool(resolved.api_key),
        "enabled": resolved.enabled,
    }
    data["providers"] = {
        name: {
            "label": p.label,
            "base_url": p.base_url,
            "model": p.model,
            "vision_model": p.vision_model,
            "needs_key": p.needs_key,
            "model_hint": p.model_hint,
            "key_hint": p.key_hint,
        }
        for name, p in ai_providers.PROVIDERS.items()
    }
    data["languages"] = LANGUAGES
    data["default_colors"] = {
        name: Branding.model_fields[name].default for name in ("accent_color", "action_color", "sidebar_color")
    }
    data["standard_fields"] = STANDARD_FIELD_NAMES
    data["webhook_events"] = WEBHOOK_EVENTS
    return data


def resolved_ai(cfg: AppConfig) -> ai_providers.ResolvedAI:
    return ai_providers.resolve(cfg.ai.model_dump())
