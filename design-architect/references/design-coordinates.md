# Design Coordinates, Cross-Domain Projections & Handoff

Load on demand when calibrating a 2×2 design posture, projecting the four-layer pace-layered stack into a specific craft, refactoring recurring patch clusters into orthogonal concepts, or formatting a decision record.

## 1. Regime Calibration Matrix (2×2 Certainty × Irreversibility)

| Regime | Quadrant | Lock Now | Keep Disposable / Deferred | Primary Anti-Pattern |
|---|---|---|---|---|
| **Probe-First** | Low certainty × Reversible | Hypothesis statement, 1–3 kill criteria, throwaway boundary | Schemas, multi-layer taxonomies, scaling infra, heavy governance | Premature ontologization locking wrong guesses into rigid structure |
| **Containment-First Probe** | Low certainty × High irreversibility | Hard safety, privacy, custody, or liability perimeter + compact falsification contract | Product workflow, domain taxonomy, non-perimeter data schemas, scaling infra | Dropping containment for speed, OR over-formalizing an unvalidated 0→1 domain |
| **Minimal-Invariant** | Known tension × Bounded reversible risk | 3–5 load-bearing invariants, core entities, one-way-door interfaces | Internal module layout, vendor bindings, speculative edge-case tuning | Architecture theater or mixing reversible details into core contracts |
| **Axiomatic / High-Assurance** | Known tension × High irreversibility / Adversarial | Orthogonal state axes, algebraic relation axioms, lawful enforcement boundaries, rollback/erasure semantics | Swappable vendor adapters and non-binding presentation formats | Relying on informal convention for high-consequence invariants, or patching around broken abstractions |

## 2. Cross-Domain Four-Layer Projection Matrix

Translate the four pace-layered strata into the target discipline's native primitives rather than smuggling software vocabulary:

| Target Domain | L1 Truth & Problem Frame | L2 Minimal Orthogonal Ontology | L3 Lawful Enforcement & Swappable Binding | L4 Reality Interface & Evolution |
|---|---|---|---|---|
| **Software & AI Systems** | Competency questions, SLA/latency/safety tensions, failure modes | Entities, orthogonal verification/lifecycle states, causal & conflict edges, immutable history | Deterministic code/schema/sandbox controls, runtime permission gates; swappable models/stores | Telemetry, golden eval sets, empirical grounding anchors, blast-radius alerts |
| **Data & Schemas** | Point-in-time queries, ownership, lineage, retention & deletion duties | Identity vs. alias vs. merge, bitemporal axes (`valid` × `tx`), cardinality & disjointness | Primary/unique/check constraints, append-only triggers, erasure ledger; swappable engine | Drift checks, migration tests, provenance coverage, orphan/stale metrics |
| **Products & UX Mechanisms** | Core job-to-be-done, habit/friction bottlenecks, adoption cliff | User roles, core objects, reversible vs. destructive actions, feedback loops | Safe defaults, undo or confirmation gates on destructive acts, progressive disclosure | Activation/retention cohorts, false-positive annoyance rate, abandonment probes |
| **Business, Finance & Incentives** | Unit economics, liquidity floor, aligned vs. conflicting actor goals | Value units, realization/vesting states, risk-bearing parties, liability bounds | Deterministic escrow/caps, incentive equilibrium alignment, binding commercial terms; swappable rails | Cash-conversion lag, arbitrage/churn alerts, cohort LTV vs. acquisition cost |
| **Contracts, Policy & Operations** | Enforceable commitments, liability allocation, exception escalation | Defined terms, obligation states, clause precedence hierarchy, authority scopes | Binding legal covenants with adjudication/remedies, dual-control approvals, SLA timers, audit logs | Dispute rate, exception-override frequency, compliance audit probes, sunset clauses |

For novel domains (hardware, medicine, governance, game design), derive the row dynamically from the domain's irreducible entities, orthogonal state dimensions, lawful enforcement mechanisms, and empirical failure signals.

## 3. Patch vs. Dissolve Diagnostics

When stress-testing hits repeated counterexamples in the same region, check whether an ontology refactor dissolves the entire defect class:

| Recurring Patch Smell | Root Conceptual Conflation | Orthogonal Refactor (Dissolve) |
|---|---|---|
| Adding guards so an operational transition overwrites whether a record was approved, verified, or legally eligible | Single-axis status enum mixing independent dimensions | Split into orthogonal state axes (e.g., `standing` × `operational_lifecycle`) |
| Growing `if/else` precedence exceptions for global vs. local vs. temporary rules | Flat namespace without explicit scope hierarchy | Model a scoped context lattice with explicit precedence and non-destructive read-time override |
| Layering ad-hoc filters to stop external untrusted inputs from triggering privileged actions | Mixing untrusted payload and trusted instructions in one plane | Separate `provenance / trust_tier` from executable authorization; isolate untrusted payloads by structure |
| Manual reminders to revisit downstream commitments whenever upstream facts change | Implicit undocumented dependencies | Model explicit dependency edges and empirical grounding anchors to propagate invalidation automatically |
| Complex manual clawback enforcement after payouts go wrong | Reward release tied to a reversible preliminary event | Bind reward state transitions to irreversible value realization (vesting, milestone, or settlement state) |

## 4. Compact Decision Record & Provisional Handoff Skeleton

Optional compact layout when rendering Containment-First, Minimal-Invariant, or Axiomatic decision records (trim to Hypothesis + Containment Perimeter + Falsification Contract + Kill Probes for Containment-First; omit for pure Probe-First):

```text
## 1. Regime, Status & Doors
- Regime: Probe-First | Containment-First Probe | Minimal-Invariant | Axiomatic
- Draft Status: Provisional (blocking doors pending) | Ready for Independent Falsification
- One-Way Doors: [CONFIRMED LOCK] ... | [PENDING OWNER LOCK — provisional default: ...]
- Two-Way Doors (deferred / swappable): ...

## 2. Core Problem & Minimal Ontology
- Core tension & Competency Questions: ...
- Irreducible entities, orthogonal state axes & translation boundaries (if brownfield): ...
- Load-bearing invariants & relation axioms: ...

## 3. Contrasted Alternatives
- Option A vs. Option B: what each gains, sacrifices, friction cost, and where it breaks.

## 4. Lawful Enforcement & Swappable Bindings
- Invariant -> Enforcer (Deterministic Control | Governance / Legal Enforcement | Incentive Equilibrium | Informal Convention)
- Swappable implementation bindings: ...

## 5. Epistemic Ledger
- Confirmed: ...
- Assumed (validation probe): ...
- Unknown (blocking vs. non-blocking): ...
- Deductive vs. Empirical Gaps: ...

## 6. Falsification Contract
- Core promises to falsify (safety/correctness AND utility/low-friction): ...
- Trust boundaries & realistic adversaries / stressors: ...
- Known / accepted trade-offs (do not nitpick): ...
- Empirical exit triggers (what real-world evidence invalidates this design): ...
```
