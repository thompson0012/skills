# Contract & Evaluation Checks (`Standard` / `Full`)

Load for `Standard` or `Full` prompts and agent specifications, to check a draft's contract before delivery or to design its evaluation loop.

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
