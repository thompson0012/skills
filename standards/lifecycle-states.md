# Shared standard: lifecycle states

This is the canonical copy. Each skill that uses these states embeds the block below verbatim, so the skill still works when copied alone. To change the standard, edit the block here, raise the version in its opening marker, and copy the whole block into every skill that embeds it. `tests/test_skill_contracts.py` fails until every copy matches this one.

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
