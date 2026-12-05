from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LineItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    description: str | None = None
    quantity: float | None = None
    unit_price: float | None = None
    line_total: float | None = None


class InvoicePageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    page_number: int


class InvoiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    original_filename: str
    uploaded_by: str | None = None
    vendor_name: str | None = None
    invoice_number: str | None = None
    invoice_date: str | None = None
    total_amount: float | None = None
    vat_amount: float | None = None
    currency: str | None = None
    extracted_fields: dict = {}
    field_confidence: dict = {}
    validation_warnings: list = []
    validation_errors: list = []
    status: str
    rejection_reason: str | None = None
    rejection_code: str | None = None
    approved_by: str | None = None
    approved_at: datetime | None = None
    decided_at: datetime | None = None
    created_at: datetime
    line_items: list[LineItemOut] = []
    pages: list[InvoicePageOut] = []


class InvoiceListOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    uploaded_by: str | None = None
    vendor_name: str | None = None
    invoice_number: str | None = None
    invoice_date: str | None = None
    total_amount: float | None = None
    currency: str | None = None
    status: str
    rejection_code: str | None = None
    rejection_reason: str | None = None
    approved_by: str | None = None
    validation_warnings: list = []
    validation_errors: list = []
    created_at: datetime
    decided_at: datetime | None = None


class InvoiceUpdate(BaseModel):
    vendor_name: str | None = None
    invoice_number: str | None = None
    invoice_date: str | None = None
    total_amount: float | None = None
    vat_amount: float | None = None
    currency: str | None = None
    corrected_by: str | None = None


class TeachRequest(BaseModel):
    field_name: str
    x: int
    y: int
    width: int
    height: int
    page_id: str | None = None


class RejectRequest(BaseModel):
    reason: str
    rejection_code: str | None = None
    rejected_by: str | None = None


class ApproveRequest(BaseModel):
    approved_by: str | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    username: str
    is_admin: bool
    is_protected: bool = False
    can_view: bool
    can_approve: bool
    can_correct: bool
    can_delete: bool
    personal_rejection_codes: list[str] = []
    telegram_id: int | None = None
    created_at: datetime


class PersonalRejectionCodesUpdate(BaseModel):
    personal_rejection_codes: list[str]


class TelegramResolveOut(BaseModel):
    username: str


class UserCreate(BaseModel):
    username: str
    password: str = Field(max_length=72)
    is_admin: bool = False
    can_view: bool = True
    can_approve: bool = False
    can_correct: bool = False
    can_delete: bool = False


class VendorTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    vendor_name: str
    template: dict
    updated_at: datetime


class VendorTemplateUpdate(BaseModel):
    template: dict


class VendorTemplateSimpleUpdate(BaseModel):
    """Non-technical template edit: the user gives the supplier name and, per field,
    the label word(s) printed just before the value. The backend turns each label
    into an extraction pattern — no regex/JSON required."""
    vendor_name: str
    recognize_text: str | None = None  # text that identifies this supplier; defaults to vendor_name
    field_labels: dict[str, str] = {}  # field -> label; only listed fields change; "" clears a field


class UserUpdate(BaseModel):
    username: str | None = None
    password: str | None = Field(default=None, max_length=72)
    is_admin: bool | None = None
    is_protected: bool | None = None
    can_view: bool | None = None
    can_approve: bool | None = None
    can_correct: bool | None = None
    can_delete: bool | None = None
    telegram_id: int | None = None


class CustomFieldSchema(BaseModel):
    name: str
    description: str


class AppSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    auto_approve_enabled: bool
    auto_approve_threshold: float
    custom_fields: list[Any] = []
    rejection_codes: list[str] = []
    restrict_actions_to_uploader: bool = False


class AppSettingsUpdate(BaseModel):
    auto_approve_enabled: bool | None = None
    auto_approve_threshold: float | None = None
    custom_fields: list[Any] | None = None
    rejection_codes: list[str] | None = None
    restrict_actions_to_uploader: bool | None = None
