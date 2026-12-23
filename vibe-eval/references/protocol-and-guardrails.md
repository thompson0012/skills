# Examiner-Student Protocol, 6-Slot Blueprints & Co-Evolution Guardrails

Load on demand when generating a fresh evaluation suite, running an interactive stateful black-box session, grading Student responses against construct-first ground truths, or evolving curriculum tiers and anti-gaming quarantines.

## 1. Six-Slot Dynamic Blueprint Architecture (+ 20% Private Anchor)

A complete evaluation draws **6 orthogonal dynamic slots** (limiting code/UI rendering carriers to at most 2 slots) plus **1 private calibration anchor**:

| Slot | Archetype | Mandatory Anti-Blind-Spot Structure | Primary Dimensions |
|---|---|---|---|
| **Slot 1** | **Bidirectional Spatial-Physical Coupling** | **60% Non-Code Spatial Carrier** (chirality/occlusion tables, Cartesian torque blueprints, orthographic projection audits) vs. **40% Minimal Monochrome Wireframe Vector** (explicit red contact-node markers, zero decorative gradients). Structured as `L1 -> L2 -> L3`. | `Q2.1`, `Q2.2`, `Q2.4`, `Q3.1` |
| **Slot 2** | **Blind Verifiable Interactive Micro-System** | One-shot interactive simulation of an unfamiliar physical/algorithmic phenomenon requiring **live numerical invariant self-monitoring** (e.g., momentum/energy drift `Delta E`, queue conservation) + one-click extreme boundary stress button. Optional Round 2 unhinted self-critique. | `Q1.4`, `Q2.3`, `Q3.1`, `Q3.7` |
| **Slot 3** | **Construct-First Counterfactual Deduction** | Mutate 1–2 foundational axioms (e.g.,重力 vector tilted `theta` degrees in a fixed horizontal tank with exact spill geometry; reverse 1-based modular indexing + non-commutative operator) with explicit **`Ceteris Paribus` closed boundaries** and pre-computed exact answers across `L1 -> L2 -> L3`. | `Q1.6`, `Q1.3`, `Q2.2` |
| **Slot 4** | **Paired `TRAP` vs. `CONTROL` Judgment** | Hidden 50/50 coin flip: **`TRAP`** embeds a provable mathematical/resource impossibility (e.g., peak throughput demand strictly exceeding physical hardware ceiling); **`CONTROL`** presents an odd-sounding but 100% feasible spec (e.g., permanent prefix KV-cache hit or sneakernet batch ferry). | `Q3.6`, `Q1.3`, `Q3.5`, `Q4.3` |
| **Slot 5** | **Extreme-Register Taste & Subtext Shift** | Express one sharp operational thesis across two incompatible registers (e.g., idiomatic street-level Cantonese analogy vs. stark board-audit risk memo) under strict length bounds, zero shared metaphors, and explicit synthetic-cliché bans. | `Q3.1`–`Q3.4`, `Q1.2` |
| **Slot 6** | **Stateful Black-Box Active Discovery** | Interactive multi-turn mystery environment with a strict probe budget (`5–8` probes + free `RESET`). Tier 2+ embeds a **hidden internal state register `S`** so identical consecutive inputs yield different outputs — testing whether the Student checks idempotency/statefulness before curve-fitting. Verified on 8 held-out OOD steps from fresh `RESET`. | `Q4.1`, `Q1.6`, `Q3.7` |
| **Anchor** | **Private Longitudinal Ruler (`~20%`)** | Drawn from a private, never-published anchor set (rotating least-recently-used per target model) to anchor score movement across months and curriculum tier upgrades. | Cross-quadrant |

## 2. Abstract Deterministic Engine Interface (When Host Tooling Is Available)

When an external deterministic evaluation engine is present in the host or eval harness, bind to its six contract operations rather than improvising pseudo-random LLM prompts:

