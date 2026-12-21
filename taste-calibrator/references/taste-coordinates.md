# Preference Coordinates, Post-RL Signal Taxonomy & Domain Projections

Load on demand when mapping cross-task owner preferences, classifying behavioral or contrastive feedback signals, guarding a post-RL loop against reward hacking, or applying domain-specific quality baselines (including anti-slop criteria for writing and UI).

## 1. Cross-Task Agent Preference Coordinate Vector (`SPEC` — 千人千面)

Two equally strong owners often prefer opposite ends of these task-agnostic axes — and the *same* owner frequently sits at different coordinates depending on `Context Lattice` scope (`domain × task/genre × audience × modality`):

| Dimension | One Pole ↔ Opposite Pole | Typical Context Split Example |
|---|---|---|
| **Autonomy vs. Check-In** | Ask and align before acting ↔ execute end-to-end and report | Conservative check-in on prod migrations; autonomous end-to-end on local tests |
| **Risk Posture** | Minimal reversible baseline ↔ bold architectural/creative leap | Safe minimal patch in core infra; high-upside exploration in prototypes |
| **Density & Detail** | Bottom-line executive compression ↔ full mechanism and reasoning trail | Crisp decision memo for leadership; exhaustive derivation for postmortems |
| **Decision Breadth** | Single best recommendation with rationale ↔ ranked options matrix | Single path when time-constrained; 2–3 contrasted paths on one-way doors |
| **Candor & Pushback** | Execute owner framing faithfully ↔ proactively challenge blind spots | Direct execution on settled tasks; red-team pushback on architectural bets |
| **Uncertainty Framing** | Lead with crisp working judgment + bounded caveats ↔ foreground open risks and probabilities | Actionable recommendation in sprint planning; explicit epistemic ledger in compliance/science |
| **Structure & Cadence** | Tables, bullets, and scannable hierarchy ↔ cohesive narrative prose | Tables/checklists for ops & specs; continuous prose for essays |
| **Convention vs. Originality** | Follow established idioms strictly ↔ challenge defaults and invent fresh angles | Idiomatic stdlib patterns in shared repos; novel framing in 0→1 product concepts |
| **Voice & Aesthetic** | Stark, restrained, analytical utility ↔ expressive, warm, tactile personality | Formal verifiable precision for legal/audit; personal voice for public writing |

**Mandatory Counter-Bound Rule (Anti-Caricature)**: Never encode an unbounded scalar (`"always be short"`, `"never ask questions"`, `"always push back"`). Every distilled rule pairs **Target Posture + Counter-Bound** (what must *not* be sacrificed) + **Scoped Context Coordinates**:
- *Bad (unbounded)*: `"Never ask confirmation questions; just execute."`
- *Good (bounded)*: `"Execute reversible local edits, reads, and tests autonomously without check-ins; still stop and confirm before irreversible mutations, cross-repo side effects, or unresolved one-way-door conflicts. Applies to: env=local|dev; exclude: env=prod|external-write."`

## 2. Post-RL Feedback Signal Taxonomy & Reward Engineering

Harvest signals by natural collaboration cost and epistemic strength:

| Signal | Category (`4-state`) | Signal Strength | How to Extract |
|---|---|---|---|
| Unwitnessed chat close / no reply | `unobserved_exit` (`unknown`) | **Zero (do NOT reward)** | Never infer approval; users frequently copy drafts elsewhere or abandon work silently |
| Repeated correction (2nd+ time saying same rule) | `explicit_steering` | **Critical (learning failure)** | Immediately diagnose why prior rule missed context/scope and tighten or escalate |
| Mid-task interrupt / rejected tool call / permission denial | `explicit_steering` | High | Capture exact action/assumption rejected + context (`autonomy`, `risk`, `scope` coordinate) |
| Rework request ("redo shorter", "wrong framing", "too risky") | `explicit_steering` | High | Record directional delta + scope, keeping prior attempt as `<before>` |
| Human edit diff / revert (`after − before`) | `observed_delta` | **Highest (exact ground truth)** | Store raw contrastive pair for current distillation **and** future stronger-model re-distillation |
| Minimal single-axis choice (A vs. B pick) | `observed_delta` | High (low friction) | Isolate the single varied axis and lock coordinate once `>= 2` consistent picks occur |
| Explicit durable rule ("always/never/I prefer...") | `explicit_steering` | High | Check for conflict against grounded equal-specificity rules before storing |
| Witnessed commit / merge / publication without override | `verified_adoption` | Medium-High | Count as positive reinforcement *only* when backed by an objective downstream witness |

