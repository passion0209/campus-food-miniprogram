from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class RegisterRequest(BaseModel):
    student_id: str = Field(min_length=4, max_length=20, pattern=r"^[A-Za-z0-9]+$")
    nickname: str = Field(min_length=2, max_length=16)
    password: str = Field(min_length=6, max_length=32)

    @field_validator("nickname")
    @classmethod
    def trim_nickname(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("昵称至少需要 2 个字符")
        return value


class LoginRequest(BaseModel):
    student_id: str = Field(min_length=4, max_length=20, pattern=r"^[A-Za-z0-9]+$")
    password: str = Field(min_length=6, max_length=32)


class RecommendCreate(BaseModel):
    reason: str = Field(min_length=2, max_length=120)

    @field_validator("reason")
    @classmethod
    def trim_reason(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("推荐理由至少需要 2 个字符")
        return value


class FavoriteState(BaseModel):
    shop_id: int
    is_favorite: bool


class SubmissionCreate(BaseModel):
    name: str = Field(min_length=2, max_length=30)
    category: Literal["校内食堂", "校外正餐", "小吃快餐", "东二门夜市"]
    address: str = Field(min_length=2, max_length=80)
    tags: list[str] = Field(default_factory=list)
    description: str = Field(min_length=2, max_length=120)
    distance: int = Field(default=800, ge=0, le=5000)

    @field_validator("name", "address", "description")
    @classmethod
    def trim_text(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("内容不能为空")
        return value

    @field_validator("tags")
    @classmethod
    def trim_tags(cls, value: list[str]) -> list[str]:
        return [tag.strip() for tag in value if tag.strip()][:5]


class RecommendationQuery(BaseModel):
    budget: int = Field(default=30, ge=10, le=100)
    taste: Literal["不限", "清淡", "微辣", "重辣", "甜口"] = "不限"
