"""One owner session across the local browser, Mac and Pixel tools."""

from contextlib import contextmanager
import os
from pathlib import Path


@contextmanager
def owner_session():
    directory = Path(__file__).resolve().parents[1] / "data"
    directory.mkdir(mode=0o700, exist_ok=True)
    with (directory / "browser.lock").open("a") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise SystemExit("Cannot lock setup. Check for another Ritzel session before reconnecting.") from None
        yield
