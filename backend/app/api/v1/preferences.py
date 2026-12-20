"""Private read/update endpoints for the selected not-found sound."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import require_authenticated_operator, require_csrf
from app.db.engine import get_db
from app.schemas.preferences import (
    NotFoundSoundPreferenceRequest,
    NotFoundSoundPreferenceResponse,
)
from app.services.preferences import get_not_found_sound, set_not_found_sound

router = APIRouter(dependencies=[Depends(require_authenticated_operator)])


@router.get(
    "/preferences/not-found-sound",
    response_model=NotFoundSoundPreferenceResponse,
)
def read_not_found_sound(db: Session = Depends(get_db)):
    return NotFoundSoundPreferenceResponse(sound_key=get_not_found_sound(db))


@router.put(
    "/preferences/not-found-sound",
    response_model=NotFoundSoundPreferenceResponse,
    dependencies=[Depends(require_csrf)],
)
def update_not_found_sound(
    request: NotFoundSoundPreferenceRequest,
    db: Session = Depends(get_db),
):
    selected = set_not_found_sound(db, request.sound_key)
    return NotFoundSoundPreferenceResponse(sound_key=selected)
