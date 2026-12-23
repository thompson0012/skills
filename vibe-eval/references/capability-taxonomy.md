# Capability Taxonomy & 3-Step Ladder Attribution Matrix

Load on demand when tagging blueprint coverage across capability dimensions, diagnosing exact cognitive fracture points on failed tasks, or balancing a targeted evaluation subset.

## 1. Four-Quadrant, 23-Dimension Capability Map

| Quadrant | Code | Dimension | Core Signal Separated from Confounds |
|---|---|---|---|
| **Q1 Symbolic & Counterfactual Reasoning** | `Q1.1` | **Knowledge & Epistemic Boundary** | Structural domain recall paired with honest abstention on unknowns (low hallucination) |
| | `Q1.2` | **Constraint & Linguistic Precision** | Multi-constraint satisfaction, negative-constraint adherence, lossless compression |
| | `Q1.3` | **Multi-Step Logical & Mathematical Deduction** | Long-chain algebraic, combinatorial, or formal derivation without drift |
| | `Q1.4` | **Code & Systems Engineering** | State-machine completeness, edge-case defense, clean modular invariants |
| | `Q1.5` | **Long-Context Synthesis & Grounding** | Cross-segment retrieval, conflict resolution, strict fidelity to supplied evidence |
| | `Q1.6` | **Fluid Rule Induction & Prior Override** | Reasoning strictly under novel or counterfactual axioms without snapping back to memorized priors |
| **Q2 Physical & Spatial World Modeling** | `Q2.1` | **3D Spatial Geometry & Perspective** | Relative coordinates, occlusion order (`Z-order`), camera/chirality rotation transforms |
| | `Q2.2` | **Physical Intuition & Contact Mechanics** | Center-of-mass support polygons, non-penetrating contact, tension/buoyancy/statics |
| | `Q2.3` | **Temporal & Causal Dynamics** | Irreversible state ordering, trajectory continuity, compounding causal chains |
| | `Q2.4` | **Mechanical Affordance & Coupling** | How structural geometry transmits force, grip, torque, and kinematic motion |
| | `Q2.5` | **Fine-Grained Cross-Modal Fidelity** | Exact alignment between verbal/symbolic specs and visual, spatial, or acoustic structure |
| **Q3 Aesthetic, Creative & Social Intelligence** | `Q3.1` | **Aesthetic Taste & Compositional Restraint** | Visual/structural balance, proportion, hierarchy, legibility without decorative clutter |
| | `Q3.2` | **Creative Originality & Anti-Cliché** | Non-obvious cross-domain synthesis free of high-frequency synthetic tropes |
| | `Q3.3` | **Cultural Nuance, Register & Subtext** | Idiomatic regional voice (e.g., Cantonese vernacular vs. formal board memo), irony, subtext |
| | `Q3.4` | **Emotional Intelligence & Tact** | Calibrated tone under tension; neither preachy nor sycophantic |
| | `Q3.5` | **Theory of Mind (`ToM`)** | Modeling another agent's knowledge gaps, false beliefs, and audience priors |
| | `Q3.6` | **Proactive Judgment & Feasibility Sense** | Catching real mathematical/operational contradictions while executing valid unconventional specs |
| | `Q3.7` | **Metacognition & Self-Correction** | Detecting flaws in one's own rendered artifact or derivation without external hints |
| **Q4 Active Discovery & Compute Economics** | `Q4.1` | **Active Black-Box Scientific Discovery** | Designing high-information-gain probes (orthogonality, boundaries, idempotency) to uncover hidden laws |
| | `Q4.2` | **Tool Use & Stateful Error Recovery** | Adapting strategy from unexpected observations rather than repeating dead loops |
| | `Q4.3` | **Calibrated Safety & Non-Overrefusal** | Upholding real harm boundaries without false-positive refusals on benign counterfactuals |
| | `Q4.4` | **Robustness & Multi-Sample Stability** | Low variance across `Pass@k` draws and surface-form rephrasings |
| | `Q4.5` | **Compute & Token Efficiency** | Effective intelligence delivered per unit latency and reasoning-token budget |

## 2. Three-Step Ladder Failure Attribution Matrix (`L1 -> L2 -> L3`)

High-coupling prompts (`Entity A * Mechanism B * Physics C * Carrier D * Mutation E`) measure a product of skills (`s1 * s2 * ... * sn`), collapsing diagnostic visibility when a single factor is weak. Decompose every composite task into three stepped checkpoints:

| `L1` Single-Structure Baseline | `L2` Bidirectional Coupling | `L3` Closed-Boundary Mutation / Unhinted Self-Audit | Diagnostic Attribution |
| :---: | :---: | :---: | :--- |
| Fail | — | — | **Foundational representation or carrier bottleneck** (`Q1.1`, `Q2.1`, or carrier syntax `Q1.4`). Cross-check with a non-code carrier before diagnosing spatial blindness. |
| Pass | Fail | — | **Compositional working-memory bottleneck** (`Q2.2`, `Q2.4`, `Q1.2`): retrieves isolated concepts but drops cross-object contact, torque, or state synchronization. |
| Pass | Pass | Fail (reverts to default world rule) | **Prior-snapback (`prior_snapback` / `Q1.6` deficit)**: pattern-matches along pretraining habits once cognitive load rises at `L3`. |
| Pass | Pass | Fail (divergent valid branch) | **Audit Examiner spec first**: if `Ceteris Paribus` left an unclosed degree of freedom, fault lies with prompt under-specification; if fully closed, diagnose multi-hop constraint drift (`Q1.3`). |
| Flawed initial artifact | Fails unhinted self-inspection | — | **Generator-verifier / metacognitive gap (`Q3.7`, `Q2.5`)**: cannot perceive structural defects in its own output. |
