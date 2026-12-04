#!/usr/bin/env python3
"""run_evals.py adapter for any OpenAI-compatible Chat Completions endpoint.

Environment (the key stays out of command-line arguments and run records):
  EVAL_API_KEY     required
  EVAL_MODEL       required unless --model is given (e.g. the provider's model id)
  EVAL_BASE_URL    default https://api.openai.com/v1
  EVAL_MAX_TOKENS  optional

Reads one skill-eval/1 request on stdin and prints {"text", "model", "usage", "notes"}.
Images in request["assets"] go on the last user message as data URLs. This adapter makes
single-turn calls: tools named in request["tool_profile"] are not provided, and the reply
says so in "notes".
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


def image_part(path: str) -> dict[str, Any]:
    mime = mimetypes.guess_type(path)[0] or "image/png"
    data = base64.b64encode(Path(path).read_bytes()).decode("ascii")
    return {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{data}"}}


def build_messages(request: dict[str, Any]) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = []
    if request.get("system"):
        messages.append({"role": "system", "content": request["system"]})
    turns = [dict(m) for m in request.get("messages", [])]
    assets = request.get("assets") or []
    if assets and turns and turns[-1]["role"] == "user":
        turns[-1]["content"] = [{"type": "text", "text": turns[-1]["content"]}] + [image_part(p) for p in assets]
    return messages + turns


def response_text(message: dict[str, Any]) -> str:
    content = message.get("content")
    if isinstance(content, list):
        return "".join(part.get("text", "") for part in content if isinstance(part, dict))
    return content or ""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", default=os.environ.get("EVAL_MODEL"))
    parser.add_argument("--base-url", default=os.environ.get("EVAL_BASE_URL", "https://api.openai.com/v1"))
    args = parser.parse_args()
    key = os.environ.get("EVAL_API_KEY")
    if not key or not args.model:
        print("openai_chat: set EVAL_API_KEY and EVAL_MODEL (or --model).", file=sys.stderr)
        return 2

    request = json.loads(sys.stdin.read())
    body: dict[str, Any] = {"model": args.model, "messages": build_messages(request)}
    if os.environ.get("EVAL_MAX_TOKENS"):
        body["max_tokens"] = int(os.environ["EVAL_MAX_TOKENS"])
    http_request = urllib.request.Request(
        args.base_url.rstrip("/") + "/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(http_request, timeout=600) as reply:
            data = json.loads(reply.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        print(f"openai_chat: HTTP {exc.code}: {exc.read().decode('utf-8', 'replace')[:500]}", file=sys.stderr)
        return 1
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"openai_chat: {exc}", file=sys.stderr)
        return 1

    notes = []
    tools = (request.get("tool_profile") or {}).get("available_image_tools")
    if tools:
        notes.append(f"tools not provided by this adapter: {tools}")
    choice = (data.get("choices") or [{}])[0]
    print(json.dumps({
        "text": response_text(choice.get("message") or {}),
        "model": data.get("model", args.model),
        "usage": data.get("usage"),
        "notes": notes,
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
