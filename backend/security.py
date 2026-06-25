"""
Utilitários de segurança compartilhados (upload, SSRF, rate limit, headers).
"""

from __future__ import annotations

import ipaddress
import os
import re
import time
from collections import defaultdict
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from fastapi import HTTPException, Request

from config import (
    FS_ALLOWED_EXTENSIONS,
    FS_MAX_IMPORT_BYTES,
    OLLAMA_URL,
    OLLAMA_MODEL,
    HF_TOKEN,
    ALLOW_CLIENT_AI_SETTINGS,
    RATE_LIMIT_AUTH_PER_MIN,
    RATE_LIMIT_UPLOAD_PER_MIN,
)

_FILENAME_SAFE_RE = re.compile(r"^[\w\s.\-()áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]+$", re.UNICODE)


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, list[float]] = defaultdict(list)

    def allow(self, key: str, max_hits: int, window_seconds: int) -> bool:
        now = time.time()
        window_start = now - window_seconds
        hits = [t for t in self._hits[key] if t > window_start]
        if len(hits) >= max_hits:
            self._hits[key] = hits
            return False
        hits.append(now)
        self._hits[key] = hits
        return True


_rate_limiter = SlidingWindowRateLimiter()


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def rate_limit_or_raise(request: Request, scope: str, max_hits: int, window_seconds: int = 60) -> None:
    key = f"{scope}:{client_ip(request)}"
    if not _rate_limiter.allow(key, max_hits, window_seconds):
        raise HTTPException(
            status_code=429,
            detail="Muitas requisições. Aguarde um momento e tente novamente.",
        )


def rate_limit_auth(request: Request) -> None:
    rate_limit_or_raise(request, "auth", RATE_LIMIT_AUTH_PER_MIN)


def rate_limit_upload(request: Request) -> None:
    rate_limit_or_raise(request, "upload", RATE_LIMIT_UPLOAD_PER_MIN)


def sanitize_upload_filename(raw: Optional[str]) -> str:
    if not raw or not str(raw).strip():
        raise ValueError("Nome de arquivo inválido.")

    original = str(raw).strip()
    if "/" in original or "\\" in original or ".." in original:
        raise ValueError("Nome de arquivo inválido.")

    name = os.path.basename(original.replace("\\", "/")).strip().strip(".")
    if not name or name in (".", "..") or ".." in name:
        raise ValueError("Nome de arquivo inválido.")
    if len(name) > 200:
        raise ValueError("Nome de arquivo muito longo (máx. 200 caracteres).")

    ext = Path(name).suffix.lower().lstrip(".")
    if not ext or ext not in FS_ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(FS_ALLOWED_EXTENSIONS))
        raise ValueError(f"Extensão não permitida. Use: {allowed}")

    if not _FILENAME_SAFE_RE.match(name):
        raise ValueError("Nome de arquivo contém caracteres não permitidos.")

    return name


async def read_upload_bounded(file, max_bytes: int = FS_MAX_IMPORT_BYTES) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            mb = max(1, max_bytes // (1024 * 1024))
            raise ValueError(f"Arquivo excede o limite de {mb} MB.")
        chunks.append(chunk)
    if total == 0:
        raise ValueError("Arquivo vazio.")
    return b"".join(chunks)


def _host_is_private_or_local(host: str) -> bool:
    if not host:
        return False
    host = host.lower().strip("[]")
    if host in ("localhost", "localhost.localdomain"):
        return True
    try:
        ip = ipaddress.ip_address(host)
        return ip.is_loopback or ip.is_private or ip.is_link_local
    except ValueError:
        return host.endswith(".local")


def validate_ollama_url(url: str) -> str:
    parsed = urlparse((url or "").strip())
    if parsed.scheme not in ("http", "https"):
        raise ValueError("URL do Ollama deve usar http ou https.")
    host = (parsed.hostname or "").lower()
    if not _host_is_private_or_local(host):
        raise ValueError("URL do Ollama permitida apenas em localhost ou rede privada.")
    port = parsed.port
    if port is not None and port not in (80, 443, 11434):
        raise ValueError("Porta do Ollama não permitida.")
    netloc = parsed.netloc or host
    return f"{parsed.scheme}://{netloc}".rstrip("/")


def resolve_ai_settings(settings: dict | None) -> dict:
    """Ignora URLs/tokens do cliente por padrão — usa variáveis de ambiente do servidor."""
    merged = dict(settings or {})
    merged.setdefault("simulationMode", True)

    if ALLOW_CLIENT_AI_SETTINGS:
        if merged.get("ollamaUrl"):
            merged["ollamaUrl"] = validate_ollama_url(merged["ollamaUrl"])
        else:
            merged["ollamaUrl"] = validate_ollama_url(OLLAMA_URL)
        token = (merged.get("hfToken") or "").strip()
        merged["hfToken"] = token[:256]
    else:
        merged["ollamaUrl"] = validate_ollama_url(OLLAMA_URL)
        merged["ollamaModel"] = merged.get("ollamaModel") or OLLAMA_MODEL
        merged["hfToken"] = HF_TOKEN if HF_TOKEN else ""

    return merged


SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
    "X-XSS-Protection": "1; mode=block",
}
