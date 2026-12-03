"""Voice Studio: build a voice from a description or a recording, keep it as reference clips, have it read anything.

Run:  uv run gobsmith-server   (from apps/server; serves on 0.0.0.0:8790, or $PORT)

State lives on disk under $GOBSMITH_DATA (default ~/Library/Application Support/Gobsmith) and this process is its
only owner. It lives outside the repo so every worktree, and a future desktop build, share the same voices:
  voices/<slug>/voice.json            name, source, language and its styles: {style: {file, ref_text, ...how it was made}}
  voices/<slug>/styles/<style>.wav    one reference clip per style (mood). "default" always exists.
  takes/<id>.wav + takes.jsonl        every generation, with the exact settings (and builder state) that produced it
A voice can only be steered by its clips: the clone model ignores text instructions, so moods = extra clips.
All MLX work goes through one worker thread (`gpu`), so concurrent requests queue instead of colliding.

Two APIs read the same voices: /api/* is the creator's own, /v1/* is the public, OpenAI-style one apps use.
Only saved voices are served; takes are drafts. A voice's id is its directory name and never changes.
"""
import asyncio, io, json, os, random, re, shutil, subprocess, tempfile, threading, time, uuid, zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
import uvicorn
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

HERE = Path(__file__).parent
DATA = Path(os.environ.get("GOBSMITH_DATA") or Path.home() / "Library/Application Support/Gobsmith")
VOICES, TAKES, LOG = DATA / "voices", DATA / "takes", DATA / "takes.jsonl"
SR = 24000
for _d in (VOICES, TAKES):
    _d.mkdir(parents=True, exist_ok=True)
MODELS = {
    "design": "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit",
    "clone": "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit",
    "asr": "mlx-community/whisper-large-v3-turbo-asr-fp16",
}
LANGS = ["english", "auto", "chinese", "german", "french", "spanish", "italian", "portuguese", "russian", "japanese", "korean"]
WHISPER_LANG = {"english": "en", "chinese": "zh", "german": "de", "french": "fr", "spanish": "es", "italian": "it",
                "portuguese": "pt", "russian": "ru", "japanese": "ja", "korean": "ko"}
PARAGRAPH_GAP_S = 0.45

gpu = ThreadPoolExecutor(max_workers=1)  # the single owner of the GPU
_models: dict = {}
_embeddings: dict = {}  # (path, mtime) -> speaker embedding, for "compare with voice"


# ---------- GPU-thread work ----------

def _model(kind):
    if kind not in _models:
        if kind == "asr":
            from mlx_audio.stt.utils import load_model as load_stt
            _models[kind] = load_stt(MODELS[kind])
        else:
            from mlx_audio.tts.utils import load_model
            _models[kind] = load_model(MODELS[kind])
    return _models[kind]


def _tts(kind, text, seed, **kw):
    m = _model(kind)
    mx.random.seed(seed)
    t = time.perf_counter()
    audio = np.concatenate([np.array(r.audio.astype(mx.float32)) for r in m.generate(text, **kw)])
    return audio, time.perf_counter() - t


# Raw embeddings from Qwen's speaker encoder share a large common component (different people still score
# ~0.96 cosine). Subtracting a fixed population mean (24 clips of 4 voices, see speaker_mean.npy) restores
# separation: same person ~0.64 (min 0.43), different people ~-0.23 (max 0.34) on the experiment clips.
SPEAKER_MEAN = np.load(HERE / "speaker_mean.npy")
SAME_PERSON_AT, UNSURE_AT = 0.45, 0.30


def _embed(audio):
    """Centred, unit-length speaker embedding from the clone model's own speaker encoder."""
    e = np.array(_model("clone").extract_speaker_embedding(mx.array(audio.astype(np.float32))).astype(mx.float32)).ravel()
    e = e / np.linalg.norm(e) - SPEAKER_MEAN
    return e / np.linalg.norm(e)


def _clip_embedding(path: Path):
    key = (str(path), path.stat().st_mtime)
    if key not in _embeddings:
        _embeddings[key] = _embed(sf.read(path, dtype="float32")[0])
    return _embeddings[key]


def _transcribe(wav: Path, lang: str):
    return _model("asr").generate(str(wav), language=WHISPER_LANG.get(lang)).text.strip()


def on_gpu(fn, *args, **kw):
    return gpu.submit(fn, *args, **kw).result()


# ---------- disk state ----------

def takes():
    if not LOG.exists():
        return []
    return [json.loads(l) for l in LOG.read_text().splitlines() if l.strip()]


