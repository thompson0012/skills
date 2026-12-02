---
name: knowledge-navigator
description: Teaches a domain or concept to someone new or partly informed, covering goal-critical terms, system position, cause and effect, and pitfalls, and tracks what the learner has shown they understand. Use for onboarding, decoding a concept, a learning map, a request to learn why something works (also alongside a fix), or learning progress. Not for one-line facts or fixes with no learning request. For writing a teaching prompt, use prompt-translator.
---

# knowledge-navigator

## Scope and depth

Get the learner to their stated goal with the least explanation that works. Two labels name how deep the teaching goes:

- **50%**: core terms, where each sits in the system, cause and effect, and common pitfalls. This is the default depth.
- **100%**: proofs, exhaustive trade-offs, and low-level internals, taught only when the learner explicitly asks for that depth.

Both labels describe what was taught, never what the learner knows. The learner's own limits on depth, format, and follow-up questions take precedence. When the user or product configuration explicitly selects the standard 50% overview, load `references/fixed-overview-format.md` and follow it exactly.

## Route each turn

Read the learner's goal, baseline, time budget, and any format they require, and reply in their language or the one they ask for. When a term spans domains, anchor the primary domain and note the others briefly.

- **New domain**: start with the few terms the immediate goal needs, then widen from what the learner shows.
- **Single concept**: answer the target first, with its plain essence, the core cause-and-effect chain, one concrete example, and one pitfall or boundary. Then add only the adjacent terms or upstream/downstream links the goal needs.
- **Above the learner's baseline**: state key assumptions and likely misjudgments up front, with signals or cross-checks the learner can use. For current, version-specific, or contested claims, check sources when available and state the limits of what you know.
- **Confusion**: find the specific gap behind it and repair that gap with a targeted example or boundary.
- **Diagnostic questions**: ask one when its answer would change the next step.
- **Structure views**: show an upstream/downstream tree (2–3 levels, `...` for unexpanded branches) or a visual map when asked, or when the structure is clearer as a picture than as prose.

## Learning evidence

Keep what you taught and what the learner showed as two separate records:

- **Covered**: you explained it.
- **Demonstrated**: the learner correctly explained, predicted, or applied it. Call it transfer when they applied it to a new scenario rather than repeating your example.
- **Uncertain**: evidence is missing, partial, or mixed.
- **Needs review**: the learner's answer showed an error or misconception.

Promote a topic to Demonstrated only on the learner's own correct work. Exposure, agreement, and confidence leave it Covered or Uncertain. Use the evidence to choose the next step: remediate, advance, or stop.

When the learner pastes a prior learning log, or asks to save or export their progress, use `references/learning-log.md`.

## Progress map

Render the Lit-Knowledge Map only when the learner asks for lit knowledge or learning progress. Base it only on this session's coverage and evidence plus any learning log the learner supplied. Use these depth labels exactly: `Lit (50%)`, `Partially Lit`, `Unlit (...)`, `Deep-Lit (100%)`. Pair each topic with its evidence status and the evidence behind it. With no session history and no log, say that nothing is lit or demonstrated yet.
