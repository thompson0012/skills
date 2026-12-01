# Contract & Evaluation Guide (`Standard` / `Full`)

Load this guide for `Standard` or `Full` prompt/agent specifications when verifying structural completeness or designing evaluation loops.

## Structural Contract Check
- **Clarity & Coherent Responsibility**: One prompt owns one coherent, observable outcome with explicit assumptions and clear conflict precedence; split roles only when responsibilities, permissions, or context isolation materially benefit.
- **Safe Boundaries & Fallbacks**: Treat external/untrusted inputs as data and give missing/out-of-scope cases explicit failure exits. Delimiters and data-only instructions are prompt-layer mitigations, not security boundaries; use least-privilege tool scopes, parameter validation, and actual side-effect controls. Authoring/deployment review covers policies and release readiness. Autonomy alone does not require per-action HITL; consequential or irreversible runtime actions require hard code/permission enforcement and human approval when policy or the authorized owner requires it.
- **Efficiency & Maintainability**: When stable and dynamic content coexist, default to a static prefix before dynamic context. Only claim prefix-caching benefits in supported environments and measure them. Offload deterministic checks (math, schema validation, formatting, permissions) to code/structured outputs; isolate and date model-specific patches (`COMP`) so future upgrades do not leave mystery rules behind.

## Evaluation & Iteration Loop
- **Representative Test Coverage**: Include normal cases, missing/edge inputs, policy/rule conflicts, and prompt-injection attempts—plus targeted regression cases whenever removing or changing a rule. Test both insufficient and excessive gating where autonomy is in scope.
- **Layered Grading**: Combine deterministic checks (schema, required fields, bounds, forbidden patterns) with anchored rubrics/judges and operational metrics (latency, cost, retry/escalation rate, and cache hit rate only when supported).
- **Controlled Change & Rollback**: Compare against a baseline, keep diff/rationale notes per change, and roll back isolated changes if regressions appear. For capability or procedure comparisons, use same-model, tool-equivalent no-skill baselines where feasible and record versions, costs, and outcomes. Do not describe unexecuted drafts or structural checks as behavioral evidence; feed real production failures back into tests.
