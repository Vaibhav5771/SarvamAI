"""The one line to Sarvam. Every module shares it, so the slow part of a first
request (certificates, the TLS handshake) is paid once, not once per service."""

import threading

import httpx
from openai import OpenAI
from sarvamai import SarvamAI

import config

BASE = "https://api.sarvam.ai"
KEEP_S = 55  # through an answer being spoken, to the next question
TIMEOUT_S = 60  # the SDK's own default, which it doesn't apply to a client it is given

_lock = threading.Lock()
_http: httpx.Client | None = None
_client: SarvamAI | None = None
_openai: OpenAI | None = None


def _open() -> None:
    global _http, _client, _openai
    with _lock:
        if _openai is None:
            _http = httpx.Client(timeout=TIMEOUT_S, follow_redirects=True, limits=httpx.Limits(keepalive_expiry=KEEP_S))
            _client = SarvamAI(api_subscription_key=config.SARVAM_API_KEY, httpx_client=_http)
            _openai = OpenAI(api_key=config.SARVAM_API_KEY, base_url=f"{BASE}/v2", http_client=_http)


def get_client() -> SarvamAI:
    _open()
    return _client


def get_openai() -> OpenAI:
    """Embeddings only: the native SDK has no client for them."""
    _open()
    return _openai


def warm() -> None:
    """Called as a reader picks up the phone, so their first question doesn't
    wait for the line. Listing the models is free."""
    _open()
    try:
        _http.get(f"{BASE}/v2/models", headers={"api-subscription-key": config.SARVAM_API_KEY}, timeout=5)
    except httpx.HTTPError:
        pass  # the question itself will say what is wrong
