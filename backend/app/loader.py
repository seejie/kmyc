"""Load and validate campaign JSON. Swap the file (or later a database) here."""

from __future__ import annotations

import json
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

from .models import Campaign

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "campaign.json"


def parse_day(value: str) -> date:
    try:
        year, month, day = (int(part) for part in value.split("-"))
        return date(year, month, day)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"日期格式应为 YYYY-MM-DD，收到 {value!r}") from exc


def _check_span(label: str, coords: list, minimum: int) -> None:
    if len(coords) < minimum:
        raise ValueError(f"{label} 至少需要 {minimum} 个坐标")
    for pair in coords:
        if len(pair) < 2:
            raise ValueError(f"{label} 坐标必须是 [经度, 纬度]")


def validate_campaign(data: Campaign) -> None:
    start = parse_day(data.meta.start)
    end = parse_day(data.meta.end)
    if start >= end:
        raise ValueError("meta.start 必须早于 meta.end")
    if len(data.meta.bbox) != 4:
        raise ValueError("meta.bbox 应为 [西, 南, 东, 北]")
    if data.meta.sample and len(data.meta.disclaimer.strip()) < 4:
        raise ValueError("示例数据必须带有 disclaimer")
    if not data.meta.introduction:
        raise ValueError("meta.introduction 不能为空")

    phases = sorted(data.phases, key=lambda phase: parse_day(phase.start))
    if not phases:
        raise ValueError("至少需要一个阶段")
    if parse_day(phases[0].start) != start or parse_day(phases[-1].end) != end:
        raise ValueError("阶段必须从 meta.start 覆盖到 meta.end")
    for previous, nxt in zip(phases, phases[1:]):
        prev_end = parse_day(previous.end)
        next_start = parse_day(nxt.start)
        if next_start != prev_end + timedelta(days=1):
            raise ValueError(f"阶段 {previous.id} 与 {nxt.id} 之间有空隙或重叠")
        if parse_day(previous.start) > prev_end:
            raise ValueError(f"阶段 {previous.id} 的起止日期颠倒")

    phase_ids = {phase.id for phase in data.phases}
    if len(phase_ids) != len(data.phases):
        raise ValueError("阶段 id 重复")

    seen_frames: set[str] = set()
    for frame in data.keyframes:
        if frame.id in seen_frames:
            raise ValueError(f"关键帧 id 重复: {frame.id}")
        seen_frames.add(frame.id)
        when = parse_day(frame.date)
        if when < start or when > end:
            raise ValueError(f"关键帧 {frame.id} 超出时间范围")
        if frame.phaseId not in phase_ids:
            raise ValueError(f"关键帧 {frame.id} 的 phaseId 不存在")
        for line in frame.frontLines:
            _check_span(f"战线 {line.id}", line.coordinates, 2)
        for arrow in frame.arrows:
            _check_span(f"箭头 {arrow.id}", arrow.path, 2)
            if arrow.activeFrom:
                parse_day(arrow.activeFrom)
            if arrow.activeTo:
                parse_day(arrow.activeTo)

    seen_battles: set[str] = set()
    for battle in data.battles:
        if battle.id in seen_battles:
            raise ValueError(f"战役 id 重复: {battle.id}")
        seen_battles.add(battle.id)
        if battle.phaseId not in phase_ids:
            raise ValueError(f"战役 {battle.id} 的 phaseId 不存在")
        if parse_day(battle.start) > parse_day(battle.end):
            raise ValueError(f"战役 {battle.id} 的起止日期颠倒")
        _check_span(f"战役范围 {battle.id}", battle.area, 3)

    _check_span("三八线", data.lines.parallel38, 2)
    _check_span("军事分界线", data.lines.armistice, 2)
    parse_day(data.lines.armisticeVisibleFrom)

    known_ids = {unit.id for frame in data.keyframes for unit in frame.units}
    seen_orders: set[str] = set()
    for order in data.orders:
        if order.id in seen_orders:
            raise ValueError(f"部署 id 重复: {order.id}")
        seen_orders.add(order.id)
        known_ids.add(order.id)
        start_on = parse_day(order.presentFrom)
        end_on = parse_day(order.presentTo)
        if start_on > end_on:
            raise ValueError(f"部署 {order.id} 的起止日期颠倒")
        if not order.positions:
            raise ValueError(f"部署 {order.id} 至少要有一个位置")
        for point in order.positions:
            parse_day(point.date)
            _check_span(order.id, [point.position], 1)
    for order in data.orders:
        if order.parentId and order.parentId not in known_ids:
            raise ValueError(f"部署 {order.id} 的上级 {order.parentId} 不存在")


@lru_cache(maxsize=1)
def load_campaign() -> Campaign:
    raw = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    data = Campaign.model_validate(raw)
    validate_campaign(data)
    return data


if __name__ == "__main__":
    campaign = load_campaign()
    print(
        campaign.meta.title,
        "sample" if campaign.meta.sample else "reviewed",
        f"phases={len(campaign.phases)}",
        f"keyframes={len(campaign.keyframes)}",
        f"battles={len(campaign.battles)}",
    )