def record_take(kind, audio, gen_s, params):
    tid = time.strftime("%m%d-%H%M%S-") + uuid.uuid4().hex[:4]
    sf.write(TAKES / f"{tid}.wav", audio, SR)
    rec = dict(id=tid, kind=kind, file=f"takes/{tid}.wav", audio_s=round(len(audio) / SR, 2), gen_s=round(gen_s, 2),
               created=time.time(), **params)
    with LOG.open("a") as f:
        f.write(json.dumps(rec) + "\n")
    return rec


def slugify(name):
    s = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    if not s:
        raise HTTPException(400, "Give it a name.")
    return s


def load_voice(slug):
    vj = VOICES / slugify(slug) / "voice.json"
    if not vj.exists():
        raise HTTPException(404, "No such voice.")
    return json.loads(vj.read_text())


def voices():
    out = []
    for vj in VOICES.glob("*/voice.json"):
        v = json.loads(vj.read_text())
        slug = vj.parent.name
        out.append({**v, "slug": slug,
                    "styles": {k: {**s, "file": f"voices/{slug}/{s['file']}"} for k, s in v["styles"].items()}})
    return sorted(out, key=lambda v: -v.get("created", 0))


def save_clip(wav_src, ref_text, *, style="default", name=None, voice=None, lang="english", source, **meta):
    """Create a new voice (name=...) or add/replace a style on an existing one (voice=slug)."""
    style = slugify(style or "default")
    if voice:
        slug = slugify(voice)
        v = load_voice(slug)
    else:
        slug = slugify(name)
        if (VOICES / slug / "voice.json").exists():
            raise HTTPException(409, f"A voice called “{name}” already exists. Add a style to it instead.")
        v = dict(name=name, source=source, lang=lang, created=time.time(), styles={})
    d = VOICES / slug
    (d / "styles").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(wav_src, d / "styles" / f"{style}.wav")
    v["styles"][style] = dict(file=f"styles/{style}.wav", ref_text=ref_text, source=source, lang=lang,
                              created=time.time(), **meta)
    (d / "voice.json").write_text(json.dumps(v, indent=2))
    return {"voice": slug, "style": style}


def migrate():
    """v1 voices had a single ref.wav + ref_text; they become the 'default' style."""
    for vj in VOICES.glob("*/voice.json"):
        v = json.loads(vj.read_text())
        if "styles" in v:
            continue
        d = vj.parent
        (d / "styles").mkdir(exist_ok=True)
        (d / "ref.wav").rename(d / "styles" / "default.wav")
        keep = {k: v.pop(k) for k in list(v) if k not in ("name", "source", "lang", "created")}
        v["styles"] = {"default": dict(file="styles/default.wav", source=v["source"], lang=v.get("lang", "english"), **keep)}
        vj.write_text(json.dumps(v, indent=2))


# ---------- API ----------

app = FastAPI(title="Voice Studio")


class DesignReq(BaseModel):
    description: str
    text: str
    lang: str = "english"
    temperature: float = 0.9
    seed: int | None = None
    compare_voice: str | None = None  # score the take's speaker similarity against this voice's default clip
    builder: dict | None = None  # the UI's selections, stored so a take can be loaded back into the builder


@app.post("/api/design")
def design(r: DesignReq):
    if not r.description.strip():
        raise HTTPException(400, "Describe the voice first.")
    seed = random.randrange(2**31) if r.seed is None else r.seed
    audio, gen_s = on_gpu(_tts, "design", r.text, seed, instruct=r.description, lang_code=r.lang, temperature=r.temperature)
    params = dict(description=r.description, text=r.text, lang=r.lang, temperature=r.temperature, seed=seed,
                  model=MODELS["design"], builder=r.builder)
    if r.compare_voice:
        v = load_voice(r.compare_voice)
        ref = VOICES / slugify(r.compare_voice) / v["styles"]["default"]["file"]
        sim = on_gpu(lambda: float(_embed(audio) @ _clip_embedding(ref)))
        verdict = "likely same person" if sim >= SAME_PERSON_AT else "unsure" if sim >= UNSURE_AT else "different person"
        params["compare"] = dict(voice=r.compare_voice, voice_name=v["name"], similarity=round(sim, 2), verdict=verdict)
    return record_take("design", audio, gen_s, params)


class SaveReq(BaseModel):
    take_id: str
    name: str | None = None  # new voice...
    voice: str | None = None  # ...or add to this existing voice
    style: str = "default"


