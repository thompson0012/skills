# Evals, Lifecycle & Compression

Load during eval design, compression, or model-upgrade analysis. File schemas and field names live in `references/binding.md`.

## Eval Design

- **Capability-delta cases** are cases a no-skill baseline is expected to fail; they show what the skill adds. Pair them with restraint cases, where the skill must hold back.
- **Trigger cases** test the skill's own intent boundary with positive and lookalike prompts, so they pass with no sibling skill installed.
- Write critical assertions that can be observed directly in the response, and critical failures as concrete failure modes.
- Keep policy-conflict fixtures separate from prompt-injection fixtures, so each failure has a single cause.
- Turn every observed regression into a permanent case, and add it to the guards of the section responsible for it.

## Provenance Classes

Every section of `SKILL.md` has exactly one class; split any section that mixes classes.

- **SPEC**: owner-authorized contract or epistemic/safety invariant. Only the owner amends or removes it.
- **DEFAULT**: working procedure or output heuristic. Measured ablation contribution governs retention.
- **COMP**: workaround for a specific named model's failure, with that model recorded. Unknown origin is `DEFAULT`, never `COMP`.

Each entry also records why the section was built, the eval cases it guards, and the condition that retires it. A `DEFAULT` or `COMP` section without guard cases has no attributable evidence, so write its guards before judging it.

<!-- standard:lifecycle-states v1 -->
## Lifecycle States

| State | Enter when | Then |
|---|---|---|
| `unexecuted_candidate` | A change is proposed and no behavioral run covers it. Changes backed only by static review or documented vendor behavior stay here. | Propose the smallest discriminating with/without probe. Describe the change as a candidate, not as safe. |
| `inconclusive+next_probe` | Runs exist but coverage is insufficient (for example, no predefined non-regression criteria, normal cases only, or too few samples for the risk) or results are mixed. | Define any missing non-regression criteria, name the smallest probe that would decide it (edge or adversarial cases, or repeats), and set a review trigger. |
| `executed_retain_or_repair` | A run failed a predefined criterion or regressed an active contract. | Retain or repair the item. Roll back only the offending edit and keep independent edits that passed. |
| `approved_removal` | Predefined non-regression checks passed on the target model, tools, and fixtures, and any required authorization is recorded. | Remove with single-point rollback. High-risk or irreversible removal always needs the valid owner or safety gate. |

Spell the four states exactly as written so records stay comparable across runs and skills.
<!-- /standard:lifecycle-states -->

## Upgrade & Ablation Loop

An external eval harness compares three variant families on the same eval suite:

- `none`: the model with no skill loaded.
- `full`: `SKILL.md` plus its L3 files (`skill_effect` = `full` minus `none`).
- `minus:<heading>`: `SKILL.md` with one section removed (`section_contribution` = `full` minus `minus:<heading>`). A guarded run scores each `minus:` variant on that section's guard cases plus the suite's regression sample instead of on every case.

1. Rerun the exact same eval files on the new model. A run record holds only for the `SKILL.md` version, eval files, and target model recorded in it.
2. A `DEFAULT` or `COMP` section with `no_measured_contribution` on its guard cases becomes a removal candidate and enters the lifecycle table above: `unexecuted_candidate` or `inconclusive+next_probe` until predefined non-regression criteria and edge/adversarial coverage pass. Its retirement condition names what `approved_removal` requires.
3. A `SPEC` section always stays intact and routes to its owner regardless of measured delta.
4. Change one section per run with single-section rollback.
5. When `skill_effect` shrinks on a case, the model has caught up: keep the case as a regression guard and add a harder capability-delta case.