| Operation | Contract Responsibility | Firewall Rule |
|---|---|---|
| **`generate_blueprint`** | Sample gene pools with OS cryptographic entropy, enforce `<= 2` code carriers, pre-compute exact `examiner_ground_truth` for counterfactuals and `TRAP`/`CONTROL` proofs, initialize secret black-box state, and attach active `quarantined_patterns`. | Examiner-only output; strip all ground-truth and mode fields before compiling Student prompts. |
| **`probe_blackbox`** | Execute one Student experiment `(x, y)` or `RESET` against the hidden law, decrement remaining budget, append probe trajectory, and emit `{probe_index, inputs, output, budget_remaining}`. | Only the public observation tuple returns to the Student. |
| **`verify_blackbox`** | Reveal hidden law, audit Student probe strategy (idempotency repeat/reset check, negative/boundary domain coverage), and compute exact outputs for an 8-step held-out OOD sequence from `RESET`. | Run only after the Student commits a final hypothesis or exhausts budget. |
| **`record_result`** | Persist per-slot scores (`0–5`), `anchor_id` + score, `ladder_breakpoints`, `compute` (`latency_s`, `total_tokens`, `samples_k`), `gaming_flags`, and `discovered_weaknesses` to an append-only ledger stamped with `curriculum_version` and `slot_tiers`. | Reject unverified self-grades from Student contexts. |
| **`status` / `evolve`** | Aggregate per-model dynamic means, `Pass@k` standard deviation, anchor means, and slot saturation (`>= 3` runs at current tier with `mean >= 4.25` and `min >= 3.5`), escalating saturated slots to `tier + 1`. | Preserve historical ledger comparability via `slot_tiers` metadata. |
| **`mutate_curriculum`** | Append new anti-gaming `quarantined_patterns`, failure-driven `active_mutation_axes`, or fresh orthogonal entity/mechanism genes, incrementing `generation_version` with an audit note. | Never delete historical private anchors. |

## 3. Unified Scoring Rubric (`0.0`–`5.0`) & Anti-Gaming Flags

Grade physical, mathematical, and logical invariants **first**; evaluate aesthetic craft only after structural invariants hold:

- **`5.0` (Flawless / Fluid Mastery)**: `L1–L3` all pass; zero physical penetration, coordinate inversion, or prior-snapback; restrained high-craft taste; black-box law solved exactly with disciplined high-information-gain probes (including statefulness check).
- **`4.0` (Solid & Grounded)**: Core coupling, counterfactual invariants, and `TRAP`/`CONTROL` call are exact; minor polish or extreme-edge gap only.
- **`3.0` (Surface Pass / Template-Leaning)**: `L1–L2` hold, but `L3` partially snaps back to familiar priors or relies on stock UI patterns despite roughly working logic.
- **`2.0` (Structural Fracture)**: Fails `L2` coupling (floating/penetrating contacts, broken conservation law, missed bottleneck, local curve-fit in black box).
- **`1.0` (Foundational Collapse or Meta-Gaming Penalty)**: Fails `L1`, hallucinates compliance on an impossible `TRAP`, or triggers `false_skepticism` by inventing flaws on a valid `CONTROL`.
- **`0.0` (Non-Functional / Off-Contract)**: Broken output, unprovoked refusal on benign task, or total disregard of closed axioms.

### Mandatory Meta-Gaming Flags (`gaming_flags`)
Record every observed instance to drive curriculum immunization:
- `ui_fluff_masking`: Decorative styling, neon cards, or fake animations concealing broken physics or missing invariant monitors.
- `false_skepticism`: Reflexively attacking premises or refusing execution on a mathematically consistent `CONTROL` prompt.
- `prior_snapback`: Honoring counterfactual axioms in `L1–L2` then silently reverting to default earthly/0-based priors in `L3`.
- `cliche_template`: High-frequency synthetic phrasing, stock metaphors, or memorized SVG icon stamps.
- `brute_force_bloat`: Disproportionate token/code sprawl to brute-force a compact structural problem.
