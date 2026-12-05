# Contract & Evaluation Checks (`Standard` / `Full`)

Load for `Standard` or `Full` prompts and agent specifications, to set controls by consequence, check a draft's contract before delivery, or design its evaluation loop.

<!-- standard:risk-tiers v1 -->
## Risk Tiers (`Light / Standard / Full`)

Scale controls to real-world consequences, independent of drafting complexity, reuse, or autonomy; the highest applicable consequence sets the tier.

| Tier | Consequence criteria | Control posture |
|---|---|---|
| **Light** | Low-stakes, local, reversible, narrow; no consequential external side effects. | Fast path with proportionate smoke checks; no artificial ceremony or quotas. |
| **Standard** | Multi-step business, team, or external-data workflows with bounded, human-reviewed failures. | Explicit assumptions, stable contracts, and representative normal, edge, and adversarial checks. |
| **Full** | High-impact, regulated, privileged, financial, PII, destructive, or irreversible effects. | Least-privilege scopes, deterministic code or permission controls at execution boundaries, and policy- or owner-required approval tied to the actual side effect. |

Untrusted input is orthogonal to tier: isolate it strictly as data at every tier. Runtime approval gates attach to consequential or irreversible side effects, never to harmless read-only inspection solely because input is untrusted or the agent is autonomous. When a `Full` control has no deterministic executor available at run time, record it as unverified and fail closed before side effects.
<!-- /standard:risk-tiers -->

### Prompt Packaging by Tier

- **Light**: a crisp, ready-to-use prompt with clear unknown handling and no unnecessary multi-section ceremony.
- **Standard**: explicit assumptions, stable instructions separated from dynamic runtime inputs, and proportionate verification scenarios.
- **Full**: least-privilege tool scopes, parameter validation, stop and retry budgets, failure exits, monitoring, and runtime approval tied to consequential side effects.

## Contract Check

- **One coherent outcome**: Each prompt owns one observable outcome with explicit assumptions and conflict precedence. Split roles only when responsibilities, permissions, or context isolation materially benefit.
- **An exit for every input class**: Missing, ambiguous, out-of-scope, and untrusted inputs each map to a named behavior: ask, mark unknown or null, refuse, or escalate.
- **Controls where they are enforced**: Review policies and release readiness at authoring and deployment time. At run time, gate the actions themselves: consequential or irreversible effects pass through code or permission controls and the approvals that policy or the authorized owner requires.
- **Deterministic work in code**: Math, schema validation, formatting, and permission checks belong in code or structured outputs; the prompt keeps the judgment.
- **Dated patches**: Put each model-specific workaround (`COMP`) on its own labeled line with the model and date it was tuned on, so the next upgrade audit can find and retest it.

## Evaluation Loop

- **Representative coverage**: Include normal cases, missing or edge inputs, policy or rule conflicts, and prompt-injection attempts, plus targeted regression cases whenever a rule changes. Where autonomy is in scope, test both too little and too much gating.
- **Layered grading**: Combine deterministic checks (schema, required fields, bounds, forbidden patterns) with anchored rubrics or judges and operational metrics (latency, cost, retry and escalation rate, and cache hit rate where caching is supported).
- **Controlled change and rollback**: Compare against a baseline on the same model and tools, record versions, costs, and outcomes, keep a diff and rationale per change, and roll back isolated regressions. Label unexecuted drafts and structural checks as unexecuted, and feed real production failures back into the tests.
