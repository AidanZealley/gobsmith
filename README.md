# Gobsmith

Self-hosted voice design: describe or record a voice, keep it as reference clips, have it read anything. Qwen3-TTS through [mlx-audio](https://github.com/Blaizzy/mlx-audio), so it needs an Apple Silicon Mac.

```
apps/web      React app (Vite, React 19, Tailwind 4, shadcn). Design mocks for now; see HANDOFF.md.
apps/server   Python voice engine (FastAPI + mlx-audio), managed by uv. Owns all voice data.
```

## Run

Needs Node and [uv](https://docs.astral.sh/uv/) (`brew install uv`). uv fetches Python 3.12 if needed.

```sh
npm run setup   # npm install + uv sync
npm run dev     # web on :5190, server on :8790, one terminal
```

- Web: http://localhost:5190. Vite proxies `/api` and `/files` to the server, so the app is single-origin.
- Server: http://localhost:8790. Its own page there is the original Voice Studio UI. It's the only working UI until the React app is wired to the API.
- Run one side alone with `npm run dev:web` or `npm run dev:server`.

The first run downloads about 7 GB of model weights into the Hugging Face cache (`~/.cache/huggingface`). Start-up then loads and warms both TTS models, which takes 10–20 s.

## Use a voice from your app

The server speaks OpenAI's speech API, so any OpenAI client works with `base_url` set to `http://<host>:8790/v1`.

```sh
curl http://localhost:8790/v1/audio/voices
# [{"id": "bramble", "name": "Bramble", "languages": ["en"]}, {"id": "bramble.whisper", ...}]

curl http://localhost:8790/v1/audio/speech -H 'content-type: application/json' \
  -d '{"input": "Morning. The kettle is on.", "voice": "bramble", "response_format": "mp3"}' -o morning.mp3
```

- A voice's `id` never changes. A mood is `<voice>.<mood>`.
- `response_format` is `mp3` (default), `wav` or `pcm` (24 kHz mono 16-bit). Audio streams as it's generated: the first sound arrives in about 0.6 s.
- Each sentence is generated separately, with a seed taken from its text, so the voice doesn't drift and the same sentence always sounds the same.
- Set `GOBSMITH_API_KEY` to require `Authorization: Bearer <key>` on `/v1`.

## Data

The server is the only owner of voice data. It keeps it outside the repo, in `~/Library/Application Support/Gobsmith` (override with `GOBSMITH_DATA`):

```
voices/<slug>/voice.json, styles/<style>.wav   a voice and one reference clip per style (mood)
takes/<id>.wav + takes.jsonl                   every generation and the exact settings that made it
```

Every worktree and a future desktop build share the same library. `PORT` and `HOST` override the server's bind address.
