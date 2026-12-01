# Evaluation, Compression & Lifecycle Guide

Load during structural verification, behavioral evaluation, or iterative pruning.

## Honest Evidence States

`structural_ok` only means files and declared structural fields passed deterministic checks. It does not establish `release_ready` or runtime safety. Without executed behavioral evidence, use `evaluation_status: unexecuted_draft` and `release_ready: null`.

A release claim requires risk-proportionate evidence:

1. **Trigger evaluation**: Report model/tool versions, sample sizes, distinct positive/negative slices, observed results, and adjacent-owner cases. Small fixed suites cannot support universal 95%/0% claims.
2. **Paired execution evaluation**: Compare no-skill vs skill-enabled under the same model and tools with complete fixtures, observable critical assertions/failures, costs, and results. Claim only measured capability, reliability, or cost effects; label unmeasured benefits `hypothesis`.
3. **Risk coverage**: Include normal, missing/edge, conflict, and untrusted-input cases when relevant. Separate conflict-only from injection-only fixtures so failures are attributable. All critical cases need explicit non-regression criteria.
4. **Light proportionality**: Reproducible manual or transient smoke evidence can support a light release state; persistent dual-file evals are optional. No evidence remains `unexecuted_draft`.

Authoring-time release gates do not become runtime eval-file checks or automatic HITL on every invocation. Runtime controls follow actual side effects and policy.

## SPEC / COMP Lifecycle

Active `SPEC` is determined by authorized business, policy, permission, safety, or data contracts. Model capability evidence can propose an owner review but cannot self-authorize its removal. Unknown-origin rules must first be classified as `SPEC`, procedural default, or hypothesis; fixed or old does not mean `COMP`.

For procedural/COMP candidates:

1. Record history when available, but do not require it to run an ablation.
2. Define active-contract invariants and non-regression criteria; include normal, edge, relevant injection, and original or synthetic failure cases.
3. Run paired with/without experiments on the current/target model and tools. Low-risk changes still need non-regression criteria; high-risk or irreversible removal requires an authorized owner/safety gate.
4. Use explicit lifecycle states:
   - `unexecuted_candidate`: evidence not run or environment insufficient; no safe-removal claim.
   - `inconclusive`: mixed/uncertain result; record `next_probe` or review trigger.
   - `executed-retain-or-repair`: ablation failed or active contracts regressed; retain or repair only the offending item.
   - `approved_removal`: executed evidence supports removal and any required authorization is recorded; retain single-point rollback.
5. Upgrade mode must inspect capability opportunities but need not invent a new-capability gain. A quality refactor or pure retirement may establish only non-regression plus measured cost/autonomy effects.

## Compression & Iteration Checklist

- **Router**: Are adjacent owners and mixed-request primary ownership unambiguous?
- **SSOT**: Does each detailed rule have one normative source? L2 summaries must not create competing policy copies.
- **Failure exits**: Are material missing-data, out-of-scope, conflict, and untrusted-input cases handled without enumerating every imaginable branch?
- **Determinism**: Should a fragile prose check move to code? If no deterministic oracle exists, mark the residual judgment/unchecked control.
- **Bloat**: Remove filler and duplicated detail, not active obligations or necessary safety summaries.
- **Attribution**: Use one-variable iteration when measuring causality; batch independent mechanical repairs when helpful. Roll back isolated regressions and promote observed failures into regression cases.
