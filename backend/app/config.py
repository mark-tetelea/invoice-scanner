"""Startup configuration, read from environment variables (or a `.env` file).

Only things that must be known before the app starts live here: where the
database and files are, and the *initial* defaults for the AI provider and
admin account. Everything a user is likely to change later (branding, AI
provider, validation rules, webhooks...) is editable at runtime from the
Customize page and stored in the database - see app/appconfig.py.
"""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(_PROJECT_ROOT / ".env"), extra="ignore")

    # --- Storage -------------------------------------------------------------
    database_url: str = "postgresql+asyncpg://invoice_scanner:invoice_scanner@db:5432/invoice_scanner"
    upload_dir: str = "/data/uploads"
    frontend_dir: str = "/app/frontend"
    # Largest upload accepted, in MB (all files of one upload together).
    max_upload_mb: int = 25

    # --- OCR -----------------------------------------------------------------
    # Tesseract language codes joined with "+", e.g. "eng+deu+fra". Each language
    # must be installed in the image (see OCR_LANGUAGES build arg in Dockerfile).
    ocr_languages: str = "eng"

    # --- AI extraction (initial defaults; the Customize page can override) ---
    # Provider: none | openrouter | openai | ollama | lmstudio | anthropic | custom
    llm_backend: str = "openrouter"
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = ""
    llm_vision_model: str = ""
    # Older variable names, still honored so existing .env files keep working.
    openrouter_api_key: str = ""
    openrouter_model: str = ""
    openrouter_vision_model: str = ""
    anthropic_api_key: str = ""
    anthropic_model: str = ""

    # For unknown vendors, send the page images straight to a vision model
    # (far more accurate on photos). Falls back to OCR text -> LLM on failure.
    vision_extraction: bool = True
    vision_max_pages: int = 8
    vision_max_dimension: int = 1600
    llm_timeout_seconds: int = 180

    # --- First admin account -------------------------------------------------
    # Leave AUTH_PASSWORD empty to create the admin in the browser setup page
    # on first launch. Set both to create it automatically instead (handy for
    # scripted installs).
    auth_username: str = "admin"
    auth_password: str = ""

    # --- Defaults for a brand-new install ------------------------------------
    default_currency: str = ""
    default_language: str = "en"
    app_name: str = "Invoice Scanner"


settings = Settings()
