import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, JSON, DateTime, Enum, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def gen_uuid() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    # Timezone-aware, unlike utcnow() — these columns are all
    # DateTime(timezone=True); a naive value's correctness would silently
    # depend on the DB session timezone being UTC rather than being unambiguous.
    return datetime.now(timezone.utc)


class InvoiceStatus(str, enum.Enum):
    processing = "processing"
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


DEFAULT_REJECTION_CODES = [
    "Duplicate Invoice",
    "Amount Mismatch",
    "Missing/Invalid Information",
]


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    original_filename: Mapped[str] = mapped_column(String, nullable=False)
    storage_path: Mapped[str] = mapped_column(String, nullable=False)
    uploaded_by: Mapped[str | None] = mapped_column(String, nullable=True)

    vendor_name: Mapped[str | None] = mapped_column(String, nullable=True)
    invoice_number: Mapped[str | None] = mapped_column(String, nullable=True)
    invoice_date: Mapped[str | None] = mapped_column(String, nullable=True)
    total_amount: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    vat_amount: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    currency: Mapped[str | None] = mapped_column(String, nullable=True)

    raw_ocr_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted_fields: Mapped[dict] = mapped_column(JSON, default=dict)
    field_confidence: Mapped[dict] = mapped_column(JSON, default=dict)
    validation_warnings: Mapped[list] = mapped_column(JSON, default=list)
    validation_errors: Mapped[list] = mapped_column(JSON, default=list)

    status: Mapped[InvoiceStatus] = mapped_column(
        Enum(InvoiceStatus, name="invoice_status"), default=InvoiceStatus.pending
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    rejection_code: Mapped[str | None] = mapped_column(String, nullable=True)
    approved_by: Mapped[str | None] = mapped_column(String, nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Set on both approve and reject — the single timestamp used for sorting decided invoices.
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    line_items: Mapped[list["LineItem"]] = relationship(
        back_populates="invoice", cascade="all, delete-orphan"
    )
    corrections: Mapped[list["FieldCorrection"]] = relationship(
        back_populates="invoice", cascade="all, delete-orphan"
    )
    # Page 1 is always `storage_path` above — these are page 2 onward, for invoices
    # uploaded as a multi-page PDF or as several photos selected together.
    pages: Mapped[list["InvoicePage"]] = relationship(
        back_populates="invoice", cascade="all, delete-orphan", order_by="InvoicePage.page_number"
    )


class LineItem(Base):
    __tablename__ = "line_items"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    invoice_id: Mapped[str] = mapped_column(ForeignKey("invoices.id"), nullable=False)

    description: Mapped[str | None] = mapped_column(String, nullable=True)
    quantity: Mapped[float | None] = mapped_column(Numeric(12, 3), nullable=True)
    unit_price: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    line_total: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)

    invoice: Mapped["Invoice"] = relationship(back_populates="line_items")


class FieldCorrection(Base):
    """Logs every field a human changed during review, used later to improve templates."""

    __tablename__ = "field_corrections"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    invoice_id: Mapped[str] = mapped_column(ForeignKey("invoices.id"), nullable=False)

    field_name: Mapped[str] = mapped_column(String, nullable=False)
    old_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    corrected_by: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    invoice: Mapped["Invoice"] = relationship(back_populates="corrections")


class InvoicePage(Base):
    __tablename__ = "invoice_pages"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    invoice_id: Mapped[str] = mapped_column(ForeignKey("invoices.id"), nullable=False)
    page_number: Mapped[int] = mapped_column(nullable=False)
    storage_path: Mapped[str] = mapped_column(String, nullable=False)

    invoice: Mapped["Invoice"] = relationship(back_populates="pages")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    username: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    # Links this account to a Telegram user (from the bot's /whoami), so
    # invoices they submit via Telegram show their real name instead of the
    # bot's single shared login. Set by an admin on the Admin page.
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    is_protected: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    can_view: Mapped[bool] = mapped_column(Boolean, default=True)
    can_approve: Mapped[bool] = mapped_column(Boolean, default=False)
    can_correct: Mapped[bool] = mapped_column(Boolean, default=False)
    can_delete: Mapped[bool] = mapped_column(Boolean, default=False)
    # Rejection codes this user added for themselves — not shared with anyone
    # else, unlike AppSettings.rejection_codes which is the shared/default list.
    personal_rejection_codes: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class VendorTemplate(Base):
    """Anchor-based extraction template for a known vendor, auto-saved after first LLM extraction."""

    __tablename__ = "vendor_templates"

    id: Mapped[str] = mapped_column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    vendor_name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    template: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class AppSettings(Base):
    """Singleton settings row (always id=1). Created on first startup."""

    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    auto_approve_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    auto_approve_threshold: Mapped[float] = mapped_column(default=0.92)
    # List of {name: str, description: str}
    custom_fields: Mapped[list] = mapped_column(JSON, default=list)
    # List of rejection code strings
    rejection_codes: Mapped[list] = mapped_column(JSON, default=list)
    # When on, only an invoice's own uploader may approve/reject/correct/delete/
    # teach it — enforced with no admin bypass (see app/permissions.py).
    restrict_actions_to_uploader: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false"
    )
    # Branding, AI provider, validation rules, webhooks... - everything on the
    # Customize page. Shape and defaults live in app/appconfig.py.
    config: Mapped[dict] = mapped_column(JSON, default=dict, server_default="{}")
