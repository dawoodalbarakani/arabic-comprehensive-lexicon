import re

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import LexicalEntry
from app.schemas import EntryRead, SearchResponse

router = APIRouter(prefix="/v1", tags=["lexicon"])
_DIACRITICS = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]")
_TATWEEL = "\u0640"


def normalize_arabic(value: str) -> str:
    return _DIACRITICS.sub("", value).replace(_TATWEEL, "").strip()


def escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@router.get("/search", response_model=SearchResponse)
def search_entries(
    q: str = Query(min_length=1, max_length=120),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    normalized = normalize_arabic(q)
    if not normalized:
        raise HTTPException(
            status_code=422, detail="Search query must contain searchable characters"
        )

    normalized_pattern = f"%{escape_like(normalized)}%"
    original_pattern = f"%{escape_like(q.strip())}%"
    statement = (
        select(LexicalEntry)
        .where(
            LexicalEntry.status == "published",
            LexicalEntry.visibility == "public",
            LexicalEntry.tenant_id.is_(None),
            or_(
                LexicalEntry.normalized_lemma.ilike(normalized_pattern, escape="\\"),
                LexicalEntry.lemma.ilike(original_pattern, escape="\\"),
            ),
        )
        .order_by(LexicalEntry.normalized_lemma)
        .limit(limit)
    )
    items = db.scalars(statement).all()
    return SearchResponse(query=q, count=len(items), items=items)


@router.get("/entries/{public_id}", response_model=EntryRead)
def get_public_entry(public_id: str, db: Session = Depends(get_db)):
    statement = (
        select(LexicalEntry)
        .options(selectinload(LexicalEntry.senses))
        .where(
            LexicalEntry.public_id == public_id,
            LexicalEntry.status == "published",
            LexicalEntry.visibility == "public",
            LexicalEntry.tenant_id.is_(None),
        )
    )
    entry = db.scalar(statement)
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")
    return entry
