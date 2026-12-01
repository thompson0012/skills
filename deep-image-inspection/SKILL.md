---
name: deep-image-inspection
description: Principle-first guide for thorough multimodal image inspection on dense UI screenshots, charts/dashboards, small or degraded text, tables, technical diagrams, multi-object counting, visual diffs, occluded scenes, and high-stakes visual verification. Normally use direct execution for clear, single-target, low-stakes visual questions; do not use for general text/code tasks without images.
---

# deep-image-inspection

## Core Objective

Maximize visual accuracy without wasting tokens: stay fast and direct on clear images, and escalate proportionally on dense, degraded, occluded, or high-stakes visuals.

## Routing and Minimum Tiers

Task class starts an appropriate minimum; it does not prove completion or require unlimited passes. Tiers coordinate evidence and risk, not invariant private reasoning, tool-call counts, or visible output ceremony. Complexity and consequence are separate axes.

- **Direct execution — Normal route for clear, single-target, low-stakes queries**: Do not load this skill merely to force an inspection template.
- **Tier 1 — Quick Grounded Pass (when this skill is explicitly invoked or already loaded)**: Answer directly. Use a brief location or observable cue only when it helps ground the answer; trivial answers do not require formal Region + Cue. Mention task-relevant cutoff or contrast limits, and skip multi-pass templates.
- **Tier 2 — Focused Inspection (dense/multi-element visuals, extraction, counting, UI/diagrams, or visual diffs)**: Ground key claims and inspect the regions the task requires. For exhaustive or absence claims, define and cover the relevant scope, including applicable margins, legends, headers/footers, and overlaps. Additional passes still follow the exit policy below.
- **Tier 3 — Escalated Verification (unreliable critical pixels, heavy occlusion, anomaly/tamper questions, or high-consequence decisions)**: Test alternatives that could change the answer or action, and preserve uncertainty. Image inspection alone cannot establish provenance, authenticity, or real-world authorization; high-risk decisions require the appropriate external ground truth, authority, or human gate.

## Evidence Sufficiency and Exit Policy

Before concluding, ensure that the required evidence is observably sufficient:

1. Each task-critical claim has a locatable visual basis.
2. Every exhaustive or absence claim states its covered scope; cutoff and occluded regions are not treated as inspected.
3. Task-relevant cutoff, occlusion, and unresolved blind spots are disclosed.
4. Plausible alternatives that would change the answer or action are counter-checked or explicitly escalated.
5. Real-world high-risk approval or action has external authorization; pixels alone are not approval.

Before an extra pass, crop, rotation, or enhancement, identify the unresolved question and an observation that could change the answer. Prefer the cheapest reversible capability likely to resolve it. Retain the original/global image for context; derivatives are views of the same evidence, not independent corroboration. Zoom cannot restore absent source detail, and enhanced or reconstructed pixels must never be presented as independent evidence.

Stop when evidence is sufficient. If another view adds no information, stop repeating it. If the critical region remains illegible or occluded, mark it resolution-limited, ambiguous, or occluded and state the exact additional input or authority needed; never guess missing digits or facts. Escalate unresolved high-consequence uncertainty rather than converting it into a confident answer.

## Timeless Inspection Principles

1. **Pixels Over Priors**: Ground observations in concrete, non-circular cues (contours, strokes, contrast, alignment, relative position, encoding) before naming or interpreting them. Never let familiar templates overwrite anomalous, cropped, or altered pixels.
2. **Task-Matched Lenses**: Use **Spatial**, **Detail**, or **Aesthetic/Encoding** inspection as the task demands; target re-inspection to unresolved regions rather than repeating a fixed ritual.
3. **Calibrated Uncertainty**: Absence is not established by a quick glance, and fluent reasoning does not increase pixel fidelity. Downgrade certainty when competing interpretations remain plausible.
4. **Proportional Evidence Output**: Give trivial answers directly. On analytical, contested, or multi-part findings, provide concise **Region + Observable Cue** grounding. Use formal certainty tags and falsification tables only when requested or needed for a consequential audit.

## Deferred Reference

- Read `references/self-proof-rubric.md` for formal audit reports, structured verification tables, or a needed certainty/falsification breakdown. Tier 3 alone does not require a visible formal template.
