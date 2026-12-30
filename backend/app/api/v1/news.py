from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit
from app.models.entities import NewsItem
from app.schemas.phase5 import NewsItemOut
from app.services.news_fetcher import refresh_news_from_rss

router = APIRouter(prefix="/news", tags=["News Portal"], dependencies=[Depends(enforce_rate_limit)])


@router.get("", response_model=list[NewsItemOut], summary="List real cyber-fraud news headlines from official/public RSS feeds")
async def list_news(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=12, ge=1, le=50),
    auto_refresh: bool = Query(default=True),
) -> list[NewsItemOut]:
    rows = db.query(NewsItem).order_by(NewsItem.published_at.desc()).limit(limit).all()
    if not rows and auto_refresh:
        await refresh_news_from_rss(db, max_per_feed=8)
        rows = db.query(NewsItem).order_by(NewsItem.published_at.desc()).limit(limit).all()
    return [
        NewsItemOut(
            id=r.id,
            title=r.title,
            source_name=r.source_name,
            source_url=r.source_url,
            published_at=r.published_at,
            summary_en=r.summary_en,
            summary_hi=r.summary_hi,
        )
        for r in rows
    ]
