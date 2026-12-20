"""Persistence for the singleton not-found sound selection."""

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.localization import translate
from app.models import NotFoundSoundPreference

ALLOWED_SOUND_KEYS = frozenset({"fail1", "fail2", "fail3"})
_DEFAULT_SOUND = "fail1"


def get_not_found_sound(db: Session) -> str:
    try:
        with db.begin():
            preference = db.get(NotFoundSoundPreference, 1)
            if preference is None:
                preference = NotFoundSoundPreference(id=1, sound_key=_DEFAULT_SOUND)
                db.add(preference)
                db.flush()
            sound_key = preference.sound_key
        return sound_key
    except SQLAlchemyError as error:
        db.rollback()
        try:
            preference = db.get(NotFoundSoundPreference, 1)
            if preference is not None:
                return preference.sound_key
        except SQLAlchemyError:
            db.rollback()
        raise AppError(503, "service_unavailable", translate("preferences.database_unavailable")) from error


def set_not_found_sound(db: Session, sound_key: str) -> str:
    if sound_key not in ALLOWED_SOUND_KEYS:
        raise AppError(422, "validation_error", translate("preferences.sound_unavailable"))

    try:
        with db.begin():
            preference = db.get(NotFoundSoundPreference, 1)
            if preference is None:
                preference = NotFoundSoundPreference(id=1, sound_key=sound_key)
                db.add(preference)
            else:
                preference.sound_key = sound_key
            db.flush()
        return sound_key
    except SQLAlchemyError as error:
        db.rollback()
        try:
            preference = db.get(NotFoundSoundPreference, 1)
            if preference is not None and preference.sound_key == sound_key:
                return sound_key
        except SQLAlchemyError:
            db.rollback()
        raise AppError(503, "service_unavailable", translate("preferences.database_unavailable")) from error
