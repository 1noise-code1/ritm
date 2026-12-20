import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # ritm/ — чтобы работал `import bot`


def _patch_socketpair() -> None:
    """Обход перехватчика loopback (см. server/tests/conftest.py)."""
    import socket

    try:
        a, b = socket.socketpair()
        a.close(); b.close()
        return
    except ConnectionError:
        pass

    def pair(family=socket.AF_INET, type=socket.SOCK_STREAM, proto=0):
        ls = socket.socket(family, type, proto)
        try:
            ls.bind(("127.0.0.1", 0))
            ls.listen()
            c = socket.socket(family, type, proto)
            c.connect(ls.getsockname())
            s, _ = ls.accept()
        finally:
            ls.close()
        return s, c

    socket.socketpair = pair


_patch_socketpair()
