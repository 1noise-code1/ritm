"""HTTP-клиент к server/ (Bearer ADMIN_TOKEN, X-Source: bot)."""
import httpx


class ServerAPI:
    def __init__(self, base_url: str, admin_token: str, transport: httpx.AsyncBaseTransport | None = None):
        self.base_url = base_url
        self.token = admin_token
        self.http = httpx.AsyncClient(
            base_url=base_url, timeout=10, transport=transport,
            headers={"Authorization": f"Bearer {admin_token}", "X-Source": "bot"})

    async def get(self, path: str, **params):
        r = await self.http.get(path, params=params or None)
        r.raise_for_status()
        return r.json()

    async def patch(self, path: str, data: dict):
        r = await self.http.patch(path, json=data)
        r.raise_for_status()
        return r.json()

    async def post(self, path: str, data: dict):
        r = await self.http.post(path, json=data)
        r.raise_for_status()
        return r.json()

    async def close(self) -> None:
        await self.http.aclose()

    def ws_url(self) -> str:
        return self.base_url.replace("http", "ws", 1) + f"/ws?token={self.token}"
