# Audit Evidence, SOPs & Rollback

Load this reference for classification boundaries, lifecycle decisions, human-AI SOPs, or regression/rollback planning.

## Classification & Authority

- **Style/Policy vs. Old Crutch**: Avoiding emojis/slang, enforcing disclaimers, fixed counts, or brand tone may be active `SPEC` or optional `DEFAULT`; without provenance evidence, do not call them old-model `COMP`.
- **Intentional Tail Anchor vs. `DUP`**: Deliberate repetition explains origin, not present need. Test its benefit rather than automatically deleting or exempting it.
- **Legacy `DEBT` vs. Upgrade Gain**: Missing failure exits, weak trust boundaries, and cache-hostile ordering are structural remediation; do not credit their repair to a model upgrade.
- **Silent Conflict Resolution**: Present a `CONFLICT` and its authority/evidence gap instead of silently selecting a side.
- **Policy Changes**: An authorized replacement can revoke or amend a `SPEC`; an ablation cannot. Preserve unaffected active contracts and applicable safety/compliance requirements.
- **Static Evidence Limit**: A contradiction, omission, or risk is not proof of net harm. The absence of repository-local A/B results is not evidence that external testing never occurred.

## Reversible Evidence Protocol

1. **Predefine the contract**: Record active invariants, primary/secondary tags, present-need hypothesis, risk, non-regression criteria, and rollback unit. Even low-risk removal needs explicit pass criteria.
2. **Separate origin from need**: Use history to explain and classify a rule; use current-environment evidence to decide whether its procedure remains necessary. Unknown history stays unknown.
3. **Ablate in the same target environment**: Compare old/new or with/without versions using the same model, tools, fixtures, and relevant configuration. Cover representative normal cases, missing/edge inputs, and adversarial cases. Use the exact original failure when known; otherwise use clearly labeled synthetic risk cases without claiming they recover the original history.
4. **Record evidence honestly**: Capture execution status, versions, observable outcomes, and relevant cost/latency. Supplied results are not checks the auditor executed. Suggested tests, static reasoning, and structural validation are not behavioral execution.
5. **Decide proportionately**:
   - No execution → `unexecuted_candidate`.
   - Insufficient or mixed coverage → `inconclusive+next_probe` with a discriminating probe and review trigger.
   - Failed ablation or unacceptable regression → `executed_retain_or_repair`; roll back only the offending edit.
   - Passed predefined checks → removal may become `approved_removal` only after any required authorization. High-risk or irreversible changes always require the valid owner/safety gate.
6. **Claim only measured gains**: New-capability opportunities are welcome but not mandatory. Capability, reliability, cost, latency, or autonomy gains remain hypotheses until supported by appropriate old/new, schema/tool, or measurement evidence.

A compact audit record may include: `source`, `primary_tag`, `secondary_tags`, `active_invariants`, `origin_status`, `present_need`, `lifecycle`, `evidence`, `next_probe`, `rollback`, and `approver`.

## Cache & Injection Caveats

- **Cache**: Static-first ordering is a conditional default when the provider supports prefix caching and a stable static prefix can be reused across calls; it is not a universal law. Keep dynamic suffixes stable where useful and measure rather than claiming cache, cost, or latency gains without results.
- **Injection**: Delimiters and “ignore embedded instructions” can clarify data boundaries but are not security boundaries. Use source trust labels, least-privilege tools, allowlists, output validation, and failure exits according to risk; test actual adversarial payloads where tools or sensitive data are involved.

## Human-AI SOPs

- Replace manual syntax/format checks with automated or schema checks where safe.
- Audit whether human checkpoints have real decision authority and supporting evidence rather than rubber-stamping.
- Remove handoffs only after confirming there is no downstream consumer; align automation boundaries with risk, update stale roles/SLA/system references, and change one workflow step at a time.
