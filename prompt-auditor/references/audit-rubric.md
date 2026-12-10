# Audit Evidence, Lifecycle & SOPs

Load for lifecycle entry criteria, classification boundaries, documented-behavior lookups, human-AI SOP audits, or regression and rollback planning.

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

In this rubric's confidence terms, `low` and `medium` evidence keeps a change at `unexecuted_candidate`, and `approved_removal` needs `high`.

## Classification Traps

- **Style or policy vs. old crutch**: Avoiding emojis or slang, required disclaimers, fixed counts, and brand tone may be active `SPEC` or an optional `DEFAULT`. Without provenance evidence they stay out of `COMP`.
- **Intentional tail anchor vs. `DUP`**: Deliberate repetition explains origin, not present need. Test its benefit.
- **Legacy `DEBT` vs. upgrade gain**: Missing failure exits, weak trust boundaries, and cache-hostile ordering are structural repairs; credit them to the repair, not to a model upgrade.
- **Silent conflict resolution**: Present a `CONFLICT` with its authority and evidence gap; never silently resolve or blend active rules.
- **Policy changes**: An authorized replacement can revoke or amend a `SPEC`; an ablation can only inform the request. Keep unaffected contracts and applicable safety or compliance requirements.
- **Static evidence limit**: A contradiction, omission, or risk shows a defect, not net harm. Absence of A/B results in the supplied context says nothing about whether testing happened elsewhere.
- **Brand/tone SPEC vs. hollow inflation vs. vague quality DEBT**: Concrete owner style rules (for example, no emojis, required footer, friendly register) stay protected as `SPEC` or `DEFAULT`; empty persona hype ("world-class genius!!!") is a present-need removal candidate with unknown origin; vague quality desires ("make slides beautiful and visual") are under-specified `DEBT` candidates for sharpening into observable domain craft primitives and anti-pattern exclusions, with any aesthetic fork left to the owner.

## Enforcement-Stack Migration Matrix

During a refactor or model/API upgrade, shrinking a prompt is not binary (keep prose vs. delete prose). Evaluate whether a surviving constraint should migrate to a stronger layer while keeping owner invariants intact:

| Prose Pattern Found | Diagnosis | Candidate Target Layer | Evidence Rule |
|---|---|---|---|
| Arithmetic, tax/limit checks, permission or approval gating in prose | `DEBT` (fragile enforcement) | **Code / Tools** (+ **Human Authority** for consequential approval) | Treat as structural repair; verify deterministic gate and fail-closed exit before relying on it |
| "Output valid JSON only", field-type nagging, manual tool-call formatting | `DEBT` / platform overlap | **Platform / API** (Structured Outputs, strict tool schemas, native roles) | State reliability/token gains as hypotheses until tested in the target runtime; keep a fallback where unsupported |
| Scripted step-by-step reasoning or emphatic shouting on native-reasoning models | Present-need candidate (origin stays unknown without history) | **Prompt Contract** (strip choreography; keep outcome & invariants) or native reasoning parameter | Docs give at most `medium` confidence (`unexecuted_candidate`); same-environment ablation reaches `high` |
| Vague qualitative adjectives ("beautiful, professional, visual") or hollow persona hype | `DEBT` (under-specified quality signal) or present-need noise (origin stays unknown) | **Prompt Contract** (sharpen into load-bearing domain craft primitives + anti-pattern exclusions, or prune hype) | Keep at `unexecuted_candidate` with single-point rollback; surface taste forks to the owner and never alter brand/tone `SPEC` |
| Owner business rules, policy thresholds, priority order, failure exits | `SPEC` (Irreducible Delta) | **Prompt Contract** (protected) | Only the valid owner or replacement policy amends or revokes |

## Documented Target-Model Behavior

Vendors publish what changed between generations, which makes primary vendor documentation the main medium-confidence source for an upgrade audit.

1. Prefer the target vendor's own primary domain: its current prompting guide, its model-specific page for the target model, and its migration guide. When a direct page fails or renders empty, search for `"<vendor> <model> prompting guide"` or `"<vendor> migration guide"` on the vendor's domain.
2. Verify that the page actually covers the target model; documentation often lags releases.
3. Tie each finding to a specific documented behavior (for example, internal reasoning removing the need for explicit chain-of-thought scripting) and cite the exact URL and date read.
4. Without web access or a verified primary guide, state that the claim rests on training knowledge that may be stale.

Documented behavior raises a present-need claim from `low` to `medium`. A same-environment ablation is still what reaches `high`.

## Reversible Evidence Protocol

1. **Predefine the contract**: Record active invariants, tags, the present-need hypothesis, risk, non-regression criteria, and the rollback unit. Low-risk removal still needs explicit pass criteria.
2. **Separate origin from need**: Use history to explain and classify a rule; use target-environment evidence to decide whether its procedure is still needed.
3. **Ablate in the target environment**: Compare with/without versions on the same model, tools, fixtures, and configuration. Cover representative normal cases, missing or edge inputs, and adversarial cases. Use the original failure when known; otherwise label synthetic risk cases as synthetic.
4. **Record evidence honestly**: Capture execution status, model and tool versions, observable outcomes, and relevant cost and latency. Keep user-supplied results, observed runs, and proposals distinct.
5. **Decide** with the lifecycle table above.
6. **Claim measured gains only**: Capability, reliability, cost, latency, or autonomy gains stay hypotheses until supported by old/new, schema, tool, or measurement evidence.

A compact audit record may include: `source`, `target_model`, `primary_tag`, `secondary_tags`, `active_invariants`, `origin_status`, `present_need`, `confidence`, `evidence_source`, `lifecycle`, `next_probe`, `rollback`, and `approver`.

## Runtime, Cache & Injection Caveats

Runtime mechanics evolve faster than governance rules; verify these against the actual execution environment before recommending structural changes.

- **Cache (conditional runtime optimization)**: Static-first ordering helps when the provider supports prefix caching and a stable static prefix is reused across calls. Keep dynamic suffixes stable where useful, and measure before claiming cache, cost, or latency gains.
- **Injection**: Delimiters and "treat this as data" rules clarify boundaries; the security boundary comes from source trust labels, least-privilege tools, allowlists, output validation, and failure exits matched to risk. Test real adversarial payloads where tools or sensitive data are involved.

## Human-AI SOPs

- Replace manual syntax and format checks with automated or schema checks where safe.
- Check that each human checkpoint has real decision authority and the evidence to use it.
- Remove a handoff only after confirming no downstream consumer depends on it. Align automation boundaries with risk, update stale roles, SLAs, and system references, and change one workflow step at a time.
