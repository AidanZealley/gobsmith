"""Gobsmith's server: the voice library (`store`), the voice engine (`engine`) and two HTTP APIs over them.

Run:  uv run gobsmith-server   (from apps/server; serves on 0.0.0.0:8790, or $HOST/$PORT)

/api/* is the creator's own, used by the React app. /v1/* is the public, OpenAI-style one apps use: it lists published
voices and speaks with them. Both speak through the same `speech()`. Audio files are served under /files/<id>.wav, and
everything else is the built React app, when there is one (`npm run build`).
"""
import asyncio, io, os, re, subprocess, tempfile, threading, time
from pathlib import Path
from uuid import uuid4

import numpy as np
import soundfile as sf
import uvicorn
from fastapi import FastAPI, File, Form, Header, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import engine, store
from .effects.api import router as effects_router
from .engine import SR

app = FastAPI(title="Gobsmith")
app.include_router(effects_router)


@app.exception_handler(store.NotFound)
def not_found(_: Request, e: store.NotFound):
    return api_error(404, str(e))


@app.exception_handler(store.Invalid)
def invalid(_: Request, e: store.Invalid):
    return api_error(400, str(e))


def api_error(status, message):
    return JSONResponse({"error": {"message": message}}, status_code=status)


# ---------- creator API ----------
# Every change returns the voice as it now is, so the app can show it without asking again.

@app.get("/api/config")
def config():
    return {"apiKeyRequired": API_KEY is not None, "langs": list(engine.LANGS)}


@app.get("/api/voices")
def list_all():
    return store.summaries()


@app.get("/api/voices/{id}")
def get_voice(id: str):
    return store.voice(id)


class VoicePatch(BaseModel):
    name: str | None = None
    favourite: bool | None = None
    sample_text: str | None = None
    lang: str | None = None


@app.patch("/api/voices/{id}")
def patch_voice(id: str, r: VoicePatch):
    if r.lang is not None and r.lang not in engine.LANGS:
        raise store.Invalid(f"lang must be one of {', '.join(engine.LANGS)}.")
    store.update_voice(id, name=r.name, favourite=r.favourite, lang=r.lang, sample_text=r.sample_text)
    return store.voice(id)


@app.delete("/api/voices/{id}")
def delete_voice(id: str):
    store.delete_voice(id)
    return {"deleted": id}


class NewMood(BaseModel):
    name: str


@app.post("/api/voices/{id}/moods")
def add_mood(id: str, r: NewMood):
    store.add_mood(id, r.name)
    return store.voice(id)  # the new mood is the newest, so last


class MoodPatch(BaseModel):
    name: str | None = None
    clip: str | None = None  # a take or sentence of this mood: makes it the mood's clip, which publishes it


@app.patch("/api/voices/{id}/moods/{mood}")
def patch_mood(id: str, mood: str, r: MoodPatch):
    store.update_mood(id, mood, name=r.name, clip=r.clip)
    return store.voice(id)


class ReferenceClipSelection(BaseModel):
    selected: bool


@app.put("/api/voices/{id}/moods/{mood}/reference/{clip}")
def select_reference_clip(id: str, mood: str, clip: str, r: ReferenceClipSelection):
    store.select_reference_clip(id, mood, clip, r.selected)
    return store.voice(id)


@app.delete("/api/voices/{id}/moods/{mood}")
def delete_mood(id: str, mood: str):
    store.delete_mood(id, mood)
    return store.voice(id)


class NewRound(BaseModel):
    voice: str | None = None  # none: this round starts a new designed voice
    name: str = ""  # the new voice's name
    lang: str = "en"
    mood: str = "base"
    prompt: str
    line: str
    seed: int | None = None
    temperature: float = Field(0.9, gt=0, le=2)  # sampling: lower is steadier, higher more varied


@app.post("/api/rounds")
def add_round(r: NewRound):
    voice, takes = store.add_round(r.voice, r.mood, r.prompt, r.line, r.seed, r.temperature, name=r.name, lang=r.lang)
    engine.queue_takes(takes)
    return store.voice(voice)


@app.post("/api/rounds/{id}/takes")
def more_takes(id: str):
    voice, takes = store.more_takes(id)
    engine.queue_takes(takes)
    return store.voice(voice)


