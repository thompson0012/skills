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
# A routing boundary is either a redirect that names a sibling skill
# ("..., use prompt-auditor") or a short exclusion ("not for text-only tasks").
REDIRECT_RE = re.compile(r"\buse\s+`?[a-z0-9]+(?:-[a-z0-9]+)+`?", re.IGNORECASE)
NEG_BOUNDARY_RE = re.compile(r"\b(do not use|don't use|not for|never use)\b", re.IGNORECASE)
KEBAB_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
H2_RE = re.compile(r"^##\s+(.+?)\s*#*\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
NAME_MAX_CHARS = 64
DESCRIPTION_MAX_CHARS = 1024
COMPATIBILITY_MAX_CHARS = 500
EVAL_STATUSES = ("unexecuted_draft", "executed")
PROVENANCE_CLASSES = ("SPEC", "DEFAULT", "COMP")
YAML_NON_STRING_RE = re.compile(
    r"^(?:~|null|true|false|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)$",
    re.IGNORECASE,
)
OPEN_STANDARD_FRONTMATTER_KEYS = {
    "name",
    "description",
    "license",
    "compatibility",
    "metadata",
    "allowed-tools",
}
HOST_EXTENSION_FRONTMATTER_KEYS = {"disable-model-invocation"}
SUPPORTED_FRONTMATTER_KEYS = OPEN_STANDARD_FRONTMATTER_KEYS | HOST_EXTENSION_FRONTMATTER_KEYS
POINTER_PREFIXES = ("references/", "scripts/", "evals/", "assets/")


class FrontmatterError(ValueError):
    """Raised for YAML outside the explicitly supported Agent Skills frontmatter subset."""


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
            f"Frontmatter line {line_number} uses unsupported YAML (only string/boolean scalars and flat string-to-string metadata are supported)."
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


def parse_frontmatter(text: str) -> dict[str, Any] | None:
    """Parse the Agent Skills YAML frontmatter subset (flat scalars + one-level string-to-string metadata)."""
    match = FRONTMATTER_RE.match(text)
    if not match:
        return None

    data: dict[str, Any] = {}
    in_metadata = False
    metadata_indent: int | None = None
    for line_number, raw_line in enumerate(match.group(1).splitlines(), start=2):
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if raw_line[:1].isspace():
            if not in_metadata:
                raise FrontmatterError(
                    f"Frontmatter line {line_number} is indented; nested/block YAML is only supported under 'metadata'."
                )
            indent = len(raw_line) - len(raw_line.lstrip(" "))
            if "\t" in raw_line[: len(raw_line) - len(raw_line.lstrip())]:
                raise FrontmatterError(f"Frontmatter line {line_number} uses tabs for indentation.")
            if metadata_indent is None:
                metadata_indent = indent
            elif indent != metadata_indent:
                raise FrontmatterError(
                    f"Frontmatter line {line_number} has mismatched indentation inside 'metadata' (nested maps are unsupported)."
                )
            if ":" not in stripped:
                raise FrontmatterError(
                    f"Frontmatter metadata line {line_number} is not a 'key: value' entry."
                )
            mkey, mraw = stripped.split(":", 1)
            mkey = mkey.strip()
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", mkey):
                raise FrontmatterError(f"Frontmatter metadata line {line_number} has an invalid key.")
            meta_map: dict[str, str] = data["metadata"]
            if mkey in meta_map:
                raise FrontmatterError(
                    f"Frontmatter metadata contains duplicate key '{mkey}' (line {line_number})."
                )
            mval = _parse_scalar(f"metadata.{mkey}", mraw, line_number)
            if not mval:
                raise FrontmatterError(
                    f"Frontmatter metadata.{mkey} (line {line_number}) must be a non-empty string value."
                )
            meta_map[mkey] = mval
            continue

        in_metadata = False
        metadata_indent = None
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
                f"Frontmatter key '{key}' is unsupported by the Agent Skills schema (line {line_number})."
            )
        if key == "metadata":
            rest = raw_value.strip()
            if rest and not rest.startswith("#"):
                raise FrontmatterError(
                    f"Frontmatter 'metadata' (line {line_number}) must be a block map of string keys to string values."
                )
            data["metadata"] = {}
            in_metadata = True
            continue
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
    evaluation_status: str = "unexecuted_draft",
) -> dict[str, Any]:
    error_list = errors or []
    structural_ok = not error_list
    return {
        "ok": structural_ok,
        "structural_ok": structural_ok,
        # Structure never decides release readiness; run records and owners do.
        "release_ready": None,
        "evaluation_status": evaluation_status,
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


def _inside(root: Path, relative: str) -> Path | None:
    """Resolve a skill-relative POSIX path; None if it is unsafe or escapes root."""
    parts = PurePosixPath(relative).parts
    if not parts or PurePosixPath(relative).is_absolute() or any(p in (".", "..") for p in parts):
        return None
    candidate = (root / Path(*parts)).resolve()
    try:
        candidate.relative_to(root.resolve())
    except ValueError:
        return None
    return candidate


def _validate_eval_root(
    data: dict[str, Any],
    label: str,
    skill_dir: Path,
    errors: list[str],
    warnings: list[str],
) -> str:
    """Validate root fields and return the declared evaluation status."""
    skill_name = skill_dir.name
    if "skill" not in data:
        errors.append(f"{label} missing string field 'skill'.")
    elif not isinstance(data["skill"], str) or not data["skill"].strip():
        errors.append(f"{label} field 'skill' must be a non-empty string.")
    elif data["skill"] != skill_name:
        warnings.append(f"{label} skill '{data['skill']}' differs from directory name '{skill_name}'.")

    status = data.get("evaluation_status")
    if status is None:
        warnings.append(f"{label} lacks evaluation_status; treating behavioral evidence as unexecuted_draft.")
        return "unexecuted_draft"
    if status not in EVAL_STATUSES:
        errors.append(f"{label} field 'evaluation_status' must be one of {', '.join(EVAL_STATUSES)}.")
        return "unexecuted_draft"
    if status == "executed":
        run = data.get("latest_run")
        target = _inside(skill_dir, run) if isinstance(run, str) else None
        if target is None or not run.startswith("evals/runs/"):
            errors.append(f"{label} is 'executed' but 'latest_run' is not a path under evals/runs/.")
            return "unexecuted_draft"
        if not target.is_file():
            errors.append(f"{label} 'latest_run' points to a missing run record: '{run}'.")
            return "unexecuted_draft"
    return status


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


def _validate_deterministic_checks(
    case: dict[str, Any], index: int, skill_dir: Path, errors: list[str]
) -> None:
    if "deterministic_checks" not in case:
        return
    label = f"evals/task-evals.json case[{index}] 'deterministic_checks'"
    checks = case["deterministic_checks"]
    if not isinstance(checks, list) or not checks:
        errors.append(f"{label} must be a non-empty list.")
        return
    for position, check in enumerate(checks):
        if not isinstance(check, dict):
            errors.append(f"{label}[{position}] must be an object.")
            continue
        script = check.get("script")
        target = _inside(skill_dir, script) if isinstance(script, str) else None
        if target is None or not script.startswith(("evals/checks/", "scripts/")):
            errors.append(f"{label}[{position}] 'script' must be a path under evals/checks/ (or scripts/).")
        elif not target.is_file():
            errors.append(f"{label}[{position}] script '{script}' does not exist.")
        args = check.get("args", [])
        if not isinstance(args, list) or not all(isinstance(arg, str) for arg in args):
            errors.append(f"{label}[{position}] 'args' must be a list of strings.")


def section_headings(text: str) -> list[str]:
    """Return level-2 headings outside fenced code; the unit of provenance and ablation."""
    headings: list[str] = []
    in_fence = False
    for line in text.splitlines():
        if FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if not in_fence:
            match = H2_RE.match(line)
            if match:
                headings.append(match.group(1).strip())
    return headings


def _validate_provenance(
    skill_dir: Path,
    text: str,
    tier: str,
    errors: list[str],
    warnings: list[str],
    known_case_ids: set[str] | None = None,
) -> None:
    path = skill_dir / "evals" / "provenance.json"
    label = "evals/provenance.json"
    if not path.is_file():
        if tier in ("standard", "full"):
            errors.append(f"Missing {label} (classifies each '## ' section as SPEC, DEFAULT, or COMP).")
        return
    data = _load_json_object(path, label, errors)
    if data is None:
        return
    if data.get("skill") != skill_dir.name:
        warnings.append(f"{label} skill differs from directory name '{skill_dir.name}'.")
    sections = data.get("sections")
    if not isinstance(sections, list):
        errors.append(f"{label} must contain a 'sections' list.")
        return

    declared: list[str] = []
    for index, entry in enumerate(sections):
        if not isinstance(entry, dict):
            errors.append(f"{label} sections[{index}] must be an object.")
            continue
        heading = entry.get("heading")
        if not isinstance(heading, str) or not heading.strip():
            errors.append(f"{label} sections[{index}] requires a non-empty 'heading'.")
            continue
        declared.append(heading.strip())
        klass = entry.get("class")
        if klass not in PROVENANCE_CLASSES:
            errors.append(f"{label} '{heading}' class must be one of {', '.join(PROVENANCE_CLASSES)}.")
        for key in ("basis", "evidence"):
            if not isinstance(entry.get(key), str) or not entry[key].strip():
                errors.append(f"{label} '{heading}' requires a non-empty '{key}'.")
        model = entry.get("tuned_on_model")
        if not isinstance(model, str) or not model.strip():
            errors.append(f"{label} '{heading}' requires 'tuned_on_model' (use 'unknown' when unknown).")
        elif klass == "COMP" and model.strip().lower() == "unknown":
            errors.append(f"{label} '{heading}' is COMP but names no model; COMP needs a known compensated model.")
        if "guards" in entry:
            guards = entry["guards"]
            if not isinstance(guards, list) or not all(isinstance(g, str) and g.strip() for g in guards):
                errors.append(f"{label} '{heading}' field 'guards' must be a list of non-empty case id strings.")
            else:
                if len(set(guards)) != len(guards):
                    errors.append(f"{label} '{heading}' field 'guards' contains duplicate case ids.")
                if klass in ("DEFAULT", "COMP") and tier in ("standard", "full") and not guards:
                    errors.append(
                        f"{label} '{heading}' ({klass}) must name at least one guard case id at {tier} tier."
                    )
                if known_case_ids is not None:
                    missing = [g for g in guards if g not in known_case_ids]
                    if missing:
                        errors.append(
                            f"{label} '{heading}' guards reference unknown eval case id(s): {', '.join(missing)}."
                        )
        elif klass in ("DEFAULT", "COMP") and tier in ("standard", "full"):
            warnings.append(
                f"{label} '{heading}' ({klass}) lacks 'guards' (recommended so ablation targets the cases it guards)."
            )
        if "retire_when" in entry:
            retire = entry["retire_when"]
            if not isinstance(retire, str) or not retire.strip():
                errors.append(f"{label} '{heading}' field 'retire_when' must be a non-empty string.")
        elif tier in ("standard", "full"):
            warnings.append(
                f"{label} '{heading}' lacks 'retire_when' (recommended sunset condition)."
            )

    actual = section_headings(text)
    for heading in sorted(set(declared)):
        if declared.count(heading) > 1:
            errors.append(f"{label} lists '{heading}' more than once.")
    for heading in actual:
        if heading not in declared:
            errors.append(f"SKILL.md section '{heading}' has no {label} entry.")
    for heading in declared:
        if heading not in actual:
            errors.append(f"{label} entry '{heading}' matches no '## ' heading in SKILL.md.")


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

        for host_key in sorted(HOST_EXTENSION_FRONTMATTER_KEYS & set(fm)):
            warnings.append(
                f"Frontmatter '{host_key}' is a host extension outside the Agent Skills open standard "
                "(strict open-standard loaders reject unknown top-level keys)."
            )

        if not name:
            errors.append("Frontmatter missing required non-empty string 'name'.")
        else:
            if len(name) > NAME_MAX_CHARS:
                errors.append(f"Frontmatter 'name' is {len(name)} characters; the limit is {NAME_MAX_CHARS}.")
            if not KEBAB_RE.fullmatch(name):
                errors.append(f"Frontmatter 'name' ({name}) must be kebab-case.")
            if name != skill_dir.name:
                warnings.append(f"Frontmatter 'name' ({name}) differs from directory name ({skill_dir.name}).")

        if not desc:
            errors.append("Frontmatter missing required non-empty string 'description'.")
        else:
            if len(desc) > DESCRIPTION_MAX_CHARS:
                errors.append(
                    f"Frontmatter 'description' is {len(desc)} characters; the limit is {DESCRIPTION_MAX_CHARS}."
                )
            if not user_only and not (REDIRECT_RE.search(desc) or NEG_BOUNDARY_RE.search(desc)):
                errors.append(
                    "Model-invoked 'description' lacks a routing boundary: name the sibling to use instead "
                    "(e.g., 'For an existing prompt, use prompt-auditor.') or state a short exclusion ('not for ...')."
                )

        if "compatibility" in fm:
            compat = fm["compatibility"]
            if not compat:
                errors.append("Frontmatter 'compatibility' must be a non-empty string when present.")
            elif len(compat) > COMPATIBILITY_MAX_CHARS:
                errors.append(
                    f"Frontmatter 'compatibility' is {len(compat)} characters; the limit is {COMPATIBILITY_MAX_CHARS}."
                )

        if "license" in fm and not fm["license"]:
            errors.append("Frontmatter 'license' must be a non-empty string when present.")

        if "allowed-tools" in fm:
            allowed = fm["allowed-tools"]
            if not allowed:
                errors.append("Frontmatter 'allowed-tools' must be a non-empty space-separated string when present.")
            elif "," in allowed:
                warnings.append(
                    "Frontmatter 'allowed-tools' contains a comma; the open standard specifies a space-separated string."
                )

        if "metadata" in fm and not fm["metadata"]:
            errors.append("Frontmatter 'metadata' must contain at least one key: value pair when present.")

    if line_count > 60:
        warnings.append(
            f"SKILL.md is {line_count} lines (review budget default 25-60; this is not a semantic quality gate)."
        )

    _validate_pointers(skill_dir, text, errors)
    statuses: list[str] = []
    known_case_ids: set[str] = set()
    task_case_ids: set[str] = set()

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
            statuses.append(_validate_eval_root(trig_data, label, skill_dir, errors, warnings))
            cases = _validate_cases(trig_data, label, errors)
            positive = 0
            negative = 0
            for index, case in enumerate(cases):
                if isinstance(case.get("id"), str) and case["id"].strip():
                    known_case_ids.add(case["id"])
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
            statuses.append(_validate_eval_root(task_data, label, skill_dir, errors, warnings))
            for index, case in enumerate(_validate_cases(task_data, label, errors)):
                if isinstance(case.get("id"), str) and case["id"].strip():
                    known_case_ids.add(case["id"])
                    task_case_ids.add(case["id"])
                _require_prompt(case, label, index, errors)
                _validate_task_oracle(case, index, errors)
                _validate_deterministic_checks(case, index, skill_dir, errors)
            if "regression_sample" in task_data:
                sample = task_data["regression_sample"]
                if not _validate_string_list(sample):
                    errors.append(f"{label} field 'regression_sample' must be a non-empty list of task case ids.")
                else:
                    unknown = [cid for cid in sample if cid not in task_case_ids]
                    if unknown:
                        errors.append(
                            f"{label} 'regression_sample' references unknown task case id(s): {', '.join(unknown)}."
                        )

    _validate_provenance(
        skill_dir,
        text,
        tier,
        errors,
        warnings,
        known_case_ids if (trig_path.is_file() or task_path.is_file()) else None,
    )

    # Report what the eval files declare; disagreement is reported, never averaged.
    if not statuses:
        evaluation_status = "unexecuted_draft"
    elif len(set(statuses)) == 1:
        evaluation_status = statuses[0]
    else:
        evaluation_status = "mixed"
    return _result(skill_dir, tier, line_count, errors, warnings, evaluation_status)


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
            f"release_ready=null; evaluation_status={result['evaluation_status']}"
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
