"""AI providers used for invoice extraction.

Two kinds of backend are supported:

* Any **OpenAI-compatible** chat-completions endpoint - OpenRouter, OpenAI,
  Ollama, LM Studio, vLLM, LiteLLM, Azure-style gateways... (one code path,
  only the base URL / key / model differ).
* **Anthropic Claude**, through the official `anthropic` SDK.

Which one is used (and with which key/model) comes from the Customize page
(stored in the database), falling back to environment variables for anything
left blank - so an existing `.env` keeps working unchanged.
"""

from __future__ import annotations

from dataclasses import dataclass

import anthropic
import httpx

from app.config import settings


@dataclass(frozen=True)
class ProviderPreset:
    label: str
    base_url: str = ""
    model: str = ""
    vision_model: str = ""
    needs_key: bool = True
    # Shown as input placeholders on the Customize/setup pages.
    model_hint: str = ""
    key_hint: str = ""


PROVIDERS: dict[str, ProviderPreset] = {
    "none": ProviderPreset(
        label="None - OCR and saved templates only",
        needs_key=False,
    ),
    "openrouter": ProviderPreset(
        label="OpenRouter (many models, free tier available)",
        base_url="https://openrouter.ai/api/v1",
        model="openai/gpt-oss-20b:free",
        vision_model="nvidia/nemotron-nano-12b-v2-vl:free",
        model_hint="openai/gpt-oss-20b:free",
        key_hint="sk-or-...",
    ),
    "openai": ProviderPreset(
        label="OpenAI",
        base_url="https://api.openai.com/v1",
        model_hint="a vision-capable model name from your OpenAI account",
        key_hint="sk-...",
    ),
    "anthropic": ProviderPreset(
        label="Anthropic Claude",
        model="claude-opus-5-5",
        vision_model="claude-opus-5-5",
        model_hint="claude-opus-5-5",
        key_hint="sk-ant-...",
    ),
    "ollama": ProviderPreset(
        label="Ollama (runs on your own computer)",
        base_url="http://host.docker.internal:11434/v1",
        needs_key=False,
        model_hint="e.g. qwen2.5vl or llama3.2-vision",
    ),
    "lmstudio": ProviderPreset(
        label="LM Studio (runs on your own computer)",
        base_url="http://host.docker.internal:1234/v1",
        needs_key=False,
        model_hint="the model id shown in LM Studio",
    ),
    "custom": ProviderPreset(
        label="Other OpenAI-compatible server",
        needs_key=False,
        model_hint="model name your server expects",
    ),
}

# Models that accept the server-side refusal fallback parameter. Anything else
# is sent without it, so a user typing an older/other model id still works.
_FALLBACK_MODELS = {"claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"}


@dataclass(frozen=True)
class ResolvedAI:
    provider: str
    base_url: str
    api_key: str
    model: str
    vision_model: str
    vision_enabled: bool
    extra_instructions: str

    @property
    def enabled(self) -> bool:
        if self.provider == "none" or not self.model:
            return False
        preset = PROVIDERS.get(self.provider, PROVIDERS["custom"])
        if preset.needs_key and not self.api_key:
            return False
        if self.provider != "anthropic" and not self.base_url:
            return False
        return True


def _env_key_for(provider: str) -> str:
    if settings.llm_api_key:
        return settings.llm_api_key
    if provider == "anthropic":
        return settings.anthropic_api_key
    if provider == "openrouter":
        return settings.openrouter_api_key
    return ""


def _env_model_for(provider: str) -> str:
    if settings.llm_model:
        return settings.llm_model
    if provider == "anthropic":
        return settings.anthropic_model
    if provider == "openrouter":
        return settings.openrouter_model
    return ""


def _env_vision_model_for(provider: str) -> str:
    if settings.llm_vision_model:
        return settings.llm_vision_model
    if provider == "anthropic":
        return settings.anthropic_model
    if provider == "openrouter":
        return settings.openrouter_vision_model
    return ""