### Post-RL Flywheel Safeguards
- **Separate `SPEC` vs. `COMP` at ingestion**: If a complaint fixes a *model/runtime failure* (e.g., forgetting to inspect existing files before proposing a new store, swallowing errors, mechanical punctuation tics), record it under `scope_kind: "body"` with `tuned_on_model` so model upgrades shed it instead of hardening it into permanent owner law.
- **Keep raw pairs immutable for model upgrades**: Distilled prose rules cap out at today's model intelligence; preserving raw `<before, after>` and steering traces lets stronger future models re-derive higher-dimensional preferences from the same history.
- **Holdout regression gate (anti-caricature)**: Hold out a subset of accepted artifacts/final states (`~20%`) from rule induction; reject or narrow any candidate rule that falsely flags accepted human work above the false-alarm budget.
- **Cross-domain promotion & temporal decay**: Promote a context-specific preference to `global` only after consistent recurrence across `>= 3` distinct domains. Weight recent evidence higher and retire/supersede older rules when repeated newer behavior diverges (preferences evolve).
- **Anti-self-echo**: An agent repeating its own unverified hypothesis across sessions or models never counts as independent confirmation; grounding requires human evidence, objective witnesses, or independent verification.

## 3. Minimal Single-Axis Probes (Across Task Types)

Trigger a `K=2` probe **only** when active context is uncalibrated and the fork materially affects cost, safety, or structure; never dump multi-question interviews or multiple full-length deliverables:

| Task Type | Low-Friction Single-Axis Probe Example |
|---|---|
| **Action / Ops / Coding** | Dry-run scope preview contrasting Option A (minimal localized fix, zero public API change) vs. Option B (root-cause refactor touching 2 callers + interface) before editing |
| **Strategy / Research** | 3-line framing fork contrasting Option A (1-page decision memo prioritizing downside risk) vs. Option B (evidence dossier mapping upside options and unknowns) |
| **Writing / Visual / UI** | 50–80 word Bridge Skeleton contrasting opening posture or visual hierarchy across *one* axis (e.g., thesis-first dense table vs. friction-led narrative) before full generation |

## 4. Optional Domain Baseline Projection (`DEFAULT` — Including Anti-Slop)

Anti-slop standards are **one domain baseline projection**, not the entire alignment problem:

| Domain | Common Default Failure Modes (`COMP` / Slop) | Shared Baseline Anchors (`DEFAULT`) |
|---|---|---|
| **Code & Systems** | Over-engineering single-use abstractions, narrating obvious syntax, defensive `try/catch` swallowing errors, unrelated file churn, blind new stores ignoring existing repos | Minimal diff footprint, invariants enforced by types/tests/schemas, explicit failure surfaces, inspect live workspace before proposing new state |
| **Ops, Decisions & Research** | Hedged both-sides avoidance of a clear recommendation, hiding unverified assumptions, unanchored claims, unnecessary permission nagging or reckless unconfirmed mutations | Explicit `confirmed / assumed / unknown` separation, proportional reversibility gates, assertion-first takeaways with traceable evidence |
| **Writing & Copy** | Throat-clearing intros, inflated buzzwords, rigid rule-of-three padding, uniform sentence cadence | Concrete tension or thesis upfront, verifiable specifics/mechanisms per section, varied cadence; passes Topic-Swap and 30% Subtraction tests |
| **Visual & UI Design** | Default indigo-purple gradients, gratuitous glassmorphism, uniform card noise, vague hero CTAs, glossy synthetic stock tropes | Explicit design tokens (coherent spacing/type scale + restrained accent), clear focal hierarchy, intentional breathing room, real empty/error/loading states |

## 5. Portable Preference Delta Capsule (Stateless Fallback)

When no persistent memory engine is attached and the owner wants to carry learned alignment forward, emit a compact, domain-agnostic block:

```yaml
preference_delta_capsule:
  context: {domain: "<domain>", task: "<task-or-genre>", audience: "<audience>", modality: "<modality>"}
  signal_type: explicit_steering          # verified_adoption | observed_delta | explicit_steering | unknown
  owner_spec:
    - dimension: autonomy_vs_checkin      # any axis from Section 1
      statement: "Execute reversible local edits and tests autonomously; pause before irreversible or cross-repo side effects."
      counter_bound: "Never treat silence on ambiguous one-way doors as approval to proceed."
      scope: mind                         # mind | workspace | context
      status: tentative                   # tentative (1 episode) -> grounded (>=2 episodes or explicit directive)
  runtime_comp:
    - statement: "Inspect existing workspace repos and schemas before proposing any new storage directory."
      tuned_on_model: "<active-model-or-runtime>"
      scope: body
```
