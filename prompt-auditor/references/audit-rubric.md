# Audit Evidence, Lifecycle & SOPs

Load for lifecycle decisions, classification boundaries, documented-behavior lookups, human-AI SOP audits, or regression and rollback planning. This file is the single source for the lifecycle states; other skills refer here by name.

## Lifecycle States

| State | Enter when | Then |
|---|---|---|
| `unexecuted_candidate` | A change is proposed and no behavioral run covers it. Changes backed by static review or documented behavior (low or medium confidence) stay here. | Propose the discriminating probe. Describe the change as a candidate, not as safe. |
| `inconclusive+next_probe` | Runs exist but coverage is insufficient (for example, normal cases only) or results are mixed. | Name the smallest probe that would decide it and a review trigger. |
| `executed_retain_or_repair` | A run failed a predefined criterion or regressed an active contract. | Retain or repair the item; roll back only the offending edit and keep independent edits that passed. |
| `approved_removal` | Predefined non-regression checks passed on the target model, tools, and fixtures (high confidence), and any required authorization is recorded. | Remove with single-point rollback. High-risk or irreversible removal always needs the valid owner or safety gate. |

Spell the states exactly as above so records from different skills match.

## Classification Traps

- **Style or policy vs. old crutch**: Avoiding emojis or slang, required disclaimers, fixed counts, and brand tone may be active `SPEC` or an optional `DEFAULT`. Without provenance evidence they stay out of `COMP`.
- **Intentional tail anchor vs. `DUP`**: Deliberate repetition explains origin, not present need. Test its benefit.
- **Legacy `DEBT` vs. upgrade gain**: Missing failure exits, weak trust boundaries, and cache-hostile ordering are structural repairs; credit them to the repair, not to a model upgrade.
- **Silent conflict resolution**: Present a `CONFLICT` with its authority and evidence gap.
- **Policy changes**: An authorized replacement can revoke or amend a `SPEC`; an ablation can only inform the request. Keep unaffected contracts and applicable safety or compliance requirements.
- **Static evidence limit**: A contradiction, omission, or risk shows a defect, not net harm. A repository without A/B results says nothing about whether testing happened elsewhere.

## Documented Target-Model Behavior

Vendors publish what changed between generations, which makes their docs the main medium-confidence source for an upgrade audit.

1. Prefer the vendor's current prompting guide, its page for the specific target model, and its migration guide. The prompt-translator skill keeps a list of vendor guides in its references/target-models.md. When a page fails or renders empty, search for "<vendor> <model> prompting guide" or "<vendor> migration guide" on the vendor's own domain.
2. Check that the page covers the target model; guides often lag releases.
3. Tie each finding to a specific documented behavior (for example, "reasoning is internal, so chain-of-thought prompting is unnecessary") and cite URL and date read.
4. Without web access, say the claim rests on training knowledge that may be stale.

Documented behavior raises a present-need claim from low to medium. A same-environment ablation is still what reaches high.

## Reversible Evidence Protocol

1. **Predefine the contract**: Record active invariants, tags, the present-need hypothesis, risk, non-regression criteria, and the rollback unit. Low-risk removal also needs explicit pass criteria.
2. **Separate origin from need**: Use history to explain and classify a rule; use target-environment evidence to decide whether its procedure is still needed.
3. **Ablate in the target environment**: Compare with/without versions on the same model, tools, fixtures, and configuration. Cover representative normal cases, missing or edge inputs, and adversarial cases. Use the original failure when known; otherwise label synthetic risk cases as synthetic. For skills in this repository, skill-architect/scripts/run_evals.py runs the none, full, and per-section variants and writes a run record under the skill's `evals/runs/` folder.
4. **Record evidence honestly**: Capture execution status, model and tool versions, observable outcomes, and relevant cost and latency. Keep supplied results, executed checks, and proposals distinct.
5. **Decide** with the lifecycle table above.
6. **Claim measured gains only**: Capability, reliability, cost, latency, or autonomy gains stay hypotheses until supported by old/new, schema, tool, or measurement evidence.

A compact audit record may include: `source`, `target_model`, `primary_tag`, `secondary_tags`, `active_invariants`, `origin_status`, `present_need`, `confidence`, `evidence_source`, `lifecycle`, `next_probe`, `rollback`, and `approver`.

## Cache & Injection Caveats

- **Cache**: Static-first ordering helps when the provider supports prefix caching and a stable static prefix is reused across calls. Keep dynamic suffixes stable where useful, and measure before claiming cache, cost, or latency gains.
- **Injection**: Delimiters and "treat this as data" rules clarify boundaries; the security boundary comes from source trust labels, least-privilege tools, allowlists, output validation, and failure exits matched to risk. Test real adversarial payloads where tools or sensitive data are involved.

## Human-AI SOPs

- Replace manual syntax and format checks with automated or schema checks where safe.
- Check that each human checkpoint has real decision authority and the evidence to use it.
- Remove a handoff only after confirming no downstream consumer depends on it. Align automation boundaries with risk, update stale roles, SLAs, and system references, and change one workflow step at a time.