@app.post("/api/voices/from-take")
def save_from_take(r: SaveReq):
    t = next((t for t in takes() if t["id"] == r.take_id and t["kind"] == "design"), None)
    if not t:
        raise HTTPException(404, "Take not found.")
    return save_clip(DATA / t["file"], t["text"], style=r.style, name=r.name, voice=r.voice, lang=t["lang"],
                     source="designed", description=t["description"], seed=t["seed"],
                     temperature=t["temperature"], take_id=t["id"])


@app.post("/api/voices/import")
def import_clip(name: str = Form(""), voice: str = Form(""), style: str = Form("default"), transcript: str = Form(""),
                lang: str = Form("english"), file: UploadFile = File(...)):
    """A real recording as a voice or as a new style of one. afconvert (built into macOS) reads any format."""
    with tempfile.TemporaryDirectory() as tmp:
        src, wav = Path(tmp) / ("upload" + Path(file.filename or "").suffix), Path(tmp) / "clip.wav"
        src.write_bytes(file.file.read())
        p = subprocess.run(["afconvert", "-f", "WAVE", "-d", f"LEI16@{SR}", "-c", "1", str(src), str(wav)],
                           capture_output=True, text=True)
        if p.returncode:
            raise HTTPException(400, f"Couldn't read that audio file: {p.stderr.strip()[:200]}")
        dur = sf.info(wav).duration
        if dur > 30:
            raise HTTPException(400, f"Clip is {dur:.0f} s. Use 5–15 s of one person speaking clearly (trim it first).")
        transcript = transcript.strip() or on_gpu(_transcribe, wav, lang)
        res = save_clip(wav, transcript, style=style, name=name or None, voice=voice or None, lang=lang,
                        source="recorded", original_filename=file.filename, duration_s=round(dur, 2))
    return {**res, "transcript": transcript}


@app.delete("/api/voices/{slug}")
def delete_voice(slug: str):
    load_voice(slug)
    shutil.rmtree(VOICES / slugify(slug))
    return {"deleted": slug}


@app.delete("/api/voices/{slug}/styles/{style}")
def delete_style(slug: str, style: str):
    v = load_voice(slug)
    if style == "default":
        raise HTTPException(400, "The default style is the voice itself. Delete the voice instead.")
    s = v["styles"].pop(style, None)
    if not s:
        raise HTTPException(404, "No such style.")
    (VOICES / slugify(slug) / s["file"]).unlink(missing_ok=True)
    (VOICES / slugify(slug) / "voice.json").write_text(json.dumps(v, indent=2))
    return {"deleted": style}


class ReadReq(BaseModel):
    voice: str
    style: str = "default"
    text: str
    mode: str = "icl"  # icl = clip + transcript; xvec = speaker embedding only
    lang: str | None = None  # default: the style clip's own language
    temperature: float = 0.9
    seed: int | None = None


@app.post("/api/read")
def read(r: ReadReq):
    """One clone call per paragraph, every call anchored to the same reference clip."""
    v = load_voice(r.voice)
    s = v["styles"].get(r.style)
    if not s:
        raise HTTPException(404, "No such style.")
    clip = VOICES / slugify(r.voice) / s["file"]
    paragraphs = [" ".join(p.split()) for p in re.split(r"\n\s*\n", r.text) if p.strip()]
    if not paragraphs:
        raise HTTPException(400, "Nothing to read.")
    seed = random.randrange(2**31) if r.seed is None else r.seed
    lang = r.lang or s.get("lang", "english")
    parts, gen_s, gap = [], 0.0, np.zeros(int(PARAGRAPH_GAP_S * SR), np.float32)
    for i, p in enumerate(paragraphs):
        audio, t = on_gpu(_tts, "clone", p, seed + i, ref_audio=str(clip), ref_text=s["ref_text"] if r.mode == "icl" else None,
                          lang_code=lang, temperature=r.temperature)
        parts += [audio, gap]
        gen_s += t
    return record_take("read", np.concatenate(parts[:-1]), gen_s, dict(
        voice=r.voice, voice_name=v["name"], style=r.style, text=r.text, paragraphs=len(paragraphs), mode=r.mode,
        lang=lang, temperature=r.temperature, seed=seed, model=MODELS["clone"]))


# ---------- public API: OpenAI-style speech ----------
# What any app (or lipservice) uses: list voices, then POST /v1/audio/speech with one of their ids.
# A mood is "<voice>.<mood>"; slugs never contain dots, so the split is unambiguous.

