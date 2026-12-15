"""The voice engine: every model call, on one worker thread (`gpu`), so concurrent requests queue instead of colliding.

Qwen3-TTS VoiceDesign makes takes from a prompt; Qwen3-TTS Base clones a clip to speak anything; Whisper transcribes
recordings so they can be cut into sentences. The clone model ignores text instructions, so a voice can only be
steered by its clips: that's why moods are clips.
"""
import logging, os, time, zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf

from . import store

HERE = Path(__file__).parent
SR = 24000
MODELS = {
    "design": "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit",
    "clone": "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit",
    "asr": "mlx-community/whisper-large-v3-turbo-asr-fp16",
}
# A voice's language as Qwen3-TTS names it. Voices store the ISO code, which is also what Whisper and apps use.
LANGS = {"en": "english", "zh": "chinese", "de": "german", "fr": "french", "es": "spanish", "it": "italian",
         "pt": "portuguese", "ru": "russian", "ja": "japanese", "ko": "korean"}
STREAM_INTERVAL_S = 0.32  # audio chunk length while streaming; the research measured ~0.55 s to first audio
SPEECH_DEBUG = os.environ.get("GOBSMITH_SPEECH_DEBUG") == "1"
speech_log = logging.getLogger("uvicorn.gobsmith.speech")

gpu = ThreadPoolExecutor(max_workers=1)  # the single owner of the GPU
_models: dict = {}
_embeddings: dict = {}  # clip id -> speaker embedding; clip files never change


def device():
    """Where the models run, for the start-up line, so a missing GPU driver doesn't pass as a slow server."""
    if mx.metal.is_available():
        return "Metal"
    if mx.cuda.is_available():
        return "CUDA"
    return "the CPU (no Metal or CUDA GPU found, so generation will be very slow)"


def _model(kind):
    if kind not in _models:
        if kind == "asr":
            from mlx_audio.stt.utils import load_model as load_stt
            _models[kind] = load_stt(MODELS[kind])
        else:
            from mlx_audio.tts.utils import load_model
            _models[kind] = load_model(MODELS[kind])
    return _models[kind]


def _generate(kind, text, seed, **kw):
    mx.random.seed(seed)
    return np.concatenate([np.array(r.audio.astype(mx.float32)) for r in _model(kind).generate(text, **kw)])


# Raw embeddings from Qwen's speaker encoder share a large common component (different people still score
# ~0.96 cosine). Subtracting a fixed population mean (24 clips of 4 voices, see speaker_mean.npy) restores
# separation: same person ~0.64 (min 0.43), different people ~-0.23 (max 0.34) on the experiment clips.
SPEAKER_MEAN = np.load(HERE / "speaker_mean.npy")


