from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, update
from app.db.base import get_db
from app.models.market import Alert

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("")
async def get_alerts(db: AsyncSession = Depends(get_db)):
    """Get all alerts, newest first."""
    result = await db.execute(
        select(Alert).order_by(desc(Alert.created_at)).limit(50)
    )
    alerts = result.scalars().all()
    return [_alert_to_dict(a) for a in alerts]


@router.patch("/{alert_id}/read")
async def mark_read(alert_id: int, db: AsyncSession = Depends(get_db)):
    await db.execute(update(Alert).where(Alert.id == alert_id).values(read=True))
    await db.commit()
    return {"ok": True}


@router.patch("/read-all")
async def mark_all_read(db: AsyncSession = Depends(get_db)):
    await db.execute(update(Alert).values(read=True))
    await db.commit()
    return {"ok": True}


@router.delete("/{alert_id}")
async def dismiss_alert(alert_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if alert:
        await db.delete(alert)
        await db.commit()
    return {"ok": True}


def _alert_to_dict(a: Alert) -> dict:
    return {
        "id": a.id,
        "symbol": a.symbol,
        "message": a.message,
        "severity": a.severity,
        "type": a.alert_type,
        "read": a.read,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }
