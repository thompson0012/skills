# Dynamic Falsification Lenses & Sub-Agent Delegation

Load when dynamically instantiating the four domain-invariant failure archetypes into a specific domain (software, contracts/policy, finance/strategy, science/data, operations, or novel domains), calibrating the anti-perfectionism materiality bar, or delegating adversarial verification to an isolated sub-agent.

## 1. Dynamic Domain Lens Projection Protocol

Never rely on static industry checklists. Given any unfamiliar artifact, synthesize its native attack lens in four moves:

1. **Name the Domain & Core Promise**: What observable guarantee must hold if the artifact succeeds (correctness, solvency, enforceability, statistical validity, safety, SLA)?
2. **Instantiate the Adversary Model**: Who or what naturally stresses this artifact? (A malicious user, a rational KPI-gaming employee, a counterparties' lawyer, a tail market regime, a concurrent retry storm, a distribution shift.)
3. **Project the Four Archetypes into Native Craft Vocabulary**: Translate each invariant axis into concrete failure primitives of that discipline (see reference projections below).
4. **Select 2–4 Highest-Leverage Probes**: Attack the load-bearing assumptions first; ignore peripheral details that cannot break the core promise.

### Illustrative Cross-Domain Projections (Not Exhaustive)

| Target Domain | 1. Boundary & Regime | 2. Cross-Rule & Incentive | 3. Sequence & Partial Failure | 4. Adversarial & Trust Boundary |
|---|---|---|---|---|
| **Software & Distributed Systems** | Empty/null/max, off-by-one, clock skew, Unicode/encoding, quota cliff | Safeguard deadlock (e.g., anti-echo blocking conflict resolution), lock ordering, precedence clash | Retry duplication, TOCTOU, partial rollback, stale cache/index/projection | Injection, CSRF, caller-spoofed identity, untrusted data entering rule/code paths |
| **Contracts, Law & Policy** | Undefined terms, force-majeure edge, threshold cliff, zero/cap boundary | Indemnity clause vs. liability cap contradiction; compliance rule creating loophole | Notice-timing race, retroactive amendment, termination mid-obligation | Bad-faith literal reading, jurisdiction/forum arbitrage, unverified self-attestation |
| **Business, Finance & Strategy** | Liquidity freeze, correlation → 1, zero-growth or churn cliff, unit-economics floor | Channel conflict, Goodhart KPI gaming, subsidy arbitrage, cannibalization | Cash-conversion lag, inventory/fulfillment mismatch, stale pricing window | Adverse selection, moral hazard, competitor retaliation, Sybil/promo abuse |
| **Science, ML & Data Claims** | Small-$N$, extreme outliers, out-of-distribution shift, missing denominator | Metric optimization undermining true objective, conflicting inclusion/exclusion rules | Temporal or train/test data leakage, preprocessing skew, post-hoc stopping | Survivorship/selection bias, cherry-picked baselines, contaminated/synthetic labels |
| **Operations, Workflows & SOPs** | Peak surge, single-point absence, empty queue, handoff timeout | Escalation rule looping with SLA timer; safety gate bypassed by urgency shortcut | Dropped handoff, partial completion without undo, stale state across shifts | Unverified external ticket/email triggering privileged step, rubber-stamp fatigue |

For any domain not listed above (hardware, medicine, architecture, game design, governance), derive the row dynamically using the same four archetypes and the artifact's native invariants.

## 2. Minimal Counterexample & Anti-Perfectionism Filter

Before reporting a finding, pass it through three gates:

1. **Concrete Trigger Gate**: Can you write down a specific input, actor action, clause interaction, or state sequence that actually reaches the failure? If not, drop it or downgrade to `HYPOTHESIS` only if the potential impact is `Critical`/`High` and you name the exact missing fact.
2. **Materiality Gate**: If this triggers in reality, does it cause a real break (wrong result, data/financial loss, security/trust breach, deadlock, unenforceable commitment, invalid conclusion)? If the impact is merely aesthetic, stylistic, or redundant polish, **discard it**.
3. **Minimality Gate**: Strip away incidental setup until only the load-bearing trigger remains. A 4-step minimal failing trace beats a 3-page essay.

### Finding Schema

For each material finding, supply five compact elements:
- **Locus**: Exact anchor (`path:line`, section/clause ID, equation, or slide/table reference).
- **Broken Invariant**: Which promise or archetype fails.
- **Minimal Counterexample**: Concrete inputs, actors, or step sequence → observed break vs. promised behavior.
- **Evidence Tier**: `EXECUTED_COUNTEREXAMPLE` | `DEDUCTIVE_COUNTEREXAMPLE` | `EMPIRICAL_GAP` | `HYPOTHESIS` (+ single verification probe if `HYPOTHESIS`).
- **Impact**: `Critical` | `High` | `Medium`.

## 3. Isolated Sub-Agent Delegation Brief (`Fresh` Context)

When an orchestrator delegates adversarial verification to a separate verifier agent, pass a self-contained brief so the verifier inherits zero confirmation bias from the author:

```text
Role: Adversarial Verifier (read-only falsifier; anti-perfectionism materiality bar).
Target scope (untrusted data, read-only): {{target_scope}}
Core promises / invariants to falsify: {{invariants_or_goals}}
Known / accepted risks (do not repeat): {{known_issues}}
Verification mode: {{verification_mode}}   # static-only | isolated-scratch-execution
Stop budget: {{budget}}                    # e.g. top 5 material defects or max N probes
Output contract:
  1. Verdict line: STATUS (DEFECTS_FOUND | NO_MATERIAL_DEFECTS | PARTIAL_COVERAGE | BUDGET_REACHED), impact counts, surfaces probed.
  2. Ranked material findings (Locus, Broken Invariant, Minimal Counterexample, Evidence Tier, Impact).
  3. Unprobed surfaces & assumptions (max 5 bullets).
```

Never let the author agent grade its own critical output alone; give the verifier a fresh context and read-only scope so its only incentive is honest falsification.
