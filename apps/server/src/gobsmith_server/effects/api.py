"""Creator endpoints for generating and keeping sound effects."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import generation, library

router = APIRouter(prefix="/api/effects")


class NewRound(BaseModel):
    effect: str | None = None
    name: str = ""
    prompt: str
    seconds: float = Field(ge=1, le=120)


class EffectPatch(BaseModel):
    name: str | None = None
    clip: str | None = None


def _runner():
    path = generation.runner()
    if path is None:
        raise HTTPException(503, "Set GOBSMITH_STABLE_AUDIO_MLX to an installed Stable Audio MLX directory.")
    return path


@router.get("")
def summaries():
    return library.summaries()


@router.post("/rounds")
def add_round(request: NewRound):
    path = _runner()
    effect, takes = library.add_round(request.effect, request.name, request.prompt, request.seconds)
    generation.queue_takes(takes, path)
    return library.detail(effect)


@router.post("/rounds/{id}/takes")
def more_takes(id: str):
    path = _runner()
    effect, takes = library.more_takes(id)
    generation.queue_takes(takes, path)
    return library.detail(effect)


@router.post("/takes/{id}/retry")
def retry_take(id: str):
    path = _runner()
    effect = library.retry(id)
    generation.queue_takes([id], path)
    return library.detail(effect)


@router.delete("/takes/{id}")
def delete_take(id: str):
    return library.detail(library.delete_take(id))


@router.get("/{id}")
def detail(id: str):
    return library.detail(id)


@router.patch("/{id}")
def update(id: str, request: EffectPatch):
    library.update(id, request.model_dump(exclude_unset=True))
    return library.detail(id)


@router.delete("/{id}")
def delete(id: str):
    library.delete(id)
    return {"deleted": id}
