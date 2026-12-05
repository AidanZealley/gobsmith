"""Run Stable Audio in its own MLX process, on Gobsmith's shared inference worker."""
import logging
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from .. import engine, store
from . import library

logger = logging.getLogger(__name__)


def runner():
    directory = os.environ.get("GOBSMITH_STABLE_AUDIO_MLX")
    if not directory:
        return None
    path = Path(directory).expanduser().resolve()
    if (path / ".venv/bin/python").is_file() and (path / "scripts/sa3_mlx.py").is_file():
        return path
    return None


def queue_takes(ids, path):
    engine.gpu.submit(_take, ids, path)


def _take(ids, path):
    id, *remaining = ids
    try:
        recipe = library.recipe(id)
        if recipe is not None:
            # Stage outside /files and publish only after checking the take still exists.
            with TemporaryDirectory(dir=store.DATA) as staging:
                output = Path(staging) / "take.wav"
                result = subprocess.run(
                    [
                        str(path / ".venv/bin/python"), "scripts/sa3_mlx.py",
                        "--dit", "sm-sfx", "--decoder", "same-s",
                        "--seconds", str(recipe["seconds"]), "--seed", str(recipe["seed"]),
                        f'--prompt={recipe["prompt"]}', "--out", str(output),
                    ],
                    cwd=path, capture_output=True, text=True, timeout=300,
                )
                if result.returncode:
                    raise RuntimeError(result.stderr.strip()[-2000:])
                library.finish(id, output)
    except Exception:
        logger.exception("Effect take %s failed", id)
        library.fail(id)
    finally:
        # A voice job already waiting on the worker can run before the next take.
        if remaining:
            queue_takes(remaining, path)
