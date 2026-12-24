"""LLM provider abstraction for the Content Editor's authoring assist.

Author-side only (never shipped to learner VMs). Three providers:

  • ollama    — local, free, offline (stdlib urllib; no key)
  • anthropic — Claude via the official `anthropic` SDK; key from env
  • openai    — GPT via the official `openai` SDK; key from env

Non-secret preferences (active provider, per-provider model, Ollama URL)
persist to api/settings.json (gitignored). **API keys are never
stored** — they're read from ANTHROPIC_API_KEY / OPENAI_API_KEY at call
time, so this app never persists a credential.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import edition
import paths

# In a checkout this resolves to api/settings.json, exactly where it has
# always been; installed, to %APPDATA% — because the install directory is
# read-only. See paths.py for why writability is probed rather than
# guessed from the path.
SETTINGS_PATH = paths.state_dir() / "settings.json"

DEFAULTS: dict[str, Any] = {
    "provider": "ollama",
    # Which Content Manager checkout the editor is pointed at. Not a
    # provider setting, but it belongs in the same file: it is the other
    # thing this machine knows that no other machine does, and one state
    # file is one thing to find, back up and delete. core.py owns its
    # meaning; this module only stores it.
    "pcmRepo": "",
    "ollama": {"url": "http://localhost:11434", "model": "llama3.2:3b"},
    # claude-opus-4-8 is the current default per Anthropic guidance; the
    # author can pick another in Settings.
    "anthropic": {"model": "claude-opus-4-8"},
    "openai": {"model": "gpt-4o"},
    # GitBook MCP grounding: when enabled, AI generation/rewrite is
    # grounded in the edition's docs via the site's ~gitbook/mcp endpoint
    # (edition.py; an edition with no docs search has no address here).
    "docs": {"enabled": False, "url": edition.current().docs_url},
}

_SETTING_KEYS = ("provider", "pcmRepo", "coursesDir", "ollama", "anthropic", "openai", "docs")

PROVIDERS = ("ollama", "anthropic", "openai")


class ProviderError(Exception):
    """Raised for any provider misconfiguration or call failure. app.py
    maps this to an HTTP 502 with the message."""


# ── Settings persistence ────────────────────────────────────────────


def load_settings() -> dict[str, Any]:
    data = dict(DEFAULTS)
    if SETTINGS_PATH.exists():
        try:
            stored = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            stored = {}
        for key in _SETTING_KEYS:
            if key in stored:
                if isinstance(DEFAULTS[key], dict) and isinstance(stored[key], dict):
                    data[key] = {**DEFAULTS[key], **stored[key]}
                else:
                    data[key] = stored[key]
    if data["provider"] not in PROVIDERS:
        data["provider"] = "ollama"
    return data


def save_settings(patch: dict[str, Any]) -> dict[str, Any]:
    current = load_settings()
    for key in _SETTING_KEYS:
        if key in patch and patch[key] is not None:
            if isinstance(current[key], dict) and isinstance(patch[key], dict):
                current[key] = {**current[key], **patch[key]}
            else:
                current[key] = patch[key]
    if current["provider"] not in PROVIDERS:
        raise ProviderError(f"Unknown provider '{current['provider']}'")
    SETTINGS_PATH.write_text(
        json.dumps(current, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return current


def key_status() -> dict[str, bool]:
    """Which provider API keys are present in the environment (bool only —
    the values are never returned to the client)."""
    return {
        "anthropic": bool(os.environ.get("ANTHROPIC_API_KEY")),
        "openai": bool(os.environ.get("OPENAI_API_KEY")),
    }


# ── Ollama (stdlib) ─────────────────────────────────────────────────


def _nvidia_smi_paths() -> list[str]:
    """Candidate locations for nvidia-smi beyond a plain PATH lookup.

    On Windows the driver installs nvidia-smi.exe into System32. A
    **32-bit** Python (which this venv may well be) hits WOW64
    filesystem redirection: every read of ``C:\\Windows\\System32`` is
    silently rewritten to ``SysWOW64``, where the exe does NOT exist —
    so ``shutil.which`` returns None on a machine with working GPUs.
    ``Sysnative`` is the alias that lets a 32-bit process reach the real
    System32, and is meaningless (harmlessly absent) to a 64-bit one.
    """
    root = os.environ.get("SystemRoot", r"C:\Windows")
    program_files = os.environ.get("ProgramFiles", r"C:\Program Files")
    return [
        os.path.join(root, "Sysnative", "nvidia-smi.exe"),
        os.path.join(root, "System32", "nvidia-smi.exe"),
        os.path.join(program_files, "NVIDIA Corporation", "NVSMI", "nvidia-smi.exe"),
    ]


def detect_gpu() -> bool:
    """Best-effort GPU detection from the OS environment — an NVIDIA
    driver on PATH or in a known install location, or a CUDA/GPU env
    var. Not exhaustive (won't spot every Apple-silicon / ROCm setup),
    just a useful hint for model suggestion."""
    if shutil.which("nvidia-smi") or shutil.which("nvidia-smi.exe"):
        return True
    if any(os.path.exists(p) for p in _nvidia_smi_paths()):
        return True
    for var in ("CUDA_VISIBLE_DEVICES", "CUDA_PATH", "HIP_VISIBLE_DEVICES", "GPU_DEVICE_ORDINAL"):
        v = os.environ.get(var)
        if v and v not in ("", "-1"):
            return True
    return False


def _model_size(name: str) -> float:
    """Parameter count in billions parsed from a model tag ('qwen2.5:7b'
    → 7.0, ':0.5b' → 0.5). Unknown → a neutral 4.0 so it isn't ranked at
    an extreme."""
    m = re.search(r"(\d+(?:\.\d+)?)\s*b\b", name.lower())
    return float(m.group(1)) if m else 4.0


def suggest_model(profile: str, url: str) -> dict[str, Any]:
    """Recommend an installed Ollama model for the hardware profile.
    profile: 'auto' (detect), 'cpu', or 'gpu'. GPU → a larger, sharper
    model (≤14B to stay safe on typical cards); CPU → a small model that
    fits comfortably in RAM (~3B target)."""
    gpu = detect_gpu() if profile == "auto" else (profile == "gpu")
    installed = ollama_models(url)
    if not installed:
        return {"profile": "gpu" if gpu else "cpu", "gpu": gpu, "model": None,
                "reason": "No Ollama models installed — pull one with `ollama pull`."}

    # Prefer instruction-tuned general chat models; de-prioritise coder /
    # embedding / vision variants for prose authoring.
    def usable(n: str) -> bool:
        low = n.lower()
        return not any(t in low for t in ("coder", "embed", "vision", "-vl", "code"))

    pool = [m for m in installed if usable(m)] or installed
    ranked = sorted(pool, key=lambda m: (_model_size(m), "instruct" in m.lower()))

    if gpu:
        # Largest model at or under 14B; else the largest available.
        candidates = [m for m in ranked if _model_size(m) <= 14] or ranked
        model = candidates[-1]
        reason = "GPU detected — picked a larger, higher-quality model."
    else:
        # Prefer the largest at or under 3B (good on CPU); else the smallest.
        candidates = [m for m in ranked if _model_size(m) <= 3]
        model = candidates[-1] if candidates else ranked[0]
        reason = "No GPU detected — picked a small model that fits in RAM."

    return {"profile": "gpu" if gpu else "cpu", "gpu": gpu, "model": model, "reason": reason}


def ollama_models(url: str) -> list[str]:
    try:
        with urllib.request.urlopen(f"{url.rstrip('/')}/api/tags", timeout=3) as resp:
            tags = json.loads(resp.read())
        return [m.get("name") for m in tags.get("models", []) if m.get("name")]
    except Exception:  # noqa: BLE001 — probe; any failure = unavailable
        return []


def _ollama_generate(model: str, prompt: str, system: str, url: str, timeout: int) -> str:
    payload = json.dumps(
        {"model": model, "prompt": prompt, "system": system, "stream": False}
    ).encode()
    req = urllib.request.Request(
        f"{url.rstrip('/')}/api/generate",
        data=payload, headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read()).get("response", "")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise ProviderError(
                f"Model '{model}' not found in Ollama. Pull it: `ollama pull {model}`"
            )
        raise ProviderError(f"Ollama error {e.code}: {e.read().decode(errors='replace')}")
    except urllib.error.URLError as e:
        raise ProviderError(f"Can't reach Ollama at {url} — is it running? ({e.reason})")


# ── Cloud SDKs (official) ───────────────────────────────────────────
#
# `_anthropic_chat` / `_openai_chat` are the primitives — they take a full
# `messages` list. Single-prompt `generate` for these providers is just a
# one-message chat, so the `_*_generate` wrappers below avoid duplicating
# the SDK setup. Ollama keeps a distinct `_ollama_generate` because it has
# a separate /api/generate endpoint.


def _anthropic_chat(model: str, messages: list[dict], system: str, timeout: int) -> str:
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise ProviderError("ANTHROPIC_API_KEY is not set in the environment.")
    try:
        from anthropic import Anthropic
    except ImportError:
        raise ProviderError("The `anthropic` package isn't installed: pip install anthropic")
    try:
        client = Anthropic(api_key=key, timeout=timeout)
        # No temperature — removed on Opus 4.7/4.8 and Sonnet 5 (returns 400).
        resp = client.messages.create(
            model=model, max_tokens=8000, system=system, messages=messages,
        )
        return "".join(
            getattr(b, "text", "") for b in resp.content if getattr(b, "type", None) == "text"
        )
    except Exception as e:  # noqa: BLE001 — surface any SDK/API error to the UI
        raise ProviderError(f"Anthropic request failed: {e}")


def _openai_chat(model: str, messages: list[dict], system: str, timeout: int) -> str:
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        raise ProviderError("OPENAI_API_KEY is not set in the environment.")
    try:
        from openai import OpenAI
    except ImportError:
        raise ProviderError("The `openai` package isn't installed: pip install openai")
    try:
        client = OpenAI(api_key=key, timeout=timeout)
        full = ([{"role": "system", "content": system}] if system else []) + messages
        try:
            resp = client.chat.completions.create(model=model, messages=full, max_tokens=4000)
        except Exception:
            # Newer models reject `max_tokens` in favour of
            # `max_completion_tokens`; retry once with the default cap.
            resp = client.chat.completions.create(model=model, messages=full)
        return resp.choices[0].message.content or ""
    except Exception as e:  # noqa: BLE001
        raise ProviderError(f"OpenAI request failed: {e}")


def _anthropic_generate(model: str, prompt: str, system: str, timeout: int) -> str:
    return _anthropic_chat(model, [{"role": "user", "content": prompt}], system, timeout)


def _openai_generate(model: str, prompt: str, system: str, timeout: int) -> str:
    return _openai_chat(model, [{"role": "user", "content": prompt}], system, timeout)


def _ollama_chat(model: str, messages: list[dict], system: str, url: str, timeout: int) -> str:
    msgs = ([{"role": "system", "content": system}] if system else []) + messages
    payload = json.dumps({"model": model, "messages": msgs, "stream": False}).encode()
    req = urllib.request.Request(
        f"{url.rstrip('/')}/api/chat",
        data=payload, headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return (json.loads(resp.read()).get("message") or {}).get("content", "")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise ProviderError(f"Model '{model}' not found. Pull it: `ollama pull {model}`")
        raise ProviderError(f"Ollama error {e.code}: {e.read().decode(errors='replace')}")
    except urllib.error.URLError as e:
        raise ProviderError(f"Can't reach Ollama at {url} — is it running? ({e.reason})")


# ── Dispatch ────────────────────────────────────────────────────────


def generate(prompt: str, system: str, timeout: int = 240) -> str:
    """Single-shot completion via the active provider."""
    s = load_settings()
    provider = s["provider"]
    if provider == "ollama":
        o = s["ollama"]
        return _ollama_generate(o["model"], prompt, system, o["url"], timeout)
    if provider == "anthropic":
        return _anthropic_generate(s["anthropic"]["model"], prompt, system, timeout)
    if provider == "openai":
        return _openai_generate(s["openai"]["model"], prompt, system, timeout)
    raise ProviderError(f"Unknown provider '{provider}'")


def chat(messages: list[dict], system: str, timeout: int = 240) -> str:
    """Multi-turn chat via the active provider. `messages` is a list of
    {role, content} with roles 'user' / 'assistant'; `system` is the
    system prompt."""
    s = load_settings()
    provider = s["provider"]
    if provider == "ollama":
        o = s["ollama"]
        return _ollama_chat(o["model"], messages, system, o["url"], timeout)
    if provider == "anthropic":
        return _anthropic_chat(s["anthropic"]["model"], messages, system, timeout)
    if provider == "openai":
        return _openai_chat(s["openai"]["model"], messages, system, timeout)
    raise ProviderError(f"Unknown provider '{provider}'")


def health() -> dict[str, Any]:
    """Best-effort connection status for the ACTIVE provider — no paid
    API call is made for the cloud providers (key presence + SDK import
    only)."""
    s = load_settings()
    provider = s["provider"]
    if provider == "ollama":
        models = ollama_models(s["ollama"]["url"])
        ok = bool(models)
        return {
            "provider": "ollama",
            "ok": ok,
            "model": s["ollama"]["model"],
            "detail": "connected" if ok else f"not reachable at {s['ollama']['url']}",
            "models": models,
        }
    keys = key_status()
    if not keys.get(provider):
        env = "ANTHROPIC_API_KEY" if provider == "anthropic" else "OPENAI_API_KEY"
        return {"provider": provider, "ok": False, "model": s[provider]["model"], "detail": f"{env} not set"}
    pkg = "anthropic" if provider == "anthropic" else "openai"
    try:
        __import__(pkg)
    except ImportError:
        return {"provider": provider, "ok": False, "model": s[provider]["model"], "detail": f"`{pkg}` package not installed"}
    return {"provider": provider, "ok": True, "model": s[provider]["model"], "detail": "key detected"}
