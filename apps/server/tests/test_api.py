"""The creator API and /v1 over a throwaway data folder, with the GPU work stubbed out.

Run:  uv run python -m unittest discover tests   (from apps/server)
"""
import io, os, tempfile, unittest
from pathlib import Path

os.environ["GOBSMITH_DATA"] = tempfile.mkdtemp()

import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

from gobsmith_server import app as server, engine, store

SR = engine.SR


def fake_takes(ids):
    """Each take finishes at once as a second of silence."""
    for id in ids:
        sf.write(store.audio(id), np.zeros(SR, np.float32), SR)
        store.finish_take(id, 1.0, None if store.take_job(id)["base_clip"] is None else 0.6)


def fake_recording(id):
    """Every recording says the same two sentences: one too short to use, one 8 s long."""
    store.finish_recording(id, [
        dict(id=store.new_id(), text="Right, is this on?", start=0.2, end=1.4, usable=False, similarity=None),
        dict(id=(s := store.new_id()), text="It is ten degrees in Leicester.", start=1.8, end=9.8, usable=True,
             similarity=0.7)])
    sf.write(store.audio(s), np.zeros(SR, np.float32), SR)


engine.queue_takes = fake_takes
engine.queue_recording = fake_recording
store.init()
api = TestClient(server.app)


def design(**body):
    r = api.post("/api/rounds", json={"prompt": "A calm voice.", "line": "Hello there.", **body})
    assert r.status_code == 200, r.text
    return r.json()


