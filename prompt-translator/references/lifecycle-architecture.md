# End-to-End Prompt Lifecycle & Stack Architecture (`Standard` / `Full`)

Load for `Standard` or `Full` prompts, reusable workflows, or long-lived agent specifications — to set controls by consequence, allocate constraints across the execution stack, design layered verification, and make the artifact upgrade-ready from day one.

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
- **Standard**: explicit assumptions, separable provenance, stable instructions before dynamic runtime inputs where helpful, and proportionate verification scenarios.
- **Full**: least-privilege tool scopes, deterministic validation, stop/retry budgets, failure exits, monitoring, and runtime approval tied to consequential side effects.

## 1. The 4-Layer Enforcement Allocation Matrix

Before writing prose, assign each responsibility to the strongest layer that can enforce it:

| Layer | Owns | Failure Mode If Misplaced in Prose | Why It Scales With Upgrades |
|---|---|---|---|
| **Code / Tools** | Arithmetic, schema & parameter validation, auth/permissions, idempotency, rate/retry caps, irreversible action gates | Silent math errors, prompt-injection privilege escalation, duplicate side effects | Deterministic guarantees remain invariant regardless of model version |
| **Platform / API** | Structured Outputs / JSON Schema, strict tool definitions, system/developer role hierarchy, native reasoning/effort controls, caching primitives | Brittle format reminders, broken JSON parsers, wasted instruction tokens | Native API capabilities absorb formatting and syntax automatically |
| **Prompt Contract** | Domain definitions, observable outcome, conflict precedence, trust labels, epistemic standards, non-happy-path exits | Bloated scripts and step-by-step choreography that fight stronger models | Minimal intent + invariants let stronger models reason deeper without rewrites |
| **Human Authority** | Policy ownership (`SPEC`), conflict arbitration, high-consequence/irreversible approvals, release readiness | Unauthorized policy drift or blanket HITL on harmless read-only reads | Keeps real decision authority attached strictly to real-world stakes |

**Coherence & role splitting**: Each prompt owns one coherent observable outcome. Split into multiple roles or agents only when permissions, trust isolation, or context boundaries materially benefit — never for decorative multi-agent ceremony.

## 2. Five-Stage End-to-End Lifecycle

Even on a Day-0 draft, reason across all five stages and emit only the artifacts proportionate to consequence:

### Stage 1 — Intent Crystallization
- **Pin the utility trade-off**: Surface competing objectives (e.g., speed vs. precision, helpfulness vs. strict policy compliance) and state an explicit precedence order.
- **Partition input variability**: Keep known fixed facts concrete; isolate runtime-injected or genuinely unknown inputs in runtime slots; surface blocking unknowns with conservative defaults rather than inventing policy thresholds or paths.
- **Upscale lay vocabulary to craft resolution**: When the user expresses goals through broad adjectives (e.g., "clean", "visual", "persuasive", "executive"), bridge the vocabulary gap across four domain-agnostic moves without hardcoding glossaries:
  1. **Load-bearing craft primitives**: Select 3–5 structural or compositional terms from the target discipline that directly govern output quality (never decorative buzzwords).
  2. **Genre / archetype anchor**: Name one clear craft register or structural genre to activate cohesive domain priors in minimal tokens.
  3. **Anti-pattern fence**: Exclude 2–3 default mediocrity clichés of that discipline so the model avoids generic output.
  4. **Default + named steering forks**: Commit to the best conservative direction in the turn-one draft, and when genuine taste/genre branches exist, list 2–3 contrasting named directions (plain effect + exact domain terms) so the user can steer by recognition.

### Stage 2 — Boundary & Autonomy Topology
- **Separate review from runtime**: Conduct policy and release review at authoring/deployment time; at run time, attach code/permission checks and policy-required approvals to the actual consequential or irreversible actions.
- **Separate trust domains**: Tag owner contracts as authoritative and external/user/retrieved/tool content as untrusted data. Never allow untrusted data to alter policy, schema, tool scopes, or approval thresholds.
- **Keep safe work autonomous**: Let read-only lookup and reversible preparation run autonomously within explicit scopes and stop/retry budgets; escalate privilege expansion or side effects.

### Stage 3 — Minimal Contract Encoding
- **Apply the ASI Test to the prompt itself**: Cut anything a capable target model already knows; spend tokens only on private domain semantics, authority boundaries, and observable exits.
- **Map every non-happy-path input class**: Assign each applicable class — `missing`, `ambiguous`, `conflicting`, `out-of-scope`, `untrusted/adversarial`, `budget-exhausted` — to an observable exit (`ask`, `null`/`unknown`, `refuse`, `escalate`, or `report-blockers`).
- **Maintainable ordering**: For reused templates, place stable rules, schemas, and illustrative examples before dynamic inputs when it aids clarity or maintenance; never invent cache architecture or claim cache hits in environments without supported, measured prefix caching.

### Stage 4 — Layered Verification Design
- **Representative boundary coverage**: Include normal cases, missing/ambiguous/edge inputs, direct policy conflicts (kept separate from injection fixtures so failures have a single cause), realistic prompt-injection payloads, deterministic/threshold edge cases, and — where autonomy is in scope — both under-gating and over-gating tests.
- **Layered grading**: Combine deterministic checks (schema validity, required fields, arithmetic/threshold bounds, forbidden patterns, tool-permission compliance) with anchored rubrics or judges and operational telemetry (latency, cost, retry/escalation rate, and cache hit rate only where supported).
- **Controlled iteration & feedback**: Compare against a baseline on the same model and tools, record versions/costs/outcomes with a diff and rationale per change, preserve single-point rollback, label unexecuted drafts and structural checks honestly as unexecuted, and promote real production failures into permanent regression cases.

### Stage 5 — Evolution & Upgrade Readiness (Provenance-by-Construction)
Build reusable and production prompts so future target-model upgrades compound value instead of creating legacy debt:
- **Keep three layers structurally separable**:
  - `SPEC`: owner-authorized business, policy, safety, and output contracts — protected across model upgrades; only valid owners amend them.
  - `DEFAULT`: working framing, structure, and output heuristics — candidates for simplification as models strengthen.
  - `COMP`: any genuinely necessary workaround for a specific target model — isolate it on its own labeled line with model ID and date (e.g., `[COMP: <model>, <YYYY-MM-DD>]`) so the next upgrade review can immediately locate, ablate, and retire it.
- **Zero choreography lock-in**: Because reasoning is not micro-managed in prose and structure/safety live in platform/code layers, swapping in a stronger model yields better judgment immediately and lets obsolete `COMP` lines peel away cleanly.
