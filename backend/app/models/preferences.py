from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class NotFoundSoundPreference(Base):
    __tablename__ = "not_found_sound_preferences"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_not_found_sound_singleton"),
        CheckConstraint("sound_key IN ('fail1', 'fail2', 'fail3')", name="ck_not_found_sound_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    sound_key: Mapped[str] = mapped_column(String(32), nullable=False, default="fail1", server_default="fail1")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())