class Designed(unittest.TestCase):
    def test_sample_script_is_saved_per_voice(self):
        voice, other = design(), design()
        path = f"/api/voices/{voice['id']}"
        self.assertIsNone(voice["sample_text"])
        response = api.patch(path, json={"sample_text": "  The kettle is on.  "})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(api.get(path).json()["sample_text"], "The kettle is on.")
        scripts = {v["id"]: v["sample_text"] for v in api.get("/api/voices").json()}
        self.assertEqual(scripts[voice["id"]], "The kettle is on.")
        self.assertIsNone(scripts[other["id"]])
        self.assertIsNone(api.patch(path, json={"sample_text": " "}).json()["sample_text"])

    def test_first_round_creates_the_voice_unpublished(self):
        v = design(name="Bramble")
        self.assertRegex(v["id"], r"^[a-z0-9]{8}$")
        self.assertEqual((v["name"], v["kind"], v["lang"]), ("Bramble", "designed", "en"))
        self.assertEqual([m["id"] for m in v["moods"]], ["base"])
        self.assertEqual([t["status"] for t in v["rounds"][0]["takes"]], ["ready"] * 3)
        self.assertNotIn(v["id"], [x["id"] for x in api.get("/v1/audio/voices").json()])

    def test_publish_mood_and_recast(self):
        v = design(name="Kettle")
        id, takes = v["id"], v["rounds"][0]["takes"]
        api.patch(f"/api/voices/{id}/moods/base", json={"clip": takes[0]["id"]})
        self.assertIn({"id": id, "name": "Kettle", "languages": ["en"]}, api.get("/v1/audio/voices").json())

        mood = api.post(f"/api/voices/{id}/moods", json={"name": "Whisper"}).json()["moods"][-1]["id"]
        self.assertEqual(mood, "whisper")
        v = design(voice=id, mood=mood, prompt="A calm voice, whispering.")
        round = v["rounds"][-1]
        self.assertEqual(round["takes"][0]["seed"], takes[0]["seed"])  # a mood's first take starts from the base seed
        self.assertEqual(round["takes"][0]["similarity"], 0.6)
        v = api.patch(f"/api/voices/{id}/moods/{mood}", json={"clip": round["takes"][1]["id"]}).json()
        whisper = v["moods"][1]
        self.assertEqual((whisper["rootClip"], whisper["prompt"]), (takes[0]["id"], "A calm voice, whispering."))
        self.assertIn(f"{id}.whisper", [x["id"] for x in api.get("/v1/audio/voices").json()])

        v = api.patch(f"/api/voices/{id}/moods/base", json={"clip": takes[1]["id"]}).json()
        self.assertNotEqual(v["moods"][1]["rootClip"], v["moods"][0]["clip"])  # needs recast

    def test_pinned_seed_makes_one_take_and_more_makes_three(self):
        v = design(seed=42)
        self.assertEqual([t["seed"] for t in v["rounds"][0]["takes"]], [42])
        v = api.post(f"/api/rounds/{v['rounds'][0]['id']}/takes").json()
        self.assertEqual([t["n"] for t in v["rounds"][0]["takes"]], [1, 2, 3, 4])

    def test_temperature_is_kept_and_checked(self):
        self.assertEqual(design(temperature=1.2)["rounds"][0]["temperature"], 1.2)
        r = api.post("/api/rounds", json={"prompt": "A calm voice.", "line": "Hi.", "temperature": 0})
        self.assertEqual(r.status_code, 422)

    def test_clip_must_belong_to_the_mood(self):
        a, b = design(), design()
        r = api.patch(f"/api/voices/{a['id']}/moods/base", json={"clip": b["rounds"][0]["takes"][0]["id"]})
        self.assertEqual(r.status_code, 400)

    def test_failed_takes_retry(self):
        v = design()
        take = v["rounds"][0]["takes"][0]["id"]
        store.fail("takes", take)
        v = api.post(f"/api/takes/{take}/retry").json()
        self.assertEqual(v["rounds"][0]["takes"][0]["status"], "ready")

    def test_pending_work_fails_at_start_up(self):
        v = design()
        take = v["rounds"][0]["takes"][0]["id"]
        with store.tx() as db:
            db.execute("UPDATE takes SET status = 'pending' WHERE id = ?", (take,))
        store.init()
        self.assertEqual(store.voice(v["id"])["rounds"][0]["takes"][0]["status"], "failed")

    def test_delete_removes_audio(self):
        v = design()
        files = [store.audio(t["id"]) for t in v["rounds"][0]["takes"]]
        self.assertTrue(all(f.exists() for f in files))
        api.delete(f"/api/voices/{v['id']}")
        self.assertFalse(any(f.exists() for f in files))
        self.assertEqual(api.get(f"/api/voices/{v['id']}").status_code, 404)

    def test_deleting_takes(self):
        v = design()
        id, (a, b, c) = v["id"], [t["id"] for t in v["rounds"][0]["takes"]]
        api.patch(f"/api/voices/{id}/moods/base", json={"clip": a})
        self.assertEqual(api.delete(f"/api/takes/{a}").status_code, 400)  # in use
        v = api.delete(f"/api/takes/{b}").json()
        self.assertEqual([t["id"] for t in v["rounds"][0]["takes"]], [a, c])
        self.assertFalse(store.audio(b).exists())
        v = api.post(f"/api/rounds/{v['rounds'][0]['id']}/takes").json()
        self.assertEqual([t["n"] for t in v["rounds"][0]["takes"]], [1, 3, 4, 5, 6])  # no two takes share a number

        v = design(voice=id)
        second = v["rounds"][1]
        for t in second["takes"]:
            v = api.delete(f"/api/takes/{t['id']}").json()
        self.assertEqual(len(v["rounds"]), 1)  # an empty round goes
        self.assertEqual(design(voice=id)["rounds"][1]["n"], 2)

    def test_removing_a_drafts_last_take_removes_the_voice(self):
        v = design(seed=1)
        self.assertEqual(api.delete(f"/api/takes/{v['rounds'][0]['takes'][0]['id']}").json(), {"deleted": v["id"]})
        self.assertEqual(api.get(f"/api/voices/{v['id']}").status_code, 404)


