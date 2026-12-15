# Gobsmith

Self-hosted voice design: describe or record a voice, keep it as reference clips, have it read anything. Qwen3-TTS through [mlx-audio](https://github.com/Blaizzy/mlx-audio), so it needs an Apple Silicon Mac or a Linux x86 machine with an NVIDIA GPU.

```
apps/web      React app (Vite, React 19, Tailwind 4, shadcn, TanStack Router + Query). Designs and records voices.
apps/server   Python voice server (FastAPI + mlx-audio), managed by uv. Owns all voice data.
```

## Run

Needs Node and [uv](https://docs.astral.sh/uv/) (`brew install uv`). uv fetches Python 3.12 if needed.

```sh
npm run setup   # npm install + uv sync
npm run dev     # web on :5190, server on :8790, one terminal
npm start       # or: build the app, and the server serves it and the APIs on :8790
```

- Web: http://localhost:5190. Vite proxies `/api`, `/files` and `/v1` to the server, so the app is single-origin.
- Server: http://localhost:8790. It serves the APIs, and the app once it's built (`npm run build`), so the two run as one process without Vite.
- Run one side alone with `npm run dev:web` or `npm run dev:server`.
- Pages are the files in `apps/web/src/routes`. The router's Vite plugin writes `src/routeTree.gen.ts` from them on `dev` and `build`; it's committed so `npm run typecheck` works on a fresh checkout.
- Recording from the mic needs a secure context (HTTPS or localhost). Over plain HTTP on the LAN, the app offers upload only. On a tailnet, `tailscale serve --bg --https=8443 http://127.0.0.1:5190` gives it HTTPS.
- Server tests: `uv run --project apps/server python -m unittest discover apps/server/tests`. They stub out the models.

The first run downloads about 7 GB of model weights into the Hugging Face cache (`~/.cache/huggingface`). Start-up then loads and warms both TTS models, which takes 10–20 s.

## Run on Linux with an NVIDIA GPU

The same server runs on MLX's CUDA backend. On Linux x86, `npm run setup` installs MLX's CUDA build and the CUDA
libraries as Python packages, so the machine needs only the NVIDIA driver (550 or later), glibc 2.35 or later (Ubuntu
22.04+, Debian 13+) and a Turing (RTX 20xx) or newer GPU. Check the GPU is visible before starting:

```sh
nvidia-smi
uv run --project apps/server python -c "import mlx.core as mx; print(mx.cuda.is_available())"  # True
```

The start-up line says where the models run (`models on CUDA`). Data lives in `~/.local/share/gobsmith`
(`$XDG_DATA_HOME/gobsmith`) unless `GOBSMITH_DATA` is set.

- The two TTS models are about 3 GB each in memory, and Whisper adds 1.6 GB on the first recording. An 8 GB card holds
  the TTS models, but cutting a recording may push it over.
- `GOBSMITH_SPEECH_DEBUG=1` logs each sentence's `first_chunk_ms`, `audio_s` and `total_ms`. Use them to compare the GPU
  with a Mac. `total_ms` above `audio_s` × 1000 means speech plays faster than the GPU can generate it, so it stutters.
- Sound effects need Stability AI's MLX runner, which is set up for Macs only.

## Enable sound-effect generation

Set up [Stability AI's MLX runner](https://github.com/Stability-AI/stable-audio-3/tree/main/optimized/mlx)
with `./install.sh` in its `optimized/mlx` directory. Set `GOBSMITH_STABLE_AUDIO_MLX` to the absolute path
of that directory when starting Gobsmith. The runner downloads the Small SFX weights on first use.

`POST /api/effects/rounds` accepts a `prompt`, `seconds` (1–120), and an optional `name` for a new effect
or `effect` ID for another round. It queues three takes. Poll `GET /api/effects/{id}` for their status.
Ready takes are served at `/files/{takeId}.wav`. Use `PATCH /api/effects/{id}` with a take ID in `clip`
to select it.

## Use a voice from your app

The server speaks OpenAI's speech API, so any OpenAI client works with `base_url` set to `http://<host>:8790/v1`.

```sh
curl http://localhost:8790/v1/audio/voices
# [{"id": "k3f9x2qa", "name": "Bramble", "languages": ["en"]}, {"id": "k3f9x2qa.whisper", ...}]

curl http://localhost:8790/v1/audio/speech -H 'content-type: application/json' \
  -d '{"input": "Morning. The kettle is on.", "voice": "k3f9x2qa", "response_format": "mp3"}' -o morning.mp3
```

- Only published voices are listed: ones whose base voice has an active clip. Each mood with a clip is listed as `<voice>.<mood>`.
- A voice's `id` is 8 random characters (`[a-z0-9]`), and a mood's is its name as a slug when it was made (`whisper`, `whisper-2`). Neither changes on rename.
- Every voice has a language (English, `en`, unless set). Apps such as Home Assistant group voices by it.
- `response_format` is `mp3` (default), `wav` or `pcm` (24 kHz mono 16-bit). Audio streams as it's generated: the first sound arrives in about 0.6 s.
- Each sentence is generated separately, with a seed taken from its text, so the voice doesn't drift and the same sentence always sounds the same.
- Set `GOBSMITH_API_KEY` to require `Authorization: Bearer <key>` on `/v1`.
- Start the server with `GOBSMITH_SPEECH_DEBUG=1` to log each generated sentence. Look for `speech start` and `speech end` in the server output. The request ID groups sentences, and the logs include the voice, reference clip, seed, generated audio duration, first chunk timing, and generation status. This is off by default because it logs the actual spoken text.

## Data

The server is the only owner of voice data. It keeps it outside the repo, in `~/Library/Application Support/Gobsmith` (override with `GOBSMITH_DATA`):

```
gobsmith.db        SQLite: voices, moods, rounds, takes, recordings, sentences (schema in apps/server/.../store.py)
audio/<id>.wav     every take, recording and cut sentence, named by its id; a file never changes once written
```

- A **voice** is one person; its **moods** are clips of that person, and the mood `base` is the voice itself. A mood's clip is the take or sentence it uses; picking one publishes it straight away.
- Designed voices get takes from **rounds**: a prompt and a line sent for one mood, making three takes (one if the seed is pinned).
- Whisper cuts detected speech in **recordings** into excerpts. Select one or more excerpts for each mood. Gobsmith joins them with short pauses. The same selection reuses the same reference regardless of click order. You can add a clip while the current selection is under 15 s.
- Takes and recordings are `pending` while the GPU works on them, then `ready` or `failed`. A restart marks unfinished work failed; the app offers to retry it.
- A voice is created by its first round or recording, so there are no empty drafts. Removing an unpublished voice's last take or recording removes the voice too, and a round goes with its last take.

The creator API (`/api`, used by the app):

| | |
|---|---|
| `GET /api/voices`, `GET /api/voices/{id}` | the library, and one voice with its history |
| `PATCH`/`DELETE /api/voices/{id}` | `name`, `favourite`, `lang` |
| `POST /api/voices/{id}/moods`, `PATCH`/`DELETE …/moods/{mood}` | add a mood; rename it or set its `clip` |
| `PUT /api/voices/{id}/moods/{mood}/reference/{clip}` | select or deselect a recorded excerpt with `{selected}` |
| `POST /api/rounds` | a round of takes; without `voice`, it creates a designed voice |
| `POST /api/rounds/{id}/takes`, `POST /api/takes/{id}/retry` | three more takes; retry a failed one |
| `POST /api/recordings` (multipart) | a recording; without `voice`, it creates a recorded voice |
| `POST /api/recordings/{id}/retry`, `DELETE /api/recordings/{id}` | the delete returns `{"deleted": <voice>}` if it removed the voice |
| `POST /api/speech` | the same as `/v1/audio/speech`, without the key |
| `GET /api/config` | `{apiKeyRequired, langs}` |
| `/files/<id>.wav` | audio |

Changes return the voice as it now is. Every worktree and a future desktop build share the same library. `PORT` and `HOST` override the server's bind address.
