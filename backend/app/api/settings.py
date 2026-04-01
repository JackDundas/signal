"""
Settings API — allows updating .env API keys from the UI.
"""
import os
import re
from pathlib import Path
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/settings", tags=["settings"])

ENV_FILE = Path(__file__).parent.parent.parent / ".env"

KEY_MAP = {
    "groq":          "GROQ_API_KEY",
    "anthropic":     "ANTHROPIC_API_KEY",
    "polygon":       "POLYGON_API_KEY",
    "newsapi":       "NEWS_API_KEY",
    "alpha_vantage": "ALPHA_VANTAGE_API_KEY",
    "ai_provider":   "AI_PROVIDER",
}


class ApiKeysRequest(BaseModel):
    groq:          str = ""
    anthropic:     str = ""
    polygon:       str = ""
    newsapi:       str = ""
    alpha_vantage: str = ""
    ai_provider:   str = ""


@router.post("/api-keys")
async def save_api_keys(request: ApiKeysRequest):
    """Write API keys to the .env file."""
    updates = {
        env_key: getattr(request, field_key, "")
        for field_key, env_key in KEY_MAP.items()
        if getattr(request, field_key, "")
    }

    if not updates:
        return {"message": "No keys provided"}

    # Read existing .env
    content = ENV_FILE.read_text() if ENV_FILE.exists() else ""

    for env_key, value in updates.items():
        pattern = rf"^{re.escape(env_key)}=.*$"
        replacement = f"{env_key}={value}"
        if re.search(pattern, content, re.MULTILINE):
            content = re.sub(pattern, replacement, content, flags=re.MULTILINE)
        else:
            content += f"\n{replacement}"

    ENV_FILE.write_text(content)
    return {
        "message": f"Updated {len(updates)} key(s). Restart the backend to apply.",
        "updated": list(updates.keys()),
    }