API_KEY = os.environ.get("GOBSMITH_API_KEY")  # optional; when set, /v1 requires "Authorization: Bearer <key>"
SPEECH_FORMATS = {"mp3": "audio/mpeg", "wav": "audio/wav", "pcm": "audio/pcm"}
SENTENCE_END = re.compile(r"(?<=[.!?…])[\"'”’)\]]*\s+")
STREAM_INTERVAL_S = 0.32  # audio chunk length while streaming; the research measured ~0.55 s to first audio


def api_error(status, message):
    return JSONResponse({"error": {"message": message}}, status_code=status)


def unauthorized(authorization):
    return API_KEY is not None and authorization != f"Bearer {API_KEY}"


def voice_id(slug, style):
    return slug if style == "default" else f"{slug}.{style}"


def resolve_voice(vid):
    """Voice id -> (clip path, style), or None. Ids are checked against the slug shape, so no path tricks."""
    slug, _, style = vid.partition(".")
    vj = VOICES / slug / "voice.json"
    if not re.fullmatch(r"[a-z0-9-]+", slug) or not vj.exists():
        return None
    s = json.loads(vj.read_text())["styles"].get(style or "default")
    return (VOICES / slug / s["file"], s) if s else None


def sentences(text):
    """One generation per sentence keeps the voice from drifting, and lets the first sentence play sooner."""
    return [s for s in (" ".join(p.split()) for p in SENTENCE_END.split(text)) if s]


def _speak(clip, style, text, speed, emit, cancelled):
    """GPU thread: stream each sentence's audio to `emit`. The seed comes from the sentence, so it replays identically."""
    m = _model("clone")
    for sentence in sentences(text):
        mx.random.seed(zlib.crc32(sentence.encode()))
        for r in m.generate(sentence, ref_audio=str(clip), ref_text=style["ref_text"], lang_code=style.get("lang", "auto"),
                            speed=speed, stream=True, streaming_interval=STREAM_INTERVAL_S):
            if cancelled.is_set():
                return
            emit(np.array(r.audio.astype(mx.float32)))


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


@app.get("/v1/audio/voices")
def list_voices(authorization: str | None = Header(None)):
    if unauthorized(authorization):
        return api_error(401, "Missing or wrong API key.")
    return [{"id": voice_id(v["slug"], style), "name": v["name"] if style == "default" else f"{v['name']} ({style})",
             "languages": [WHISPER_LANG[s["lang"]]] if s.get("lang") in WHISPER_LANG else []}
            for v in voices() for style, s in sorted(v["styles"].items(), key=lambda kv: kv[0] != "default")]


@app.post("/v1/audio/speech")
async def speech(r: SpeechReq, authorization: str | None = Header(None)):
    if unauthorized(authorization):
        return api_error(401, "Missing or wrong API key.")
    if r.response_format not in SPEECH_FORMATS:
        return api_error(400, f"response_format must be one of {', '.join(SPEECH_FORMATS)}.")
    if not sentences(r.input):
        return api_error(400, "Nothing to say.")
    found = resolve_voice(r.voice)
    if not found:
        return api_error(404, f"No voice “{r.voice}”. GET /v1/audio/voices lists them.")

    loop, queue, cancelled = asyncio.get_running_loop(), asyncio.Queue(), threading.Event()
    put = lambda item: loop.call_soon_threadsafe(queue.put_nowait, item)
    job = gpu.submit(_speak, *found, r.input, r.speed, put, cancelled)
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


# ---------- creator UI ----------

@app.get("/api/state")
def state():
    return {"voices": voices(), "takes": list(reversed(takes()))[:300], "langs": LANGS}


@app.get("/")
def index():
    return FileResponse(HERE / "studio.html", headers={"Cache-Control": "no-store"})


app.mount("/files", StaticFiles(directory=DATA), name="files")


def warm_up():
    """Load and compile both TTS models so the first real request isn't 2–4 s slower."""
    _tts("design", "Warming up.", 0, instruct="A calm adult voice.", lang_code="english")
    v = next(iter(voices()), None)
    if v:
        s = v["styles"]["default"]
        _tts("clone", "Warming up.", 0, ref_audio=str(DATA / s["file"]), ref_text=s["ref_text"], lang_code="english")
    print("warm-up done", flush=True)


def main():
    migrate()
    gpu.submit(warm_up)
    port = int(os.environ.get("PORT", 8790))
    print(f"Gobsmith server on http://0.0.0.0:{port}, data in {DATA}", flush=True)
    uvicorn.run(app, host=os.environ.get("HOST", "0.0.0.0"), port=port, log_level="warning")


if __name__ == "__main__":
    main()