def _embed(audio):
    """Centred, unit-length speaker embedding from the clone model's own speaker encoder."""
    # Give the speaker encoder enough audio for its feature window.
    if len(audio) < SR // 10:
        audio = np.pad(audio, (0, SR // 10 - len(audio)))
    e = np.array(_model("clone").extract_speaker_embedding(mx.array(audio.astype(np.float32))).astype(mx.float32)).ravel()
    e = e / np.linalg.norm(e) - SPEAKER_MEAN
    return e / np.linalg.norm(e)


def _similarity(audio, clip):
    """How alike two speakers sound, from -1 to 1; 0.45 and up is likely the same person. None without a clip."""
    if clip is None:
        return None
    if clip not in _embeddings:
        _embeddings[clip] = _embed(sf.read(store.audio(clip), dtype="float32")[0])
    return round(float(_embed(audio) @ _embeddings[clip]), 2)


# ---------- jobs: queued on the GPU thread, results written to the store ----------

def queue_takes(ids):
    for id in ids:
        gpu.submit(_job, "takes", id, _make_take)


def queue_recording(id):
    gpu.submit(_job, "recordings", id, _cut_recording)


def _job(table, id, work):
    try:
        work(id)
    except Exception as e:  # the take or recording shows as failed, with a retry
        print(f"{table} {id} failed: {e!r}", flush=True)
        store.fail(table, id)


def _make_take(id):
    job = store.take_job(id)
    if not job:  # deleted while it waited
        return
    audio = _generate("design", job["line"], job["seed"], instruct=job["prompt"],
                      lang_code=LANGS.get(job["lang"], "auto"), temperature=job["temperature"])
    sf.write(store.audio(id), audio, SR)
    store.finish_take(id, round(len(audio) / SR, 2), _similarity(audio, job["base_clip"]))


def _cut_recording(id):
    """Transcribe with word timings, group the words into sentences, and cut the usable ones into their own clips."""
    job = store.recording_job(id)
    if not job:
        return
    path = store.audio(id)
    segments = _model("asr").generate(str(path), language=job["lang"], word_timestamps=True).segments
    out = []
    with sf.SoundFile(path) as recording:
        for sentence in group_sentences(segments):
            previous_end = out[-1]["end"] if out else 0
            clip = store.read_excerpt(recording, sentence["start"], sentence["end"], previous_end)
            if not len(clip):
                continue
            sid = store.new_id()
            sf.write(store.audio(sid), clip, recording.samplerate)
            similarity = _similarity(clip, job["base_clip"])
            out.append(dict(id=sid, text=sentence["text"], start=round(sentence["start"], 2),
                            end=round(sentence["end"], 2), usable=True, similarity=similarity))
    store.finish_recording(id, out)


def group_sentences(segments):
    """Whisper segments (with word timings) -> sentences, each {text, start, end}.

    A sentence ends at end punctuation or at the end of a segment, since Whisper often leaves punctuation out when it
    times words but still breaks segments between sentences; those get a full stop. Words it was unsure of (often a
    hallucinated tail on silence) are dropped. Each sentence with detected words can become its own clip.
    """
    def sentence(words):
        text = " ".join(w["word"].strip() for w in words)
        return dict(text=text if text.endswith(ENDS) else text + ".", start=words[0]["start"], end=words[-1]["end"])

    sentences = []
    for seg in segments:
        cur = []
        for w in seg.get("words", []):
            if w.get("probability", 1) < 0.3 or w["end"] <= w["start"]:
                continue
            cur.append(w)
            if w["word"].strip().endswith(ENDS):
                sentences.append(sentence(cur))
                cur = []
        if cur:
            sentences.append(sentence(cur))
    return [s for s in sentences if any(char.isalnum() for char in s["text"])]


ENDS = (".", "!", "?", "…")


# ---------- speech ----------

def speak(clip, ref_text, lang, sentences, speed, emit, cancelled, *, trace=None):
    """GPU thread: stream each sentence's audio to `emit`. The seed comes from the sentence, so it replays identically."""
    for index, sentence in enumerate(sentences, 1):
        if cancelled.is_set():
            return
        seed = zlib.crc32(sentence.encode())
        if trace:
            request_id, voice = trace
            speech_log.info("speech start request=%s sentence=%d voice=%s reference=%s seed=%d text=%r",
                            request_id, index, voice, clip, seed, sentence)
            started = time.perf_counter()
            first_chunk_ms = None
            samples = 0
        status = "failed"
        try:
            m = _model("clone")
            mx.random.seed(seed)
            for r in m.generate(sentence, ref_audio=str(store.audio(clip)), ref_text=ref_text,
                                lang_code=LANGS.get(lang, "auto"), speed=speed, stream=True,
                                streaming_interval=STREAM_INTERVAL_S):
                if cancelled.is_set():
                    break
                audio = np.array(r.audio.astype(mx.float32))
                if trace:
                    if first_chunk_ms is None:
                        first_chunk_ms = round((time.perf_counter() - started) * 1000)
                    samples += audio.size
                emit(audio)
            status = "cancelled" if cancelled.is_set() else "completed"
        finally:
            if trace:
                speech_log.info("speech end request=%s sentence=%d status=%s audio_s=%.3f first_chunk_ms=%s total_ms=%d",
                                request_id, index, status, samples / SR, first_chunk_ms,
                                round((time.perf_counter() - started) * 1000))


def warm_up():
    """Load and compile both TTS models so the first real request isn't 2–4 s slower. The clone model warms up on
    the design model's own output, so it works on an empty library."""
    t = time.perf_counter()
    audio = _generate("design", "Warming up the voices.", 0, instruct="A calm adult voice.", lang_code="english")
    ref = store.DATA / "warm-up.wav"
    sf.write(ref, audio, SR)
    _generate("clone", "Warming up.", 0, ref_audio=str(ref), ref_text="Warming up the voices.", lang_code="english")
    ref.unlink()
    print(f"warm-up done in {time.perf_counter() - t:.1f} s", flush=True)
