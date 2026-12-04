# Evals, Lifecycle & Compression

Load during verification, eval design, compression, or model-upgrade analysis. This file defines the standalone schema and lifecycle rules for skill evaluation.

## Evidence Levels

| Claim | Established by | Field |
|---|---|---|
| Files are well-formed | Structural check (external validator or manual checklist) | `structural_ok` |
| Behavior was measured | An executed run record from paired evaluation | `evaluation_status: executed` + `latest_run` |
| Ready to release | The owner, weighing run records against risk | Outside the files (`release_ready: null` in automated checks) |

`evaluation_status` is `unexecuted_draft` or `executed`. `executed` requires `latest_run`, an existing path under `evals/runs/`. Every run record holds strictly for the exact `SKILL.md` version, eval files, and target model recorded in it.

## Eval Schema

Both eval files share `{"skill": "<name>", "evaluation_status": "...", "cases": [...]}` with unique case ids.

**Trigger cases (`evals/trigger-evals.json`):** `id`, `prompt`, `expected_trigger` (boolean). Optional: `expected_route` (`direct_execution` or, only in multi-skill suite tests, a suite member), `type`, `rationale`. Standalone skills test `expected_trigger: true` vs `false` on intent boundaries without requiring sibling skills to be installed.

**Task cases (`evals/task-evals.json`):** `id`, `prompt`, `critical_assertions`, `critical_failures` (non-empty string lists). Optional:

- `history`: prior `{"role", "content"}` turns.
- `fixtures`: user-supplied inputs (`{"files": [{"path", "content"}]}` or JSON data).
- `assets`: `[{"path": "evals/assets/<file>", "role": "input"}]` relative to skill root, paired with `ground_truth`.
- `deterministic_checks`: `[{"script": "evals/checks/<file>.py", "args": []}]` for eval-time structural graders (never required by the skill at runtime).
- `category`: prefix `capability_delta_<topic>` for cases a no-skill baseline is expected to fail.

Write assertions observable directly in the response, and concrete failure modes for `critical_failures`. Keep policy-conflict fixtures separate from prompt-injection fixtures so failures have a single cause.

## Provenance Schema

`evals/provenance.json` classifies every `## ` heading in `SKILL.md` (outside fenced code blocks) exactly once:

```json
{"skill": "<name>", "classified_on": "YYYY-MM-DD", "classified_by": "<who/what and evidence basis>",
 "sections": [{"heading": "<exact heading>", "class": "SPEC|DEFAULT|COMP",
               "basis": "<why this class>", "tuned_on_model": "unknown|<model id>",
               "evidence": "none executed|<run record path>"}]}
```

- **SPEC**: owner-authorized contract or epistemic/safety invariant. Only the owner amends or removes it.
- **DEFAULT**: working procedure or output heuristic. Measured ablation contribution governs retention.
- **COMP**: workaround for a specific named model's failure; `tuned_on_model` cannot be `unknown`. Unknown origin is `DEFAULT`, never `COMP`.

Keep exactly one class per `## ` section; split any section that mixes `SPEC` and `DEFAULT` rules.

## Canonical Lifecycle States

Spell these four states verbatim when deciding whether to keep, repair, or retire a rule or section:

| State | Enter when | Next action |
|---|---|---|
| `unexecuted_candidate` | Proposed change has no covering behavioral run (static review or vendor docs only). | Propose the smallest discriminating with/without probe; do not claim safety. |
| `inconclusive+next_probe` | Runs exist, but coverage is insufficient (e.g., single sample, no predefined non-regression criteria, or normal cases only) or results are mixed. | Define non-regression criteria and the next discriminating probe (edge/adversarial cases or repeats). |
| `executed_retain_or_repair` | A run failed predefined criteria or regressed an active contract. | Retain or repair; roll back only the offending edit. |
| `approved_removal` | Predefined non-regression checks passed on target model, tools, and fixtures, with required authorization recorded. | Remove with single-point rollback. High-risk or irreversible removal always needs owner/safety approval. |

## Upgrade & Ablation Loop

An external eval harness compares three variant families on the same eval suite:
- `none`: baseline model with no skill loaded.
- `full`: `SKILL.md` plus referenced L3 files (`skill_effect` = `full` minus `none`).
- `minus:<heading>`: `SKILL.md` with one `## ` section removed (`section_contribution` = `full` minus `minus:<heading>`).

1. Rerun the exact same eval files on the new model.
2. A `DEFAULT` or `COMP` section with `no_measured_contribution` enters the lifecycle table above (`unexecuted_candidate` or `inconclusive+next_probe` until predefined non-regression criteria and edge/adversarial coverage pass).
3. A `SPEC` section always stays intact and routes to its owner regardless of measured delta.
4. Change one section per run with single-section rollback, and turn every observed regression into a permanent eval case.
5. When `skill_effect` shrinks on a case, the model has caught up: keep it as a regression guard and add a harder capability-delta case.

## Manual Structural Checklist (Shell-Free)

When operating without a shell or external validator, verify these items manually and report `structural_ok` as manually checked (unverified by script):
- Frontmatter contains valid `name` (kebab-case) and `description` (<= 1,024 chars, includes intent-based exclusions if model-invoked).
- Every `references/` pointer in `SKILL.md` exists and stays inside the skill directory; no runtime shell scripts or sibling-skill paths are required.
- `evals/provenance.json` matches every `## ` heading in `SKILL.md` 1-to-1, with no `COMP` entry having `tuned_on_model: "unknown"`.
- Eval JSON files have unique case ids, canonical `critical_assertions` + `critical_failures`, and `evaluation_status: "unexecuted_draft"` unless backed by an existing run record.
- No duplicate normative rules across L2 and L3, and no prose crutches that fail the ASI Test.