@app.post("/api/takes/{id}/retry")
def retry_take(id: str):
    voice = store.retry("takes", id)
    engine.queue_takes([id])
    return store.voice(voice)


@app.delete("/api/takes/{id}")
def delete_take(id: str):
    """The voice as it now is, or `{"deleted": <voice id>}` when this was an unpublished voice's last take."""
    voice, gone = store.delete_take(id)
    return {"deleted": voice} if gone else store.voice(voice)


@app.post("/api/recordings")
def add_recording(file: UploadFile = File(...), voice: str = Form(""), name: str = Form(""), mood: str = Form("base"),
                  source: str = Form("upload"), lang: str = Form("en")):
    """A recording, in any format afconvert (built into macOS) reads. Without `voice`, it starts a new recorded voice
    (named `name`). It's stored as 24 kHz mono, then transcribed and cut into sentences in the background."""
    if source not in ("upload", "mic"):
        raise store.Invalid("source is upload or mic.")
    with tempfile.TemporaryDirectory() as tmp:
        src, wav = Path(tmp) / ("upload" + Path(file.filename or "").suffix), Path(tmp) / "recording.wav"
        src.write_bytes(file.file.read())
        p = subprocess.run(["afconvert", "-f", "WAVE", "-d", f"LEI16@{SR}", "-c", "1", str(src), str(wav)],
                           capture_output=True, text=True)
        if p.returncode:
            raise store.Invalid(f"Couldn't read that audio file: {p.stderr.strip()[:200]}")
        seconds = round(sf.info(wav).duration, 2)
        voice_id, id = store.add_recording(
            voice or None, mood, source, file.filename if source == "upload" else time.strftime("Recorded %-d %b"),
            seconds, voice_name=name, lang=lang)
        wav.rename(store.audio(id))
    engine.queue_recording(id)
    return store.voice(voice_id)


@app.post("/api/recordings/{id}/retry")
def retry_recording(id: str):
    voice = store.retry("recordings", id)
    engine.queue_recording(id)
    return store.voice(voice)


@app.delete("/api/recordings/{id}")
def delete_recording(id: str):
    """The voice as it now is, or `{"deleted": <voice id>}` when this was an unpublished voice's last recording."""
    voice, gone = store.delete_recording(id)
    return {"deleted": voice} if gone else store.voice(voice)


# ---------- speech, for apps and the app's own player ----------

API_KEY = os.environ.get("GOBSMITH_API_KEY")  # optional; when set, /v1 requires "Authorization: Bearer <key>"
SPEECH_FORMATS = {"mp3": "audio/mpeg", "wav": "audio/wav", "pcm": "audio/pcm"}
SENTENCE_END = re.compile(r"(?<=[.!?…])[\"'”’)\]]*\s+")


def unauthorized(authorization):
    return API_KEY is not None and authorization != f"Bearer {API_KEY}"


def voice_id(voice, mood):
    """The id apps use: the voice's own id for its base voice, `<voice>.<mood>` for a mood. Ids never contain dots."""
    return voice if mood == "base" else f"{voice}.{mood}"


def sentences(text):
    """One generation per sentence keeps the voice from drifting, and lets the first sentence play sooner."""
    return [s for s in (" ".join(p.split()) for p in SENTENCE_END.split(text)) if s]


