# Taste Coordinates, Domain Anti-Slop Projections & Delta Schemas

Load on demand when projecting the Craft Floor across mediums, designing a low-friction Single-Axis Bridge Skeleton, or decomposing human edit diffs into `SPEC`, `DEFAULT`, and `COMP` records.

## 1. Cross-Domain Craft Floor vs. Pareto Taste Projections

Separate **Slop Defaults** (statistical mode-collapse to eliminate unconditionally) from **Pareto Taste Axes** (legitimate owner choices that vary by person and context):

| Domain | Common Slop Defaults (Eliminate) | Observed Craft Floor Anchors (`DEFAULT`) | Legitimate Owner Taste Axes (`SPEC`) |
|---|---|---|---|
| **Writing & Copy** | Throat-clearing intros ("In today's fast-paced..."), empty intensifiers ("vital role", "empower"), rigid rule-of-three padding, hedged both-sides summaries, uniform sentence length | First sentence carries thesis or concrete friction; >= 1 verifiable fact, mechanism, or lived example per section; varied sentence cadence; passes Topic-Swap & 30% Subtraction tests | Bottom-line-first executive compression ↔ narrative tension & lived anecdote; cool analytical detachment ↔ sharp first-person conviction; structured tables ↔ continuous prose |
| **Visual & UI Design** | Default indigo-purple gradients, gratuitous glassmorphism, uniform card grids where every element shouts equally, glossy hyper-saturated stock imagery, vague hero CTAs ("Unlock Synergy") | Explicit design tokens (<= 2 type weights/family + 1 accent hue, coherent spacing scale), dominant focal hierarchy, >= 35% intentional whitespace or structural breathing room, real empty/error/loading states | Stark Swiss/brutalist utility ↔ editorial warmth & tactile grain; high-density power-user cockpit ↔ single-focus progressive disclosure |
| **Code & Architecture** | Narrating obvious syntax (`// increment i`), hallucinated APIs, defensive `try/catch` swallowing real errors, unrelated file churn, ceremonial abstractions with one implementation | Minimal diff footprint, invariants enforced by types/tests/schemas rather than comments, explicit failure surfaces, domain-accurate naming | Fail-fast strictness ↔ graceful degradation; zero-dependency stdlib minimalism ↔ ecosystem library leverage; upfront plan check-in ↔ autonomous end-to-end PR |
| **Research, Decks & Strategy** | Slide titles naming topics instead of conclusions ("Market Overview"), unanchored charts, symmetrical pros/cons lists avoiding a recommendation | Assertion-evidence structure (heading states the takeaway; chart highlights the single load-bearing delta), explicit `confirmed / assumed / unknown` boundary | Concise decision memo (1 page + appendix) ↔ exhaustive evidentiary dossier; contrarian risk-first framing ↔ opportunity-led framing |

When recording visual or structural preferences, anchor `observed` concrete parameters (typography scale, contrast ratio, sentence-length spread, evidence density) separately from `inferred` rationale so rules remain actionable across models.

## 2. Single-Axis Bridge Skeleton Protocol (Low-Friction Probing)

Never dump two full-length drafts when probing taste. Trigger a Bridge Skeleton **only** when (a) cold-starting a high-effort deliverable with high directional uncertainty, or (b) entering a new `domain × genre` where an uncalibrated axis materially changes the structure.

Rules for a clean Bridge Skeleton (`50–80` words total):
1. **Isolate one orthogonal axis**: Vary *only* the uncertain dimension (e.g., *Axis: Analytical Memo vs. Narrative Postmortem*), holding facts and scope constant so the owner's choice yields an unambiguous signal.
2. **Expose structure, not polish**: Show opening hook + 3-beat structural spine + tone sample in 2–3 lines per option.
3. **Retire once calibrated**: After `>= 2` consistent picks in the same `Context Lattice` coordinate, lock the coordinate and switch to `K=1` direct execution.

```text
[Bridge Probe — Axis: Opening Posture & Pacing | Context: writing/tech-blog]
• Option A (Thesis-First / Dense): Opens directly with the latency benchmark failure (p99 420ms -> 18ms), maps the 3 storage bottlenecks as a compact trade-off table, zero narrative setup.
• Option B (Friction-Led / Narrative): Opens with the 3 a.m. production incident that exposed the lock contention, traces the dead-end hypothesis we disproved, then lands the architecture rule.
Reply A or B (or tweak) to expand at full fidelity.
```

## 3. Contrastive Delta Decomposition (`human_final − agent_draft`)

When the owner edits an output or picks between skeletons, decompose the delta into three distinct buckets rather than one flat rule list:

1. **Extract Structural Delta (`observed_delta`)**:
   - What moved, shrank, or gained concrete grounding? (e.g., deleted 2-paragraph warm-up; replaced abstract adjectives with exact numbers; flattened nested bullets into tight paragraphs).
2. **Classify Provenance & Scope**:
   - **`COMP` (`scope_kind: "body"`, requires `tuned_on_model`)**: Suppression of a model-specific surface tic (e.g., stripping mechanical em-dash pivots or stock transition phrases emitted by a specific model family). Schedule for ablation when upgrading models.
   - **`SPEC` (`scope_kind: "mind"` or `"workspace"`)**: Durable owner trade-off across legitimate alternatives.
3. **Attach Mandatory Tension Counter-Bound (`applicability_boundary`)**:
   - State what must **not** be sacrificed when applying the rule so future runs do not caricature it:
   - *Bad (unbound scalar)*: `"Always make writing as short as possible."`
   - *Good (bounded coordinate)*: `"Cut opening throat-clearing and transition filler immediately; preserve full causal mechanisms, concrete counterexamples, and exact numbers. Applies to: domain=writing, genre=tech-blog|adr; exclude: onboarding-tutorial."`

### Portable Taste Delta Capsule (Stateless Fallback)

When no persistent preference store is attached and the owner asks to carry learned preferences forward, emit a compact block:

```yaml
taste_delta_capsule:
  context: {domain: writing, genre: tech-blog, audience: peer-engineers}
  feedback_epistemology: observed_delta   # verified_adoption | observed_delta | explicit_steering | unknown
  owner_spec:
    - statement: "Open directly on the concrete tension or failure metric; zero warm-up preamble."
      counter_bound: "Do not compress causal proofs, trade-off tables, or failure edge cases into telegraphic stubs."
      scope: mind
      status: tentative                   # tentative (1 episode) -> grounded (>=2 episodes or explicit rule)
  model_comp:
    - statement: "Avoid habitual triad slogans and em-dash clause stacking in headings."
      tuned_on_model: "<active-model-id>"
      scope: body
```
