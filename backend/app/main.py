from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .loader import load_campaign

app = FastAPI(title="抗美援朝沙盘数据", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict:
    return {"service": "kmyc", "campaign": "/api/campaign", "docs": "/docs"}


@app.get("/api/health")
def health() -> dict:
    data = load_campaign()
    return {
        "ok": True,
        "sample": data.meta.sample,
        "title": data.meta.title,
        "start": data.meta.start,
        "end": data.meta.end,
    }


@app.get("/api/campaign")
def campaign() -> dict:
    return load_campaign().model_dump()


@app.get("/api/timeline")
def timeline() -> dict:
    data = load_campaign()
    return {
        "start": data.meta.start,
        "end": data.meta.end,
        "sample": data.meta.sample,
        "disclaimer": data.meta.disclaimer,
        "phases": [phase.model_dump() for phase in data.phases],
        "keyframes": [
            {
                "id": frame.id,
                "date": frame.date,
                "phaseId": frame.phaseId,
                "note": frame.note,
            }
            for frame in data.keyframes
        ],
    }


@app.get("/api/battles")
def battles() -> dict:
    data = load_campaign()
    return {
        "sample": data.meta.sample,
        "disclaimer": data.meta.disclaimer,
        "battles": [battle.model_dump() for battle in data.battles],
    }