class Encoder:
    """Float audio chunks in, bytes of one continuous stream out."""

    def __init__(self, fmt):
        self.fmt, self.buf, self.sent = fmt, io.BytesIO(), 0
        if fmt == "mp3":
            self.file = sf.SoundFile(self.buf, "w", SR, 1, format="MP3")

    def header(self):
        if self.fmt != "wav":
            return b""
        unknown = 0xFFFFFFFF  # length isn't known while streaming; players read to the end
        return (b"RIFF" + unknown.to_bytes(4, "little") + b"WAVEfmt " + (16).to_bytes(4, "little")
                + (1).to_bytes(2, "little") + (1).to_bytes(2, "little") + SR.to_bytes(4, "little")
                + (SR * 2).to_bytes(4, "little") + (2).to_bytes(2, "little") + (16).to_bytes(2, "little")
                + b"data" + unknown.to_bytes(4, "little"))

    def chunk(self, audio):
        if self.fmt != "mp3":
            return (np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes()
        self.file.write(audio)
        return self._new_bytes()

    def end(self):
        if self.fmt != "mp3":
            return b""
        self.file.close()
        return self._new_bytes()

    def _new_bytes(self):
        # At close, libsndfile rewrites the first mp3 frame with a length header that was already sent. Players then
        # estimate the length, as they do for any streamed mp3; the audio itself is unaffected.
        data = self.buf.getvalue()[self.sent:]
        self.sent += len(data)
        return data


class SpeechReq(BaseModel):
    input: str
    voice: str
    model: str | None = None  # accepted for OpenAI compatibility; Gobsmith has one speech model
    response_format: str = "mp3"
    speed: float = 1.0


async def speech(r: SpeechReq):
    """Speak `input` as a published voice or mood, streaming the audio as each piece is generated."""
    if r.response_format not in SPEECH_FORMATS:
        return api_error(400, f"response_format must be one of {', '.join(SPEECH_FORMATS)}.")
    parts = sentences(r.input)
    if not parts:
        return api_error(400, "Nothing to say.")
    voice, _, mood = r.voice.partition(".")
    found = store.resolve(voice, mood or "base") if "." not in mood else None
    if not found:
        return api_error(404, f"No voice “{r.voice}”. GET /v1/audio/voices lists them.")

    loop, queue, cancelled = asyncio.get_running_loop(), asyncio.Queue(), threading.Event()
    put = lambda item: loop.call_soon_threadsafe(queue.put_nowait, item)
    trace = (uuid4().hex, r.voice) if engine.SPEECH_DEBUG else None
    job = engine.gpu.submit(engine.speak, *found, parts, r.speed, put, cancelled, trace=trace)
    job.add_done_callback(lambda f: put(f.exception() or StopAsyncIteration()))

    async def stream():
        enc = Encoder(r.response_format)
        try:
            yield enc.header()
            while not isinstance(item := await queue.get(), BaseException):
                yield enc.chunk(item)
            if not isinstance(item, StopAsyncIteration):
                raise item  # headers are sent by now, so the client sees a truncated stream
            yield enc.end()
        finally:
            cancelled.set()  # client went away: stop generating

    return StreamingResponse(stream(), media_type=SPEECH_FORMATS[r.response_format])


@app.post("/api/speech")
async def api_speech(r: SpeechReq):
    return await speech(r)


@app.get("/v1/audio/voices")
def v1_voices(authorization: str | None = Header(None)):
    if unauthorized(authorization):
        return api_error(401, "Missing or wrong API key.")
    return [{"id": voice_id(m["voice"], m["mood"]),
             "name": m["voice_name"] if m["mood"] == "base" else f"{m['voice_name']} ({m['mood_name']})",
             "languages": [m["lang"]]}
            for m in store.published()]


@app.post("/v1/audio/speech")
async def v1_speech(r: SpeechReq, authorization: str | None = Header(None)):
    if unauthorized(authorization):
        return api_error(401, "Missing or wrong API key.")
    return await speech(r)


app.mount("/files", StaticFiles(directory=store.AUDIO, check_dir=False), name="files")

WEB = Path(__file__).parents[3] / "web" / "dist"


@app.get("/{path:path}", include_in_schema=False)
def web_app(path: str):
    """The built app: its own files as they are, and any other path is one of its pages (apps/web/src/lib/route.ts),
    so a reload or a shared link works. Declared last, so it only gets what the APIs above don't match."""
    if path.split("/")[0] in ("api", "v1", "files"):
        return api_error(404, "Not found.")
    file = (WEB / path).resolve()
    if file.is_file() and file.is_relative_to(WEB.resolve()):
        return FileResponse(file)
    if not (WEB / "index.html").is_file():
        return api_error(404, "The app isn't built. Run `npm run build`, or `npm run dev` for the dev server on :5190.")
    return FileResponse(WEB / "index.html")


def main():
    store.init()
    engine.gpu.submit(engine.warm_up)
    host, port = os.environ.get("HOST", "0.0.0.0"), int(os.environ.get("PORT", 8790))
    print(f"Gobsmith server on http://{host}:{port}, data in {store.DATA}, models on {engine.device()}", flush=True)
    uvicorn.run(app, host=host, port=port, log_level="warning")


if __name__ == "__main__":
    main()
