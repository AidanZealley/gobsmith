"""The voice library: the one owner of Gobsmith's data.

Everything except audio lives in one SQLite database, `gobsmith.db`, in the data folder. Audio lives beside it as
`audio/<id>.wav`, named by the id of the take, recording or sentence it belongs to; those ids are random and never
reused, so a file never changes once written.

A voice is one person. Its moods are clips of that person: the mood `base` is the voice itself. Designed voices get
takes by sending prompts (each send is a round); recorded voices get them by cutting recordings into sentences. A mood's
`clip` is the id of the take or sentence it uses, or null while it's a draft. A voice is published once its base mood
has a clip, and only then do apps see it (`/v1`).

Takes and recordings carry a status: `pending` while the GPU works on them, then `ready` or `failed`. A restart drops
in-flight work, so `init()` marks anything still pending as failed, ready to retry.
"""
import json, os, random, re, secrets, sqlite3, string, sys, time, uuid
from contextlib import ExitStack, contextmanager
from pathlib import Path

import soundfile as sf

DATA = Path(os.environ.get("GOBSMITH_DATA") or (
    Path.home() / "Library/Application Support/Gobsmith" if sys.platform == "darwin"
    else Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "gobsmith"))
AUDIO = DATA / "audio"
REFERENCE_LIMIT = 15
REFERENCE_GAP = 0.15
DB = DATA / "gobsmith.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS voices (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  kind      TEXT NOT NULL CHECK (kind IN ('designed', 'recorded')),
  lang      TEXT NOT NULL DEFAULT 'en',
  favourite INTEGER NOT NULL DEFAULT 0,
  sample_text TEXT,
  created   REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS moods (
  voice     TEXT NOT NULL REFERENCES voices(id) ON DELETE CASCADE,
  id        TEXT NOT NULL,
  name      TEXT NOT NULL,
  clip      TEXT,  -- the take or sentence this mood uses; null while it's a draft
  root_clip TEXT,  -- designed moods: the base clip this mood's clip was chosen against
  created   REAL NOT NULL,
  PRIMARY KEY (voice, id)
);
CREATE TABLE IF NOT EXISTS rounds (
  id          TEXT PRIMARY KEY,
  voice       TEXT NOT NULL,
  mood        TEXT NOT NULL,
  n           INTEGER NOT NULL,  -- its place in the mood's history: V1, V2...
  prompt      TEXT NOT NULL,
  line        TEXT NOT NULL,     -- what its takes say
  seed        INTEGER,           -- pinned from an earlier take, or null
  temperature REAL NOT NULL,
  created     REAL NOT NULL,
  FOREIGN KEY (voice, mood) REFERENCES moods(voice, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS takes (
  id         TEXT PRIMARY KEY,
  round      TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  n          INTEGER NOT NULL,
  seed       INTEGER NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
  seconds    REAL,
  similarity REAL,  -- to the base clip at the time, for takes of other moods
  created    REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS recordings (
  id      TEXT PRIMARY KEY,
  voice   TEXT NOT NULL,
  mood    TEXT NOT NULL,
  n       INTEGER NOT NULL,  -- R1, R2...
  source  TEXT NOT NULL CHECK (source IN ('upload', 'mic')),
  name    TEXT NOT NULL,
  seconds REAL NOT NULL,
  status  TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
  created REAL NOT NULL,
  FOREIGN KEY (voice, mood) REFERENCES moods(voice, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sentences (
  id         TEXT PRIMARY KEY,
  recording  TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  idx        INTEGER NOT NULL,
  text       TEXT NOT NULL,
  start      REAL NOT NULL,
  end        REAL NOT NULL,
  usable     INTEGER NOT NULL,  -- this excerpt has its own audio file and can be a mood's clip
  similarity REAL
);
CREATE TABLE IF NOT EXISTS combined_references (
  id      TEXT PRIMARY KEY,
  voice   TEXT NOT NULL,
  mood    TEXT NOT NULL,
  sources TEXT NOT NULL,  -- JSON array of selected sentence ids
  text    TEXT NOT NULL,
  seconds REAL NOT NULL,
  UNIQUE (voice, mood, sources),
  FOREIGN KEY (voice, mood) REFERENCES moods(voice, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS rounds_by_voice ON rounds(voice);
CREATE INDEX IF NOT EXISTS takes_by_round ON takes(round);
CREATE INDEX IF NOT EXISTS recordings_by_voice ON recordings(voice);
CREATE INDEX IF NOT EXISTS sentences_by_recording ON sentences(recording);

-- Anything a mood can use as its clip, with what it says.
CREATE VIEW IF NOT EXISTS clips AS
  SELECT t.id, r.voice, r.mood, r.line AS text, t.seconds, t.seed, r.prompt
    FROM takes t JOIN rounds r ON r.id = t.round WHERE t.status = 'ready'
  UNION ALL
  SELECT s.id, c.voice, c.mood, s.text, s.end - s.start, NULL, NULL
    FROM sentences s JOIN recordings c ON c.id = s.recording WHERE s.usable;

CREATE VIEW IF NOT EXISTS speech_clips AS
  SELECT * FROM clips
  UNION ALL
  SELECT id, voice, mood, text, seconds, NULL, NULL FROM combined_references;
"""


class NotFound(Exception):
    pass


class Invalid(Exception):
    pass


def init():
    from .effects.library import SCHEMA as EFFECTS_SCHEMA

    AUDIO.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB)
    db.executescript(SCHEMA + EFFECTS_SCHEMA)  # runs outside tx(): executescript commits as it goes
    db.close()
    with tx() as db:
        if "sample_text" not in {col["name"] for col in db.execute("PRAGMA table_info(voices)")}:
            db.execute("ALTER TABLE voices ADD COLUMN sample_text TEXT")
        db.execute("UPDATE takes SET status = 'failed' WHERE status = 'pending'")
        db.execute("UPDATE recordings SET status = 'failed' WHERE status = 'pending'")
        db.execute("UPDATE effect_takes SET status = 'failed' WHERE status = 'pending'")
        _restore_recording_excerpts(db)


@contextmanager
def tx():
    """One transaction. Each call gets its own connection, so request threads and the GPU thread never share one."""
    db = sqlite3.connect(DB, timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA journal_mode = WAL")
    try:
        db.execute("BEGIN IMMEDIATE")
        yield db
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise
    finally:
        db.close()


def audio(id):
    return AUDIO / f"{id}.wav"


def new_id():
    return uuid.uuid4().hex[:12]


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


# ---------- reading ----------

def summaries():
    """Every voice, newest first, with its moods: what the library lists. Drafts included."""
    with tx() as db:
        voices = [dict(v) for v in db.execute("SELECT * FROM voices ORDER BY created DESC")]
        moods = _moods(db)
    for v in voices:
        v["favourite"] = bool(v["favourite"])
        v["moods"] = moods.get(v["id"], [])
    return voices


def voice(id):
    """One voice with its whole history."""
    with tx() as db:
        v = db.execute("SELECT * FROM voices WHERE id = ?", (id,)).fetchone()
        if not v:
            raise NotFound("No such voice.")
        v = dict(v, favourite=bool(v["favourite"]), moods=_moods(db, id).get(id, []))
        takes = {}
        for t in db.execute("SELECT t.* FROM takes t JOIN rounds r ON r.id = t.round WHERE r.voice = ? ORDER BY t.n",
                            (id,)):
            takes.setdefault(t["round"], []).append(_take(t))
        v["rounds"] = [dict(r, takes=takes.get(r["id"], []))
                       for r in db.execute("SELECT * FROM rounds WHERE voice = ? ORDER BY created", (id,))]
        sentences = {}
        for s in db.execute("SELECT s.* FROM sentences s JOIN recordings c ON c.id = s.recording "
                            "WHERE c.voice = ? ORDER BY s.idx", (id,)):
            sentences.setdefault(s["recording"], []).append(
                dict(id=s["id"], text=s["text"], start=s["start"], end=s["end"], usable=bool(s["usable"]),
                     similarity=s["similarity"]))
        v["recordings"] = [dict(r, sentences=sentences.get(r["id"], []))
                           for r in db.execute("SELECT * FROM recordings WHERE voice = ? ORDER BY created", (id,))]
    return v


def _take(t):
    return dict(id=t["id"], n=t["n"], seed=t["seed"], status=t["status"], seconds=t["seconds"],
                similarity=t["similarity"], created=t["created"])


def _moods(db, voice=None):
    """Moods by voice, base first, each with what its clip says and how it was made."""
    rows = db.execute(
        "SELECT m.voice, m.id, m.name, m.clip, m.root_clip, m.created, c.text, c.seconds, c.seed, c.prompt, refs.sources, s.id AS sentence "
        "FROM moods m LEFT JOIN speech_clips c ON c.id = m.clip "
        "LEFT JOIN combined_references refs ON refs.id = m.clip LEFT JOIN sentences s ON s.id = m.clip "
        + ("WHERE m.voice = ? " if voice else "") + "ORDER BY m.id != 'base', m.created",
        (voice,) if voice else ())
    out = {}
    for m in rows:
        out.setdefault(m["voice"], []).append(
            dict(id=m["id"], name=m["name"], clip=m["clip"], rootClip=m["root_clip"], created=m["created"],
                 text=m["text"], seconds=m["seconds"], seed=m["seed"], prompt=m["prompt"],
                 referenceClips=json.loads(m["sources"]) if m["sources"] else ([m["sentence"]] if m["sentence"] else []),
                 referenceFull=_reference_full(m)))
    return out


def published():
    """What apps see: published voices and their moods that have a clip, as (voice, mood, clip) rows."""
    with tx() as db:
        return [dict(r) for r in db.execute(
            "SELECT v.id AS voice, v.name AS voice_name, v.lang, m.id AS mood, m.name AS mood_name "
            "FROM voices v JOIN moods b ON b.voice = v.id AND b.id = 'base' AND b.clip IS NOT NULL "
            "JOIN moods m ON m.voice = v.id AND m.clip IS NOT NULL "
            "ORDER BY v.created DESC, m.id != 'base', m.created")]


def resolve(voice, mood):
    """A published voice's mood -> (clip id, what the clip says, language), or None."""
    with tx() as db:
        r = db.execute(
            "SELECT m.clip, c.text, v.lang FROM voices v "
            "JOIN moods b ON b.voice = v.id AND b.id = 'base' AND b.clip IS NOT NULL "
            "JOIN moods m ON m.voice = v.id AND m.id = ? JOIN speech_clips c ON c.id = m.clip WHERE v.id = ?",
            (mood, voice)).fetchone()
    return (r["clip"], r["text"], r["lang"]) if r else None


def base_clip(db, voice):
    """The base mood's clip id and seed (for takes), or (None, None)."""
    r = db.execute("SELECT m.clip, c.seed FROM moods m LEFT JOIN clips c ON c.id = m.clip "
                   "WHERE m.voice = ? AND m.id = 'base'", (voice,)).fetchone()
    return (r["clip"], r["seed"]) if r else (None, None)


# ---------- changing ----------

def create_voice(db, kind, name, lang):
    """A new voice with its base mood. Only called with its first round or recording, so there are no empty drafts."""
    alphabet = string.ascii_lowercase + string.digits
    while True:
        id = "".join(secrets.choice(alphabet) for _ in range(8))
        if not db.execute("SELECT 1 FROM voices WHERE id = ?", (id,)).fetchone():
            break
    now = time.time()
    db.execute("INSERT INTO voices (id, name, kind, lang, created) VALUES (?, ?, ?, ?, ?)",
               (id, name.strip() or "Untitled voice", kind, lang or "en", now))
    db.execute("INSERT INTO moods (voice, id, name, created) VALUES (?, 'base', 'Base voice', ?)", (id, now))
    return id


def update_voice(id, name=None, favourite=None, lang=None, sample_text=None):
    with tx() as db:
        _voice_kind(db, id)
        if name is not None:
            if not name.strip():
                raise Invalid("Give it a name.")
            db.execute("UPDATE voices SET name = ? WHERE id = ?", (name.strip(), id))
        if favourite is not None:
            db.execute("UPDATE voices SET favourite = ? WHERE id = ?", (int(favourite), id))
        if lang is not None:
            db.execute("UPDATE voices SET lang = ? WHERE id = ?", (lang, id))
        if sample_text is not None:
            db.execute("UPDATE voices SET sample_text = ? WHERE id = ?", (sample_text.strip() or None, id))


def delete_voice(id):
    with tx() as db:
        _voice_kind(db, id)
        files = _audio_ids(db, "r.voice = ?", "c.voice = ?", (id,))
        files += [r[0] for r in db.execute("SELECT id FROM combined_references WHERE voice = ?", (id,))]
        db.execute("DELETE FROM voices WHERE id = ?", (id,))
    _unlink(files)


def add_mood(voice, name):
    """A new, empty mood. Its id is its name's slug, unique within the voice; it never changes."""
    name = name.strip()
    if not name:
        raise Invalid("Give the mood a name.")
    base = slug(name) or "mood"
    if base == "base":
        base = "base-mood"
    with tx() as db:
        _voice_kind(db, voice)
        taken = {r[0] for r in db.execute("SELECT id FROM moods WHERE voice = ?", (voice,))}
        id, i = base, 2
        while id in taken:
            id, i = f"{base}-{i}", i + 1
        db.execute("INSERT INTO moods (voice, id, name, created) VALUES (?, ?, ?, ?)", (voice, id, name, time.time()))
    return id


def update_mood(voice, mood, name=None, clip=None):
    """Rename a mood, or make a take or sentence its clip: the publish step, since apps hear it straight away."""
    with tx() as db:
        kind = _voice_kind(db, voice)
        if not db.execute("SELECT 1 FROM moods WHERE voice = ? AND id = ?", (voice, mood)).fetchone():
            raise NotFound("No such mood.")
        if name is not None:
            if not name.strip():
                raise Invalid("Give the mood a name.")
            db.execute("UPDATE moods SET name = ? WHERE voice = ? AND id = ?", (name.strip(), voice, mood))
        if clip is not None:
            if not db.execute("SELECT 1 FROM clips WHERE id = ? AND voice = ? AND mood = ?",
                              (clip, voice, mood)).fetchone():
                raise Invalid("That clip isn't a finished take or usable sentence of this mood.")
            root = base_clip(db, voice)[0] if kind == "designed" and mood != "base" else None
            db.execute("UPDATE moods SET clip = ?, root_clip = ? WHERE voice = ? AND id = ?", (clip, root, voice, mood))


def _reference_duration(clip, combined_seconds):
    if combined_seconds is not None:
        return combined_seconds
    return sf.info(audio(clip)).duration if clip else 0


def _reference_full(row):
    try:
        return _reference_duration(row["sentence"], row["seconds"] if row["sources"] else None) >= REFERENCE_LIMIT
    except (OSError, sf.LibsndfileError):
        return False


def select_reference_clip(voice, mood, clip, selected):
    """Publish the new selection only after its audio is ready."""
    try:
        with ExitStack() as rollback:
            with tx() as db:
                if _voice_kind(db, voice) != "recorded":
                    raise Invalid("Only recorded voices can select recording excerpts.")
                current = db.execute(
                    """SELECT m.clip, refs.sources, refs.seconds
                       FROM moods m LEFT JOIN combined_references refs ON refs.id = m.clip
                       WHERE m.voice = ? AND m.id = ?""", (voice, mood)
                ).fetchone()
                if current is None:
                    raise NotFound("No such mood.")
                ids = json.loads(current["sources"] or "[]")
                if not ids and current["clip"]:
                    ids = [current["clip"]]
                if selected == (clip in ids):
                    return
                if selected:
                    if not db.execute("SELECT 1 FROM clips WHERE id = ? AND voice = ? AND mood = ?",
                                      (clip, voice, mood)).fetchone():
                        raise Invalid("That excerpt isn't usable in this mood.")
                    if _reference_duration(current["clip"], current["seconds"]) >= REFERENCE_LIMIT:
                        raise Invalid("You have at least 15 seconds selected. Remove a clip to add another.")
                    sf.info(audio(clip))  # Validate the file even if it becomes a single-clip reference.
                    ids.append(clip)
                else:
                    ids.remove(clip)

                reference = next(iter(ids), None)
                if len(ids) > 1:
                    reference = _save_combined_reference(db, voice, mood, ids, rollback)
                db.execute("UPDATE moods SET clip = ? WHERE voice = ? AND id = ?", (reference, voice, mood))
            rollback.pop_all()  # The database now owns the new audio file.
    except (OSError, sf.LibsndfileError) as exc:
        raise Invalid("Couldn't read or combine the selected audio.") from exc


def _save_combined_reference(db, voice, mood, selected, rollback):
    # Use the same cache key and audio assembly for every selection of these clips.
    ids = sorted(selected)
    sources = json.dumps(ids)
    saved = db.execute(
        "SELECT id FROM combined_references WHERE voice = ? AND mood = ? AND sources = ?",
        (voice, mood, sources)
    ).fetchone()
    if saved:
        return saved["id"]

    reference = new_id()
    path = audio(reference)
    rollback.callback(path.unlink, missing_ok=True)
    seconds = _write_combined_audio(path, ids)
    transcripts = [db.execute("SELECT text FROM sentences WHERE id = ?", (id,)).fetchone()[0] for id in ids]
    db.execute(
        "INSERT INTO combined_references (id, voice, mood, sources, text, seconds) VALUES (?, ?, ?, ?, ?, ?)",
        (reference, voice, mood, sources, " ".join(transcripts), seconds)
    )
    return reference


def _write_combined_audio(path, ids):
    with sf.SoundFile(path, "w", samplerate=24000, channels=1, subtype="PCM_16") as wav:
        silence = bytes(round(REFERENCE_GAP * wav.samplerate) * 2)  # PCM_16 uses two bytes per sample
        for index, source in enumerate(ids):
            if index:
                wav.buffer_write(silence, dtype="int16")
            with sf.SoundFile(audio(source)) as part:
                wav.buffer_write(part.buffer_read(part.frames, dtype="int16"), dtype="int16")
        return wav.frames / wav.samplerate


def delete_mood(voice, mood):
    if mood == "base":
        raise Invalid("The base voice is the voice itself. Delete the voice instead.")
    with tx() as db:
        files = _audio_ids(db, "r.voice = ? AND r.mood = ?", "c.voice = ? AND c.mood = ?", (voice, mood))
        files += [r[0] for r in db.execute("SELECT id FROM combined_references WHERE voice = ? AND mood = ?", (voice, mood))]
        if not db.execute("DELETE FROM moods WHERE voice = ? AND id = ?", (voice, mood)).rowcount:
            raise NotFound("No such mood.")
    _unlink(files)


def add_round(voice, mood, prompt, line, seed, temperature, *, name="", lang="en"):
    """A round of takes for one mood, creating the voice when there isn't one yet. Returns (voice id, new take ids).

    A pinned seed makes one take (more would be identical). Otherwise three, and a mood's first round starts from the
    base clip's seed, so its first take stays closest to the base voice.
    """
    if not prompt.strip():
        raise Invalid("Describe the voice first.")
    if not line.strip():
        raise Invalid("Give the takes something to say.")
    with tx() as db:
        if voice is None:
            voice = create_voice(db, "designed", name, lang)
        elif _voice_kind(db, voice) != "designed":
            raise Invalid("Recorded voices get new clips from recordings.")
        if not db.execute("SELECT 1 FROM moods WHERE voice = ? AND id = ?", (voice, mood)).fetchone():
            raise NotFound("No such mood.")
        n = _next_n(db, "rounds", "voice = ? AND mood = ?", (voice, mood))
        if seed is not None:
            seeds = [seed]
        else:
            seeds = [random.randrange(2**31) for _ in range(3)]
            base_seed = base_clip(db, voice)[1]
            if mood != "base" and n == 1 and base_seed is not None:
                seeds[0] = base_seed
        id = new_id()
        db.execute("INSERT INTO rounds (id, voice, mood, n, prompt, line, seed, temperature, created) "
                   "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                   (id, voice, mood, n, prompt.strip(), " ".join(line.split()), seed, temperature, time.time()))
        return voice, _add_takes(db, id, seeds)


def more_takes(round):
    """Three more takes for a round, with fresh seeds. Returns (voice id, new take ids)."""
    with tx() as db:
        r = db.execute("SELECT voice FROM rounds WHERE id = ?", (round,)).fetchone()
        if not r:
            raise NotFound("No such round.")
        return r["voice"], _add_takes(db, round, [random.randrange(2**31) for _ in range(3)])


def _add_takes(db, round, seeds):
    n = _next_n(db, "takes", "round = ?", (round,))
    ids = [new_id() for _ in seeds]
    db.executemany("INSERT INTO takes (id, round, n, seed, status, created) VALUES (?, ?, ?, ?, 'pending', ?)",
                   [(id, round, n + i, s, time.time()) for i, (id, s) in enumerate(zip(ids, seeds))])
    return ids


def take_job(id):
    """What the GPU needs to make a take: its round's recipe, the voice's language and base clip."""
    with tx() as db:
        r = db.execute("SELECT t.seed, r.prompt, r.line, r.temperature, r.voice, r.mood, v.lang "
                       "FROM takes t JOIN rounds r ON r.id = t.round JOIN voices v ON v.id = r.voice "
                       "WHERE t.id = ?", (id,)).fetchone()
        if not r:
            return None
        return dict(r, base_clip=base_clip(db, r["voice"])[0] if r["mood"] != "base" else None)


def delete_take(id):
    """Remove a take, and its round once it has none left. Returns (voice id, whether the voice went too), as
    `delete_recording` does."""
    with tx() as db:
        r = db.execute("SELECT r.voice, t.round FROM takes t JOIN rounds r ON r.id = t.round WHERE t.id = ?",
                       (id,)).fetchone()
        if not r:
            raise NotFound("No such take.")
        if db.execute("SELECT 1 FROM moods WHERE clip = ?", (id,)).fetchone():
            raise Invalid("A mood uses this take. Choose another clip first.")
        db.execute("DELETE FROM takes WHERE id = ?", (id,))
        db.execute("DELETE FROM rounds WHERE id = ? AND NOT EXISTS (SELECT 1 FROM takes WHERE round = ?)",
                   (r["round"], r["round"]))
        empty = _drop_if_empty(db, r["voice"])
    _unlink([id])
    return r["voice"], empty


def finish_take(id, seconds, similarity):
    with tx() as db:
        kept = db.execute("UPDATE takes SET status = 'ready', seconds = ?, similarity = ? WHERE id = ?",
                          (seconds, similarity, id)).rowcount
    if not kept:  # its voice or mood was deleted while the GPU worked on it
        _unlink([id])


def retry(table, id):
    """Put a failed take or recording back in the queue. Returns its voice id."""
    with tx() as db:
        if table == "takes":
            r = db.execute("SELECT r.voice, t.status FROM takes t JOIN rounds r ON r.id = t.round WHERE t.id = ?",
                           (id,)).fetchone()
        else:
            r = db.execute("SELECT voice, status FROM recordings WHERE id = ?", (id,)).fetchone()
        if not r:
            raise NotFound("Nothing to retry.")
        if r["status"] != "failed":
            raise Invalid("Only failed work can be retried.")
        db.execute(f"UPDATE {table} SET status = 'pending' WHERE id = ?", (id,))
        return r["voice"]


def fail(table, id):
    with tx() as db:
        db.execute(f"UPDATE {table} SET status = 'failed' WHERE id = ?", (id,))


def add_recording(voice, mood, source, name, seconds, *, voice_name="", lang="en"):
    """A recording for one mood, creating the voice when there isn't one yet. The caller writes its audio to
    `audio(<recording id>)` first. Returns (voice id, recording id)."""
    id = new_id()
    with tx() as db:
        if voice is None:
            voice = create_voice(db, "recorded", voice_name, lang)
        elif _voice_kind(db, voice) != "recorded":
            raise Invalid("Designed voices get new clips from prompts.")
        if not db.execute("SELECT 1 FROM moods WHERE voice = ? AND id = ?", (voice, mood)).fetchone():
            raise NotFound("No such mood.")
        n = _next_n(db, "recordings", "voice = ? AND mood = ?", (voice, mood))
        db.execute("INSERT INTO recordings (id, voice, mood, n, source, name, seconds, status, created) "
                   "VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
                   (id, voice, mood, n, source, name or "Recording", seconds, time.time()))
    return voice, id


def read_excerpt(recording, start, end, previous_end):
    """Read detected speech with a little room before and after it."""
    rate = recording.samplerate
    first = min(recording.frames, int(max(0, previous_end, start - 0.15) * rate))
    last = min(recording.frames, int((end + 0.25) * rate))
    recording.seek(first)
    return recording.read(max(0, last - first), dtype="float32")


def _restore_recording_excerpts(db):
    """Cut previously excluded excerpts using the timestamps already in the library."""
    rows = db.execute(
        """WITH excerpts AS (
               SELECT s.*, LAG(s.end, 1, 0) OVER (PARTITION BY s.recording ORDER BY s.idx) AS previous_end
               FROM sentences s JOIN recordings r ON r.id = s.recording
               WHERE r.status = 'ready'
           )
           SELECT id, recording, text, start, end, previous_end FROM excerpts
           WHERE NOT usable AND end > start"""
    ).fetchall()
    for row in rows:
        if not any(char.isalnum() for char in row["text"]) or not audio(row["recording"]).is_file():
            continue
        with sf.SoundFile(audio(row["recording"])) as recording:
            excerpt = read_excerpt(recording, row["start"], row["end"], row["previous_end"])
            if len(excerpt):
                sf.write(audio(row["id"]), excerpt, recording.samplerate)
                db.execute("UPDATE sentences SET usable = 1 WHERE id = ?", (row["id"],))


def recording_job(id):
    with tx() as db:
        r = db.execute("SELECT c.voice, c.mood, v.lang FROM recordings c JOIN voices v ON v.id = c.voice "
                       "WHERE c.id = ?", (id,)).fetchone()
        return dict(r, base_clip=base_clip(db, r["voice"])[0]) if r else None


def finish_recording(id, sentences):
    """Store a recording's sentences (dicts with id, text, start, end, usable, similarity) and mark it ready."""
    with tx() as db:
        if not db.execute("SELECT 1 FROM recordings WHERE id = ?", (id,)).fetchone():
            stale = [s["id"] for s in sentences if s["usable"]]  # deleted while the GPU worked on it
        else:
            stale = [r[0] for r in db.execute("SELECT id FROM sentences WHERE recording = ? AND usable", (id,))]
            db.execute("DELETE FROM sentences WHERE recording = ?", (id,))
            db.executemany("INSERT INTO sentences (id, recording, idx, text, start, end, usable, similarity) "
                           "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                           [(s["id"], id, i, s["text"], s["start"], s["end"], int(s["usable"]), s["similarity"])
                            for i, s in enumerate(sentences)])
            db.execute("UPDATE recordings SET status = 'ready' WHERE id = ?", (id,))
    _unlink(stale)


def delete_recording(id):
    """Remove a recording. Returns (voice id, whether the voice went too: see `_drop_if_empty`)."""
    with tx() as db:
        r = db.execute("SELECT voice FROM recordings WHERE id = ?", (id,)).fetchone()
        if not r:
            raise NotFound("No such recording.")
        if db.execute("SELECT 1 FROM moods m JOIN sentences s ON s.id = m.clip WHERE s.recording = ? "
                      "UNION ALL SELECT 1 FROM moods m JOIN combined_references refs ON refs.id = m.clip "
                      "JOIN json_each(refs.sources) source JOIN sentences s ON s.id = source.value WHERE s.recording = ?",
                      (id, id)).fetchone():
            raise Invalid("A mood uses a sentence from this recording. Choose another clip first.")
        files = [id] + [s[0] for s in db.execute("SELECT id FROM sentences WHERE recording = ? AND usable", (id,))]
        db.execute("DELETE FROM recordings WHERE id = ?", (id,))
        empty = _drop_if_empty(db, r["voice"])
    _unlink(files)
    return r["voice"], empty


def _drop_if_empty(db, voice):
    """Remove an unpublished voice with no rounds or recordings left: there are no empty drafts."""
    empty = not base_clip(db, voice)[0] and not db.execute(
        "SELECT 1 FROM rounds WHERE voice = ? UNION ALL SELECT 1 FROM recordings WHERE voice = ?",
        (voice, voice)).fetchone()
    if empty:
        db.execute("DELETE FROM voices WHERE id = ?", (voice,))
    return empty


def _next_n(db, table, where, args):
    """The next number in a sequence (V1, V2…): one past the highest, so deletes never make two share one."""
    return db.execute(f"SELECT COALESCE(MAX(n), 0) + 1 FROM {table} WHERE {where}", args).fetchone()[0]


def _voice_kind(db, id):
    r = db.execute("SELECT kind FROM voices WHERE id = ?", (id,)).fetchone()
    if not r:
        raise NotFound("No such voice.")
    return r["kind"]


def _audio_ids(db, round_where, recording_where, args):
    """Every audio file under some rounds and recordings, to remove once their rows are gone."""
    return ([r[0] for r in db.execute(f"SELECT t.id FROM takes t JOIN rounds r ON r.id = t.round WHERE {round_where}",
                                      args)]
            + [r[0] for r in db.execute(f"SELECT c.id FROM recordings c WHERE {recording_where}", args)]
            + [r[0] for r in db.execute("SELECT s.id FROM sentences s JOIN recordings c ON c.id = s.recording "
                                        f"WHERE {recording_where}", args)])


def _unlink(ids):
    for id in ids:
        audio(id).unlink(missing_ok=True)
