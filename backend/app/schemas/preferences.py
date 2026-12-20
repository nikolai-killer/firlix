"""Allowlisted sound preference API models."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SoundKey = Literal["fail1", "fail2", "fail3"]


class NotFoundSoundPreferenceRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    sound_key: SoundKey = Field(alias="soundKey")


class NotFoundSoundPreferenceResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    sound_key: SoundKey = Field(alias="soundKey")
