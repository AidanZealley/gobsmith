"""The effects library stores generation rounds and their immutable takes."""
import random
import time

from .. import store

SCHEMA = """
CREATE TABLE IF NOT EXISTS effects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  clip TEXT REFERENCES effect_takes(id) ON DELETE SET NULL,
  created REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS effect_rounds (
  id TEXT PRIMARY KEY,
  effect TEXT NOT NULL REFERENCES effects(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  seconds REAL NOT NULL,
  UNIQUE (effect, n)
);
CREATE TABLE IF NOT EXISTS effect_takes (
  id TEXT PRIMARY KEY,
  round TEXT NOT NULL REFERENCES effect_rounds(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
  UNIQUE (round, n)
);
"""


def _require(row, kind):
    if row is None:
        raise store.NotFound(f"No such {kind}.")
    return row


def summaries():
    with store.tx() as db:
        return [dict(row) for row in db.execute("SELECT * FROM effects ORDER BY created DESC")]


def detail(id):
    with store.tx() as db:
        effect = dict(_require(db.execute("SELECT * FROM effects WHERE id = ?", (id,)).fetchone(), "effect"))
        takes = {}
        for take in db.execute(
            "SELECT t.* FROM effect_takes t JOIN effect_rounds r ON r.id = t.round WHERE r.effect = ? ORDER BY t.n",
            (id,),
        ):
            takes.setdefault(take["round"], []).append(dict(take))
        effect["rounds"] = [
            dict(row, takes=takes.get(row["id"], []))
            for row in db.execute("SELECT * FROM effect_rounds WHERE effect = ? ORDER BY n", (id,))
        ]
        return effect


def add_round(effect, name, prompt, seconds):
    prompt = prompt.strip()
    if not prompt:
        raise store.Invalid("Describe the effect first.")
    with store.tx() as db:
        if effect is None:
            effect = store.new_id()
            db.execute("INSERT INTO effects (id, name, created) VALUES (?, ?, ?)",
                       (effect, name.strip() or "Untitled effect", time.time()))
        else:
            _require(db.execute("SELECT id FROM effects WHERE id = ?", (effect,)).fetchone(), "effect")
        round_id = store.new_id()
        db.execute(
            "INSERT INTO effect_rounds (id, effect, n, prompt, seconds) "
            "SELECT ?, ?, COALESCE(MAX(n), 0) + 1, ?, ? FROM effect_rounds WHERE effect = ?",
            (round_id, effect, prompt, seconds, effect),
        )
        return effect, _add_takes(db, round_id)


def more_takes(round_id):
    with store.tx() as db:
        row = _require(db.execute("SELECT effect FROM effect_rounds WHERE id = ?", (round_id,)).fetchone(), "round")
        return row["effect"], _add_takes(db, round_id)


def _add_takes(db, round_id):
    n = db.execute("SELECT COALESCE(MAX(n), 0) FROM effect_takes WHERE round = ?", (round_id,)).fetchone()[0]
    ids = [store.new_id() for _ in range(3)]
    db.executemany(
        "INSERT INTO effect_takes (id, round, n, seed, status) VALUES (?, ?, ?, ?, 'pending')",
        [(id, round_id, n + i, random.randrange(2**31)) for i, id in enumerate(ids, start=1)],
    )
    return ids


def retry(id):
    with store.tx() as db:
        row = _require(db.execute(
            "SELECT r.effect, t.status FROM effect_takes t JOIN effect_rounds r ON r.id = t.round WHERE t.id = ?",
            (id,),
        ).fetchone(), "take")
        if row["status"] != "failed":
            raise store.Invalid("Only failed takes can be retried.")
        db.execute("UPDATE effect_takes SET status = 'pending' WHERE id = ?", (id,))
        return row["effect"]


def recipe(id):
    with store.tx() as db:
        return db.execute(
            "SELECT t.seed, r.prompt, r.seconds FROM effect_takes t JOIN effect_rounds r ON r.id = t.round "
            "WHERE t.id = ? AND t.status = 'pending'", (id,),
        ).fetchone()


def finish(id, generated):
    with store.tx() as db:
        if db.execute("UPDATE effect_takes SET status = 'ready' WHERE id = ? AND status = 'pending'", (id,)).rowcount:
            generated.replace(store.audio(id))


def fail(id):
    with store.tx() as db:
        db.execute("UPDATE effect_takes SET status = 'failed' WHERE id = ? AND status = 'pending'", (id,))


def update(id, changes):
    with store.tx() as db:
        _require(db.execute("SELECT id FROM effects WHERE id = ?", (id,)).fetchone(), "effect")
        if "name" in changes:
            name = (changes["name"] or "").strip()
            if not name:
                raise store.Invalid("Give the effect a name.")
            db.execute("UPDATE effects SET name = ? WHERE id = ?", (name, id))
        if "clip" in changes:
            clip = changes["clip"]
            if clip is not None and not db.execute(
                "SELECT 1 FROM effect_takes t JOIN effect_rounds r ON r.id = t.round "
                "WHERE t.id = ? AND r.effect = ? AND t.status = 'ready'", (clip, id),
            ).fetchone():
                raise store.Invalid("Choose a ready take from this effect.")
            db.execute("UPDATE effects SET clip = ? WHERE id = ?", (clip, id))


def delete_take(id):
    with store.tx() as db:
        take = _require(db.execute(
            "SELECT r.effect, t.round, e.clip FROM effect_takes t JOIN effect_rounds r ON r.id = t.round "
            "JOIN effects e ON e.id = r.effect WHERE t.id = ?", (id,),
        ).fetchone(), "take")
        if take["clip"] == id:
            raise store.Invalid("Choose another clip first.")
        db.execute("DELETE FROM effect_takes WHERE id = ?", (id,))
        db.execute("DELETE FROM effect_rounds WHERE id = ? AND NOT EXISTS (SELECT 1 FROM effect_takes WHERE round = ?)",
                   (take["round"], take["round"]))
    store.audio(id).unlink(missing_ok=True)
    return take["effect"]


def delete(id):
    with store.tx() as db:
        clips = [row["id"] for row in db.execute(
            "SELECT t.id FROM effect_takes t JOIN effect_rounds r ON r.id = t.round WHERE r.effect = ?", (id,),
        )]
        if not db.execute("DELETE FROM effects WHERE id = ?", (id,)).rowcount:
            raise store.NotFound("No such effect.")
    for clip in clips:
        store.audio(clip).unlink(missing_ok=True)
