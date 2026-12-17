"""Campaign schema.

The JSON file is the source of truth. Adding phases, keyframes, units,
arrows, places or battles does not require code changes. Field meanings
are documented in docs/data-schema.md.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class _Model(BaseModel):
    model_config = ConfigDict(extra="allow")


Side = Literal["cpv", "kpa", "un"]


class Meta(_Model):
    id: str
    title: str
    subtitle: str
    sample: bool
    disclaimer: str
    start: str
    end: str
    introduction: list[str]
    bbox: list[float] = Field(min_length=4, max_length=4)


class Place(_Model):
    id: str
    name: str
    position: tuple[float, float]
    rank: int = 2


class StaticLines(_Model):
    parallel38: list[tuple[float, float]]
    armistice: list[tuple[float, float]]
    armisticeVisibleFrom: str


class Phase(_Model):
    id: str
    name: str
    start: str
    end: str
    kicker: str
    narration: list[str]
    marker: bool = False


class FrontLine(_Model):
    id: str
    coordinates: list[tuple[float, float]]


Echelon = Literal["camp", "army", "division", "brigade", "regiment", "battalion", "company"]
Force = Literal["cpv", "kpa", "us", "uk", "rok", "un"]


class Unit(_Model):
    id: str
    name: str
    side: Side
    position: tuple[float, float]
    echelon: Echelon | None = None
    parentId: str | None = None
    schematic: bool | None = None
    remainder: bool | None = None
    role: str | None = None
    sector: str | None = None
    force: Force | None = None


class OrderPosition(_Model):
    date: str
    position: tuple[float, float]


class Order(_Model):
    id: str
    name: str
    side: Side
    echelon: Echelon
    parentId: str | None = None
    remainder: bool | None = None
    force: Force | None = None
    role: str
    sector: str
    presentFrom: str
    presentTo: str
    positions: list[OrderPosition]


class Arrow(_Model):
    id: str
    side: Side
    path: list[tuple[float, float]]
    label: str | None = None
    activeFrom: str | None = None
    activeTo: str | None = None


class Keyframe(_Model):
    id: str
    date: str
    phaseId: str
    note: str | None = None
    frontLines: list[FrontLine]
    units: list[Unit]
    arrows: list[Arrow] = []


class Battle(_Model):
    id: str
    name: str
    start: str
    end: str
    phaseId: str
    center: tuple[float, float]
    zoom: float
    area: list[tuple[float, float]]
    summary: str
    narration: list[str]


class Campaign(_Model):
    meta: Meta
    places: list[Place]
    lines: StaticLines
    phases: list[Phase]
    keyframes: list[Keyframe]
    battles: list[Battle]
    orders: list[Order] = []
