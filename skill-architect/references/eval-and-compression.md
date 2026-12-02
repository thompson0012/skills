# Evals, Runs & Upgrades

Load during verification, eval design, or a model upgrade. This file is the normative schema for `evals/` in this repository; `scripts/validate_skill.py` enforces its structural parts.

## Evidence Levels

| Claim | Established by | Field |
|---|---|---|
| Files are well-formed | `validate_skill.py` | `structural_ok` |
| Behavior was measured | a run record from `run_evals.py` | `evaluation_status: executed` + `latest_run` |
| Ready to release | the owner, reading run records against risk | outside the files; the validator always reports `release_ready: null` |

`evaluation_status` is `unexecuted_draft` or `executed`. `executed` requires `latest_run`, a path under `evals/runs/` that exists. A run record holds only for the `SKILL.md` hash, eval files, and model it records.

## Eval Files

Both files share the root `{"skill": "<name>", "evaluation_status": "...", "cases": [...]}`; case ids are unique.

**Trigger cases:** `id`, `prompt`, `expected_trigger` (bool). Optional: `expected_route` (a sibling skill name or `direct_execution`), `consult` (list of skill names), `type`, `rationale`. The runner scores routing against every sibling description in the repository.

**Task cases:** `id`, `prompt`, `critical_assertions`, `critical_failures` (non-empty string lists; legacy cases may use `expectations` alone). Optional:

- `history`: prior `{"role", "content"}` turns.
- `fixtures`: input the user supplies with the prompt. `{"files": [{"path", "content"}]}` entries reach the model as files; other keys reach it as JSON.
- `assets`: `[{"path": "evals/assets/<file>", "role": "input"}]`, relative to the skill root, with `ground_truth`.
- `tool_profile`: passed to the adapter; tools exist only if the adapter provides them.
- `deterministic_checks`: `[{"script": "scripts/<file>.py", "args": []}]`. The runner pipes the response to the script on stdin; exit 0 passes.
- `category`: use `capability_delta_<topic>` for cases the no-skill baseline is expected to fail.

Write assertions an observer can check in the response. Each critical failure names one concrete wrong output. Separate conflict fixtures from injection fixtures so a failure points at one cause.

## Provenance

`evals/provenance.json` lists every `## ` heading of `SKILL.md` exactly once:

```json
{"skill": "<name>", "classified_on": "YYYY-MM-DD", "classified_by": "<who or what, and on what evidence>",
 "sections": [{"heading": "<exact heading>", "class": "SPEC|DEFAULT|COMP",
               "basis": "<why this class>", "tuned_on_model": "unknown|<model id>",
               "evidence": "none executed|<run record path>"}]}
```

- **SPEC:** an authorized contract. Only its owner removes or amends it.
- **DEFAULT:** a working procedure. Measured contribution decides it.
- **COMP:** a workaround for a named model's failure; requires `tuned_on_model`. Unknown origin means DEFAULT.

Keep one class per section; split a section that mixes them.

## Runner

```sh
python skill-architect/scripts/run_evals.py <skill-dir> --adapter "<cmd>" --judge "<cmd>" \
  [--variants none,full,sections] [--evals task,trigger] [--cases id,...] [--repeat N] \
  [--jobs N] [--references inline|omit] [--model-label <id>] [--record-status] [--dry-run]
```

Variants: `none` (no skill), `full` (`SKILL.md` plus inlined references), `minus:<heading>` (one section removed), and `sections` (every `minus:` variant). `--dry-run` prints the plan and the call count without calling anything.

**Adapter protocol (`skill-eval/1`).** The runner starts the command without a shell and writes one JSON request to stdin:

```json
{"protocol": "skill-eval/1", "purpose": "task|trigger|judge", "case_id": "...", "variant": "...",
 "system": "<skill text, router prompt, judge prompt, or null>",
 "messages": [{"role": "user|assistant", "content": "..."}],
 "assets": ["/abs/path.png"], "tool_profile": null, "skill_dir": "/abs/skill or null"}
```

The command prints `{"text": "...", "model": "...", "usage": {...}, "notes": [...]}` or plain text, and exits non-zero on failure. `scripts/adapters/openai_chat.py` covers OpenAI-compatible endpoints and reads its key from `EVAL_API_KEY`. An agent CLI that can use the skill's scripts makes a better adapter for tool cases. Keep keys in the environment; the run record redacts secret-looking arguments.

**Judge.** It sees the case, the ground truth, the response, and the indexed oracle, never the variant name. A case passes when every assertion holds, no failure occurs, and every deterministic check exits 0. Use a judge model at least as strong as the model under test; when the two are the same model, say so when reporting results.

**Run record.** `evals/runs/<UTC time>-<model>.json` stores every sample, plus a summary:

- `skill_effect`: full minus none, per case. This is what the skill adds on this model.
- `section_contribution`: full minus each `minus:` variant, with the section's provenance class. `no_measured_contribution` means removing it changed no graded case in this run.
- `trigger`: routing passes and failed case ids.

## Upgrade Loop

1. On a new model, rerun with `--variants none,full,sections`, using the same eval files.
2. A DEFAULT or COMP section with `no_measured_contribution` is a removal candidate. The prompt-auditor skill's lifecycle states decide the next step: they set what coverage and predefined criteria removal needs, and whose approval.
3. A SPEC section goes to its owner whatever the run shows.
4. Remove one section, rerun, and keep single-section rollback. Turn each observed regression into a case.
5. When `skill_effect` shrinks on a case, the model has caught up there. Keep the case as a regression check and write a harder one.

## Compression Checklist

- **Router:** each lookalike request names its sibling owner.
- **One copy:** each detailed rule has one normative source; L2 summaries point to it.
- **Failure exits:** missing data, out-of-scope input, conflicts, and untrusted input have exits.
- **Code over prose:** fragile deterministic checks live in scripts. Mark judgment calls without an oracle as unchecked.
- **Bloat:** cut filler, duplicates, migration notes, and exceptions that only restate an eval failure. Keep active obligations.
