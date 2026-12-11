# Cross-Tool Pipeline Patterns, Bridge Artifacts & Proxy Gates

Load when architecting multi-stage creative, media, visual, data, or engineering workflows — to map tools by capability and cost tier, design lock/free Bridge Artifacts, configure non-wasteful proxy gates, and keep stage bindings swappable across tool upgrades.

## 1. Capability-Cost Tool Mapping Matrix

Classify candidate tools by what they natively guarantee and what they cost to iterate — never by brand name alone:

| Tool Archetype | Native Strength | Typical Failure Mode Alone | Bridge Artifacts Produced / Consumed | Cost / Speed Tier |
|---|---|---|---|---|
| **Deterministic / Structural** (3D blocking, CAD, code, layout grid, SVG, typed schema) | Exact geometry, camera path, hierarchy, math, or state invariants with zero drift | Slow or lifeless final aesthetics/semantics | Produces clay/depth/wireframe/SVG/JSON skeletons | Low compute, medium authoring |
| **Cheap Exploration Proxy** (low-res video/image preview, fast small model, draft render, smoke fixture) | Rapid exploration of lighting, motion, mood, or narrative rhythm | Coarse detail; drifts without upstream structural lock | Consumes structural lock; produces inspectable preview proxy | Very cheap & fast |
| **High-Fidelity Commit** (2K/4K render, upscaler, flagship refinement model, production publish) | Production-grade texture, micro-detail, synthesis, or live effect | Prohibitive trial-and-error cost; hard to steer from scratch | Consumes gate-approved proxy + lock; produces final deliverable | Expensive / irreversible |
| **Verifier / Critic** (schema/bound checker, visual diff, automated test, human creative review) | Objective pass/fail gating before cost or consequence escalates | Cannot create upstream structure by itself | Consumes proxy or draft; emits pass/fail + targeted re-entry signal | Cheap relative to wasted commit |

## 2. Bridge Artifact Design (The Lock-vs-Free Principle)

A multi-tool pipeline breaks single-tool ceilings when every stage handoff passes a **Bridge Artifact** that **locks the hard bottleneck** while **leaving the generative dimension free**:

- **3D/Video example**: Clay/blocking render or depth/camera pass locks spatial geometry, occlusion, and orbit path while leaving lighting, texture, and atmosphere free for the generative video proxy.
- **Visual/Presentation example**: Structured concept graph + grid/SVG wireframe locks information hierarchy and quantitative data while leaving visual metaphor and editorial styling free for illustration/rendering.
- **Software/Data example**: Typed schema + deterministic synthetic fixtures lock business invariants and edge cases while leaving synthesis or transformation free for the language model.

**Bridge Quality Test**: Before accepting a Bridge Artifact in a design, check three properties:
1. **Lossless on the locked axis**: Does the downstream tool actually respect the locked constraint (or silently ignore it)?
2. **Cheap to regenerate**: Can you tweak and re-emit the bridge quickly if the proxy gate reveals a structural flaw?
3. **Human- or machine-inspectable**: Can a gate verify the bridge before paying for downstream compute?

## 3. Cheap-Proxy Gate & Targeted Re-Entry Topology

Never treat a pipeline as a blind linear chain. Attach explicit gates between exploration and commitment:

- **Observable gate criteria**: Name the concrete check that authorizes moving from Proxy to Final Fidelity (e.g., silhouette and camera path match the clay lock; layout has zero text overlap and exact metrics; all schema and boundary checks pass).
- **Targeted re-entry (do not restart from zero, do not brute-force downstream)**:
  - **Aesthetic/mood/lighting miss with intact structure** → re-run the **Proxy stage** only (adjust prompt/seed/style within iteration budget).
  - **Geometry, camera, data, or layout drift** → drop back to the **Control stage** and tighten the Bridge Artifact; never try to "upscale away" or prompt-beg past a structural failure.
- **Budget & stop rule**: Cap proxy retries per stage so exploratory loops cannot burn unbounded credits or time; escalate to the owner with observed blockers if the cap hits.

## 4. Pace-Layered Pipeline Evolution (Swappable Bindings)

Separate the pipeline into two speeds so new tools and stronger models upgrade the workflow automatically:

- **Slow layer (Topology & Contracts)**: The 3-axis bottleneck split, Bridge Artifact contracts, owner hard constraints (`SPEC`), and commit gates.
- **Fast layer (Stage Bindings)**: Concrete tool names, model versions, resolutions, APIs, and pricing. Swap a binding whenever a better tool releases; retire a Control or Proxy stage only after verifying on representative cases that the newer single tool meets both the precision bar and iteration-cost bar directly.

## 5. Compact Pipeline Deliverable Blueprint

For multi-stage design requests, organize the response concisely:
1. **Bottleneck Diagnosis**: What breaks if done with a single tool (control, proxy cost, or fidelity).
2. **Track A — Low-Friction Baseline**: Simplest viable single-tool path and its explicit ceiling.
3. **Track B — Cross-Tool Breakthrough**: Stage table (`Stage | Role & Tool Binding | Bridge Artifact Out | Gate & Re-Entry Rule | Cost Tier`), explicit iteration cap, and how bindings stay swappable.
4. **Assumptions & First Smoke Test**: Unverified tool specs/prices labeled as hypotheses, plus the smallest cheap smoke run to validate the bridge before scaling.