class Recorded(unittest.TestCase):
    def upload(self, **form):
        r = api.post("/api/recordings", data=form, files={"file": ("clip.wav", self.wav(), "audio/wav")})
        assert r.status_code == 200, r.text
        return r.json()

    def wav(self):
        buf = io.BytesIO()
        sf.write(buf, np.zeros(16000 * 10, np.float32), 16000, format="WAV")  # 10 s at another rate
        return buf.getvalue()

    def test_first_recording_creates_the_voice(self):
        v = self.upload(name="Northern")
        self.assertEqual((v["name"], v["kind"]), ("Northern", "recorded"))
        rec = v["recordings"][0]
        self.assertEqual((rec["status"], rec["name"], rec["n"], rec["seconds"]), ("ready", "clip.wav", 1, 10.0))
        usable = [s for s in rec["sentences"] if s["usable"]]
        self.assertEqual(len(usable), 1)

        v = api.patch(f"/api/voices/{v['id']}/moods/base", json={"clip": usable[0]["id"]}).json()
        self.assertEqual(v["moods"][0]["text"], "It is ten degrees in Leicester.")
        self.assertEqual(api.delete(f"/api/recordings/{rec['id']}").status_code, 400)  # in use

    def test_recorded_reference_selection_allows_one_clip_past_limit(self):
        v = self.upload(name="Combined")
        for _ in range(2):
            v = self.upload(voice=v["id"])
        recordings = v["recordings"]
        first, second, third = [next(s["id"] for s in r["sentences"] if s["usable"]) for r in recordings]
        for clip in (first, second, third):
            sf.write(store.audio(clip), np.zeros(8 * SR, np.int16), SR)
        mood_url = f"/api/voices/{v['id']}/moods/base"
        api.patch(mood_url, json={"clip": first})  # an existing single-clip mood

        def select(clip, selected=True):
            return api.put(f"{mood_url}/reference/{clip}", json={"selected": selected})

        response = select(second)
        self.assertEqual(response.status_code, 200, response.text)
        mood = response.json()["moods"][0]
        self.assertCountEqual(mood["referenceClips"], [first, second])
        self.assertTrue(mood["referenceFull"])
        self.assertEqual(sf.info(store.audio(mood["clip"])).frames, round(16.15 * SR))
        self.assertEqual(store.resolve(v["id"], "base"), (mood["clip"], mood["text"], "en"))
        self.assertEqual(select(second).json()["moods"][0]["clip"], mood["clip"])
        self.assertEqual(select(third).status_code, 400)
        self.assertEqual(api.delete(f"/api/recordings/{recordings[1]['id']}").status_code, 400)

        self.assertEqual(select(second, False).json()["moods"][0]["clip"], first)
        self.assertEqual(select(first, False).json()["moods"][0]["referenceClips"], [])
        self.assertEqual(select(second).status_code, 200)
        self.assertEqual(select(first).json()["moods"][0]["clip"], mood["clip"])
        self.assertEqual(select(first, False).status_code, 200)
        self.assertEqual(select(second, False).status_code, 200)
        self.assertIsNone(store.resolve(v["id"], "base"))
        self.assertEqual(api.delete(f"/api/voices/{v['id']}").status_code, 200)
        self.assertFalse(store.audio(mood["clip"]).exists())

    def test_previously_excluded_excerpt_becomes_selectable_without_upload(self):
        voice = self.upload()
        recording = voice["recordings"][0]
        short = recording["sentences"][0]
        self.assertFalse(short["usable"])
        store.init()
        restored = store.voice(voice["id"])["recordings"][0]["sentences"][0]
        self.assertEqual(restored["id"], short["id"])
        self.assertTrue(restored["usable"])
        self.assertLess(sf.info(store.audio(short["id"])).duration, 2)
        url = f"/api/voices/{voice['id']}/moods/base/reference/{short['id']}"
        self.assertEqual(api.put(url, json={"selected": True}).status_code, 200)

    def test_removing_a_drafts_last_recording_removes_the_voice(self):
        v = self.upload(name="Gone")
        first = v["recordings"][0]["id"]
        v = self.upload(voice=v["id"])
        second = v["recordings"][1]["id"]
        self.assertEqual(len(api.delete(f"/api/recordings/{first}").json()["recordings"]), 1)
        self.assertEqual(api.delete(f"/api/recordings/{second}").json(), {"deleted": v["id"]})
        self.assertEqual(api.get(f"/api/voices/{v['id']}").status_code, 404)

    def test_a_published_voice_keeps_going_without_spare_recordings(self):
        v = self.upload()
        usable = [s for s in v["recordings"][0]["sentences"] if s["usable"]][0]
        api.patch(f"/api/voices/{v['id']}/moods/base", json={"clip": usable["id"]})
        api.post(f"/api/voices/{v['id']}/moods", json={"name": "Shouting"})
        v = self.upload(voice=v["id"], mood="shouting")
        r = api.delete(f"/api/recordings/{v['recordings'][1]['id']}").json()
        self.assertEqual(r["id"], v["id"])

    def test_work_finishing_after_a_delete_leaves_no_audio(self):
        v = design()
        take = v["rounds"][0]["takes"][0]["id"]
        api.delete(f"/api/voices/{v['id']}")
        sf.write(store.audio(take), np.zeros(SR, np.float32), SR)  # the GPU was still making it
        store.finish_take(take, 1.0, None)
        self.assertFalse(store.audio(take).exists())

    def test_designed_and_recorded_stay_apart(self):
        v = design()
        r = api.post("/api/recordings", data={"voice": v["id"]}, files={"file": ("a.wav", self.wav(), "audio/wav")})
        self.assertEqual(r.status_code, 400)


