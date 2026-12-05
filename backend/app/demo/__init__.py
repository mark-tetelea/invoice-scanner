"""Sample invoices for trying the app, offered on the first-run setup page.

The PNGs are drawn by scripts/make_sample_invoices.py. template.json is the
matching supplier template, so the samples are read without any AI provider.
"""

import json
from pathlib import Path

from fastapi import BackgroundTasks
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import VendorTemplate
from app.routers import invoices

DEMO_DIR = Path(__file__).resolve().parent


async def load_samples(db: AsyncSession, background_tasks: BackgroundTasks, uploaded_by: str) -> int:
    """Adds the demo supplier template, then the sample invoices exactly as if
    they had been uploaded: they are read in the background and land in the
    Pending queue. Returns how many invoices were added."""
    template = json.loads((DEMO_DIR / "template.json").read_text(encoding="utf-8"))
    await db.execute(
        pg_insert(VendorTemplate)
        .values(vendor_name=template["vendor_name"], template=template)
        .on_conflict_do_nothing(index_elements=["vendor_name"])
    )
    await db.commit()

    added = 0
    for path in sorted(DEMO_DIR.glob("sample-invoice-*.png")):
        await invoices.add_invoice_from_file(db, background_tasks, str(path), uploaded_by)
        added += 1
    return added
