#!/usr/bin/env python3
"""Deterministic structural checks; never a behavioral or release-readiness judge."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path, PurePosixPath
from typing import Any

FRONTMATTER_RE = re.compile(r"\A---\n(.*?)\n---(?:\n|\Z)", re.DOTALL)
REL_REF_RE = re.compile(r"`((?:references|scripts|evals|assets)/[A-Za-z0-9._/-]+)`")
MD_LINK_RE = re.compile(
    r"\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+[^)]*)?\)"
)
REL_PATH_RE = re.compile(r"(?:references|scripts|evals|assets)/[A-Za-z0-9._/-]+")
NEG_BOUNDARY_RE = re.compile(r"\b(do not use|don't use|not for|never use)\b", re.IGNORECASE)
KEBAB_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
YAML_NON_STRING_RE = re.compile(
    r"^(?:~|null|true|false|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)$",
    re.IGNORECASE,
)
SUPPORTED_FRONTMATTER_KEYS = {"name", "description", "disable-model-invocation"}
POINTER_PREFIXES = ("references/", "scripts/", "evals/", "assets/")


class FrontmatterError(ValueError):
    """Raised for YAML outside the explicitly supported flat scalar subset."""


def _parse_quoted_scalar(key: str, value: str, line_number: int) -> str:
    quote = value[0]
    if quote == '"':
        match = re.fullmatch(r'("(?:\\.|[^"\\])*")\s*(?:#.*)?', value)
    else:
        match = re.fullmatch(r"('(?:[^']|'')*')\s*(?:#.*)?", value)
    if not match:
        raise FrontmatterError(
            f"Frontmatter line {line_number} has a malformed quoted scalar or trailing content."
        )
    token = match.group(1)
    try:
        parsed = json.loads(token) if quote == '"' else token[1:-1].replace("''", "'")
    except (json.JSONDecodeError, ValueError) as exc:
        raise FrontmatterError(
            f"Frontmatter line {line_number} has an invalid quoted scalar: {exc}"
        ) from exc
    if key == "disable-model-invocation":
        raise FrontmatterError(
            "Frontmatter 'disable-model-invocation' must be an unquoted true or false boolean."
        )
    return parsed


def _parse_scalar(key: str, raw_value: str, line_number: int) -> str:
    value = raw_value.strip()
    if not value:
        return ""
    if value.startswith(("[", "{", "|", ">", "&", "*", "!", "- ", "? ", ": ")):
        raise FrontmatterError(
            f"Frontmatter line {line_number} uses unsupported YAML (only flat string/boolean scalars are supported)."
        )
    if value.startswith(("'", '"')):
        return _parse_quoted_scalar(key, value, line_number)

    if value.startswith("#"):
        value = ""
    else:
        value = re.split(r"\s+#", value, maxsplit=1)[0].rstrip()

    if key == "disable-model-invocation":
        if value.lower() not in ("true", "false"):
            raise FrontmatterError(
                "Frontmatter 'disable-model-invocation' must be exactly true or false, not another YAML scalar type."
            )
        return value.lower()
    if value and YAML_NON_STRING_RE.fullmatch(value):
        raise FrontmatterError(
            f"Frontmatter '{key}' on line {line_number} must be a string, not a boolean/null/number."
        )
    return value


def parse_frontmatter(text: str) -> dict[str, str] | None:
    """Parse a deliberately small, flat YAML subset; reject everything ambiguous."""
    match = FRONTMATTER_RE.match(text)
    if not match:
        return None

    data: dict[str, str] = {}
    for line_number, raw_line in enumerate(match.group(1).splitlines(), start=2):
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if raw_line[:1].isspace():
            raise FrontmatterError(
                f"Frontmatter line {line_number} is indented; nested/block YAML is unsupported."
            )
        if ":" not in raw_line:
            raise FrontmatterError(
                f"Frontmatter line {line_number} is not a supported 'key: value' scalar."
            )
        key, raw_value = raw_line.split(":", 1)
        key = key.strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", key):
            raise FrontmatterError(f"Frontmatter line {line_number} has an invalid key.")
        if key in data:
            raise FrontmatterError(f"Frontmatter contains duplicate key '{key}' (line {line_number}).")
        if key not in SUPPORTED_FRONTMATTER_KEYS:
            raise FrontmatterError(
                f"Frontmatter key '{key}' is unsupported by this flat schema (line {line_number})."
            )
        data[key] = _parse_scalar(key, raw_value, line_number)
    return data


def _unchecked_for_tier(tier: str) -> list[str]:
    unchecked = ["Behavioral trigger/A/B results and release readiness"]
    if tier == "full":
        unchecked.extend(
            [
                "Full-tier runtime safety and actual side-effect controls",
                "Domain-specific deterministic verification",
                "Runtime HITL/owner approval behavior",
            ]
        )
    return unchecked


def _result(
    skill_dir: Path,
    tier: str,
    line_count: int = 0,
    errors: list[str] | None = None,
    warnings: list[str] | None = None,
) -> dict[str, Any]:
    error_list = errors or []
    structural_ok = not error_list
    return {
        "ok": structural_ok,
        "structural_ok": structural_ok,
        "release_ready": None,
        "evaluation_status": "unexecuted_draft",
        "skill": skill_dir.name,
        "tier": tier,
        "line_count": line_count,
        "errors": error_list,
        "warnings": warnings or [],
        "unchecked": _unchecked_for_tier(tier),
    }


def _load_json_object(path: Path, label: str, errors: list[str]) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors.append(f"{label} is invalid JSON: {exc}")
        return None
    except (OSError, UnicodeError) as exc:
        errors.append(f"{label} cannot be read as UTF-8: {exc}")
        return None
    if not isinstance(data, dict):
        errors.append(f"{label} root must be a JSON object.")
        return None
    return data


def _validate_eval_root(
    data: dict[str, Any], label: str, skill_name: str, errors: list[str], warnings: list[str]
) -> None:
    if "skill" not in data:
        errors.append(f"{label} missing string field 'skill'.")
    elif not isinstance(data["skill"], str) or not data["skill"].strip():
        errors.append(f"{label} field 'skill' must be a non-empty string.")
    elif data["skill"] != skill_name:
        warnings.append(f"{label} skill '{data['skill']}' differs from directory name '{skill_name}'.")

    if "evaluation_status" not in data:
        warnings.append(f"{label} lacks evaluation_status; treating behavioral evidence as unexecuted_draft.")
    elif not isinstance(data["evaluation_status"], str) or not data["evaluation_status"].strip():
        errors.append(f"{label} field 'evaluation_status' must be a non-empty string.")


def _validate_cases(data: dict[str, Any], label: str, errors: list[str]) -> list[dict[str, Any]]:
    cases = data.get("cases")
    if not isinstance(cases, list) or not cases:
        errors.append(f"{label} must contain a non-empty 'cases' list.")
        return []

    valid: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for index, case in enumerate(cases):
        if not isinstance(case, dict):
            errors.append(f"{label} case[{index}] must be a JSON object.")
            continue
        case_id = case.get("id")
        if not isinstance(case_id, str) or not case_id.strip():
            errors.append(f"{label} case[{index}] requires a non-empty string 'id'.")
        elif case_id in seen_ids:
            errors.append(f"{label} contains duplicate case id '{case_id}'.")
        else:
            seen_ids.add(case_id)
        valid.append(case)
    return valid


def _require_prompt(case: dict[str, Any], label: str, index: int, errors: list[str]) -> None:
    if not isinstance(case.get("prompt"), str) or not case["prompt"].strip():
        errors.append(f"{label} case[{index}] requires a non-empty string 'prompt'.")


def _validate_string_list(value: Any) -> bool:
    return (
        isinstance(value, list)
        and bool(value)
        and all(isinstance(item, str) and bool(item.strip()) for item in value)
    )


def _validate_task_oracle(case: dict[str, Any], index: int, errors: list[str]) -> None:
    has_assertions = "critical_assertions" in case
    has_failures = "critical_failures" in case
    if has_assertions or has_failures:
        for key in ("critical_assertions", "critical_failures"):
            if key not in case:
                errors.append(f"evals/task-evals.json case[{index}] missing canonical '{key}'.")
            elif not _validate_string_list(case[key]):
                errors.append(
                    f"evals/task-evals.json case[{index}] field '{key}' must be a non-empty list of non-empty strings."
                )
        if "expectations" in case and not _validate_string_list(case["expectations"]):
            errors.append(
                f"evals/task-evals.json case[{index}] legacy 'expectations' must be a non-empty list of non-empty strings when present."
            )
    elif not _validate_string_list(case.get("expectations")):
        errors.append(
            f"evals/task-evals.json case[{index}] needs canonical critical_assertions + critical_failures or legacy non-empty expectations."
        )


def _collect_pointers(text: str, errors: list[str]) -> set[str]:
    pointers = set(REL_REF_RE.findall(text))
    for match in MD_LINK_RE.finditer(text):
        target = (match.group(1) or match.group(2)).split("#", 1)[0]
        target_path = PurePosixPath(target)
        if ".." in target_path.parts or target_path.is_absolute():
            errors.append(f"Unsafe Markdown pointer traversal: '{target}'.")
            continue
        if not target.startswith(POINTER_PREFIXES):
            continue
        if REL_PATH_RE.fullmatch(target):
            pointers.add(target)
        else:
            errors.append(f"Unsupported or unsafe Markdown pointer syntax: '{target}'.")
    return pointers


def _validate_pointers(skill_dir: Path, text: str, errors: list[str]) -> None:
    root = skill_dir.resolve()
    for ref in sorted(_collect_pointers(text, errors)):
        parts = PurePosixPath(ref).parts
        if any(part in (".", "..") for part in parts):
            errors.append(f"Unsafe pointer traversal in SKILL.md: '{ref}'.")
            continue
        candidate = (root / Path(*parts)).resolve()
        try:
            candidate.relative_to(root)
        except ValueError:
            errors.append(f"Pointer escapes skill directory: '{ref}'.")
            continue
        try:
            if not candidate.exists():
                errors.append(f"Broken pointer in SKILL.md: '{ref}' does not exist.")
            elif not candidate.is_file():
                errors.append(f"Pointer in SKILL.md is not a regular file: '{ref}'.")
        except OSError as exc:
            errors.append(f"Pointer '{ref}' cannot be inspected: {exc}")


def validate_skill(skill_dir: Path, tier: str = "standard") -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    skill_dir = skill_dir.resolve()
    skill_md = skill_dir / "SKILL.md"

    try:
        if not skill_md.is_file():
            return _result(skill_dir, tier, errors=["Missing SKILL.md"])
        text = skill_md.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as exc:
        return _result(skill_dir, tier, errors=[f"SKILL.md cannot be read as UTF-8: {exc}"])

    line_count = len(text.splitlines())

    try:
        fm = parse_frontmatter(text)
    except FrontmatterError as exc:
        errors.append(str(exc))
        fm = None
    else:
        if fm is None:
            errors.append("SKILL.md is missing supported flat YAML frontmatter (--- ... ---).")

    if fm is not None:
        name = fm.get("name", "")
        desc = fm.get("description", "")
        user_only = fm.get("disable-model-invocation") == "true"

        if not name:
            errors.append("Frontmatter missing required non-empty string 'name'.")
        else:
            if not KEBAB_RE.fullmatch(name):
                errors.append(f"Frontmatter 'name' ({name}) must be kebab-case.")
            if name != skill_dir.name:
                warnings.append(f"Frontmatter 'name' ({name}) differs from directory name ({skill_dir.name}).")

        if not desc:
            errors.append("Frontmatter missing required non-empty string 'description'.")
        elif not user_only and not NEG_BOUNDARY_RE.search(desc):
            errors.append("Model-invoked 'description' lacks an explicit negative boundary (e.g., 'Do NOT use when...').")

    if line_count > 60:
        warnings.append(
            f"SKILL.md is {line_count} lines (review budget default 25-60; this is not a semantic quality gate)."
        )

    _validate_pointers(skill_dir, text, errors)

    trig_path = skill_dir / "evals" / "trigger-evals.json"
    task_path = skill_dir / "evals" / "task-evals.json"
    for path in (trig_path, task_path):
        if path.exists() and not path.is_file():
            errors.append(f"{path.relative_to(skill_dir).as_posix()} must be a regular file.")

    if tier in ("standard", "full"):
        for path in (trig_path, task_path):
            if not path.is_file():
                errors.append(f"Missing {path.relative_to(skill_dir).as_posix()} (default requirement for Standard/Full tier).")

    if trig_path.is_file():
        label = "evals/trigger-evals.json"
        trig_data = _load_json_object(trig_path, label, errors)
        if trig_data is not None:
            _validate_eval_root(trig_data, label, skill_dir.name, errors, warnings)
            cases = _validate_cases(trig_data, label, errors)
            positive = 0
            negative = 0
            for index, case in enumerate(cases):
                _require_prompt(case, label, index, errors)
                expected = case.get("expected_trigger")
                if not isinstance(expected, bool):
                    errors.append(f"{label} case[{index}] requires boolean 'expected_trigger'.")
                elif expected:
                    positive += 1
                else:
                    negative += 1
                if "expected_route" in case and (
                    not isinstance(case["expected_route"], str) or not case["expected_route"].strip()
                ):
                    errors.append(f"{label} case[{index}] 'expected_route' must be a non-empty string.")
                if "consult" in case and not _validate_string_list(case["consult"]):
                    errors.append(f"{label} case[{index}] 'consult' must be a non-empty list of non-empty strings.")
            if positive < 1:
                errors.append(f"{label} needs at least one valid positive trigger case.")
            if negative < 3:
                warnings.append(
                    f"{label} has {negative} non-trigger cases; three materially distinct lookalikes are a review default, not a statistical guarantee."
                )

    if task_path.is_file():
        label = "evals/task-evals.json"
        task_data = _load_json_object(task_path, label, errors)
        if task_data is not None:
            _validate_eval_root(task_data, label, skill_dir.name, errors, warnings)
            for index, case in enumerate(_validate_cases(task_data, label, errors)):
                _require_prompt(case, label, index, errors)
                _validate_task_oracle(case, index, errors)

    return _result(skill_dir, tier, line_count, errors, warnings)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Validate structural fields only; never claim behavioral release readiness."
    )
    parser.add_argument("skill_dir", type=Path, help="Path to the skill directory")
    parser.add_argument("--tier", choices=["light", "standard", "full"], default="standard")
    parser.add_argument("--json", action="store_true", help="Output raw JSON")
    args = parser.parse_args()

    result = validate_skill(args.skill_dir, tier=args.tier)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        status = "STRUCTURE PASS" if result["structural_ok"] else "STRUCTURE FAIL"
        print(
            f"[{status}] {result['skill']} (tier={result['tier']}, lines={result['line_count']}); "
            "release_ready=null; evaluation_status=unexecuted_draft"
        )
        for warning in result["warnings"]:
            print(f"  WARN: {warning}")
        for error in result["errors"]:
            print(f"  ERROR: {error}")
        for item in result["unchecked"]:
            print(f"  UNCHECKED: {item}")
    return 0 if result["structural_ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
