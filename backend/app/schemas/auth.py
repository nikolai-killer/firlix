from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=256)
    password: str = Field(min_length=1, max_length=1024)


class LoginResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    authenticated: Literal[True]
    csrf_token: str = Field(alias="csrfToken")


class OperatorResponse(BaseModel):
    username: str


class AuthenticatedSessionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    authenticated: Literal[True]
    csrf_token: str = Field(alias="csrfToken")
    operator: OperatorResponse


class UnauthenticatedSessionResponse(BaseModel):
    authenticated: Literal[False]