def resolve(stored: dict | None) -> ResolvedAI:
    """Combine the AI section saved from the Customize page with env defaults.
    `stored` may be None/empty (never configured in the UI) - then the
    environment variables decide everything, like before the UI existed."""
    stored = stored or {}
    provider = (stored.get("provider") or settings.llm_backend or "none").strip().lower()
    if provider not in PROVIDERS:
        provider = "custom"
    preset = PROVIDERS[provider]

    same_provider_as_env = provider == (settings.llm_backend or "").strip().lower()
    if same_provider_as_env:
        env_key = _env_key_for(provider)
    elif provider == "anthropic":
        env_key = settings.anthropic_api_key
    elif provider == "openrouter":
        env_key = settings.openrouter_api_key
    else:
        env_key = ""
    env_model = _env_model_for(provider) if same_provider_as_env else ""
    env_vision = _env_vision_model_for(provider) if same_provider_as_env else ""
    env_base = settings.llm_base_url if same_provider_as_env else ""

    model = (stored.get("model") or env_model or preset.model).strip()
    vision_model = (stored.get("vision_model") or env_vision or preset.vision_model or model).strip()
    vision_enabled = stored.get("vision_enabled")
    if vision_enabled is None:
        vision_enabled = settings.vision_extraction

    return ResolvedAI(
        provider=provider,
        base_url=(stored.get("base_url") or env_base or preset.base_url).strip().rstrip("/"),
        api_key=(stored.get("api_key") or env_key).strip(),
        model=model,
        vision_model=vision_model,
        vision_enabled=bool(vision_enabled),
        extra_instructions=(stored.get("extra_instructions") or "").strip(),
    )


class AIError(RuntimeError):
    pass


# --- OpenAI-compatible -------------------------------------------------------


async def _openai_compatible(ai: ResolvedAI, model: str, content) -> str:
    headers = {"Content-Type": "application/json"}
    if ai.api_key:
        headers["Authorization"] = f"Bearer {ai.api_key}"
    async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
        response = await client.post(
            f"{ai.base_url}/chat/completions",
            headers=headers,
            json={
                "model": model,
                "messages": [{"role": "user", "content": content}],
                "temperature": 0,
            },
        )
    if response.status_code >= 400:
        raise AIError(f"{response.status_code} from {ai.base_url}: {response.text[:300]}")
    try:
        return response.json()["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, ValueError) as exc:
        raise AIError(f"Unexpected response from {ai.base_url}: {response.text[:300]}") from exc


# --- Anthropic ---------------------------------------------------------------


async def _anthropic(ai: ResolvedAI, model: str, content: list[dict]) -> str:
    client = anthropic.AsyncAnthropic(api_key=ai.api_key, timeout=float(settings.llm_timeout_seconds))
    kwargs: dict = {}
    if model in _FALLBACK_MODELS:
        # If the model declines, the API retries on a fallback model in the same call.
        kwargs["betas"] = ["server-side-fallback-2026-07-01"]
        kwargs["fallbacks"] = "default"
    try:
        response = await client.beta.messages.create(
            model=model,
            max_tokens=16000,
            messages=[{"role": "user", "content": content}],
            **kwargs,
        )
    except anthropic.AuthenticationError as exc:
        raise AIError("Anthropic rejected the API key") from exc
    except anthropic.NotFoundError as exc:
        raise AIError(f"Anthropic does not know the model '{model}'") from exc
    except anthropic.RateLimitError as exc:
        raise AIError("Anthropic rate limit reached - try again shortly") from exc
    except anthropic.APIStatusError as exc:
        raise AIError(f"Anthropic error {exc.status_code}: {exc.message}") from exc
    except anthropic.APIConnectionError as exc:
        raise AIError("Could not reach the Anthropic API") from exc
    if response.stop_reason == "refusal":
        raise AIError("The model declined to read this document")
    return "".join(block.text for block in response.content if block.type == "text")


# --- Public helpers ----------------------------------------------------------


async def complete_text(ai: ResolvedAI, prompt: str) -> str:
    if not ai.enabled:
        raise AIError("No AI provider is configured")
    if ai.provider == "anthropic":
        return await _anthropic(ai, ai.model, [{"type": "text", "text": prompt}])
    return await _openai_compatible(ai, ai.model, prompt)


async def complete_vision(ai: ResolvedAI, prompt: str, jpeg_pages_b64: list[str]) -> str:
    if not ai.enabled:
        raise AIError("No AI provider is configured")
    if ai.provider == "anthropic":
        content = [
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": data}}
            for data in jpeg_pages_b64
        ]
        content.append({"type": "text", "text": prompt})
        return await _anthropic(ai, ai.vision_model, content)
    content = [{"type": "text", "text": prompt}] + [
        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{data}"}}
        for data in jpeg_pages_b64
    ]
    return await _openai_compatible(ai, ai.vision_model, content)


async def test_connection(ai: ResolvedAI) -> str:
    """Sends a tiny request; returns the model's reply or raises AIError."""
    reply = await complete_text(ai, "Reply with exactly: OK")
    if not reply.strip():
        raise AIError("The model returned an empty reply")
    return reply.strip()[:80]