class Speech(unittest.TestCase):
    def test_unknown_and_unpublished_voices_are_404(self):
        v = design()
        for voice in ["nope", v["id"], f"{v['id']}.base.x"]:
            r = api.post("/v1/audio/speech", json={"input": "Hi.", "voice": voice})
            self.assertEqual(r.status_code, 404, voice)

    def test_bad_format(self):
        r = api.post("/api/speech", json={"input": "Hi.", "voice": "x", "response_format": "ogg"})
        self.assertEqual(r.status_code, 400)


class Sentences(unittest.TestCase):
    def segment(self, *spec):
        return {"words": [dict(word=w, start=s, end=e, probability=p) for w, s, e, p in spec]}

    def test_detected_words_make_short_and_long_excerpts(self):
        out = engine.group_sentences([
            self.segment((" One.", 0, 0.8, 0.9), (" Two.", 1, 2, 0.9)),
            self.segment((" Three", 2.2, 4.2, 0.9)),  # no punctuation: the segment's end ends it
            self.segment((" A long excerpt", 9, 25, 0.9), (" timeIAM", 25, 25.1, 0.01))])
        self.assertEqual([s["text"] for s in out], ["One.", "Two.", "Three.", "A long excerpt."])
        self.assertEqual([(s["start"], s["end"]) for s in out], [(0, 0.8), (1, 2), (2.2, 4.2), (9, 25)])


class WebApp(unittest.TestCase):
    def test_serves_files_and_pages(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist = Path(tmp) / "dist"
            web, server.WEB = server.WEB, dist
            try:
                (dist / "assets").mkdir(parents=True)
                (dist / "assets/app.js").write_text("app()")
                self.assertEqual(api.get("/voices/abc").status_code, 404)  # not built
                (dist / "index.html").write_text("<div id=root>")
                self.assertEqual(api.get("/assets/app.js").text, "app()")
                for page in ("/", "/voices/abc/edit?mood=whisper", "/new/recorded"):
                    self.assertEqual(api.get(page).text, "<div id=root>")
                self.assertEqual(api.get("/api/nothing").json(), {"error": {"message": "Not found."}})
                (Path(tmp) / "secret.txt").write_text("no")
                self.assertEqual(server.web_app("../secret.txt").path, dist / "index.html")
            finally:
                server.WEB = web


if __name__ == "__main__":
    unittest.main()
