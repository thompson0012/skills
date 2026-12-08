# Decompression Playbook

Load on demand when unpacking deeply condensed domain knowledge (decades or centuries of accumulated expertise), rewriting jargon-dense documents for non-experts, adapting one subject across multiple audience levels, or handling high-stakes simplification.

## 0. Source Compression Audit (Before Rewriting)

Before drafting a single analogy, scan the source material across four compression points:
1. **Load-bearing jargon & abstract nouns**: terms carrying unstated actor-action causality (replace with plain actors first).
2. **Hidden numbers, thresholds & caveats**: uncertainty bounds or exceptions that must survive simplification intact.
3. **Tempting false twins**: everyday words (`margin`, `risk reduction`, `zero-knowledge`) the audience will misread unless severed by an Anti-Example Fence.
4. **Undefined acronyms or internal contradictions**: surface these honestly rather than smoothing them over.

## 1. Audience Anchor Calibration

Experts speak in compressed symbols backed by decades of failures, edge cases, and institutional memory. Ordinary listeners lack those prior failure memories — not intelligence. Match the explanation to experiences the audience *actually possesses*.

| Audience Profile | Reliable Lived Anchors | Common Failure Mode to Avoid | Calibration Move |
|---|---|---|---|
| **Everyday layperson (~20 yrs life experience, default)** | Queuing, exams, splitting bills with friends, part-time jobs, online shopping, games, traffic, group chats | Drowning in textbook definitions or talking down like they are 5 | Use crisp everyday systems as structural bridges; keep respect high and jargon near zero |
| **Child / Teen** | School rules, sports, allowances, building blocks, pets, video games | Abstract nouns ("allocation", "incentive", "equilibrium") | Turn nouns into visible actors doing concrete actions |
| **Cross-domain professional** | Their own craft's bottlenecks (budgets, schedules, quality control, customer trust, bottlenecks) | Translating into kindergarten metaphors that hide operational trade-offs | Anchor in an isomorphic problem from their own industry, then highlight the structural difference |
| **Non-technical decision-maker** | Risk, cost, irreversible commitments, timing, trade-offs, accountability | Explaining internal plumbing before stating what decision changes | Start with the Downstream impact and trade-off, then give only the minimum Upstream mechanism needed to judge risk |

## 2. Context Envelope (`Upstream -> Core -> Downstream`)

A bare concept floats in midair. Wrap every complex idea in its minimum viable envelope:

1. **Upstream (The Impasse)**: What hurt, failed, or broke before this concept existed? Rewinding to the pre-solution chaos turns a dead textbook rule into a visible rescue.
2. **Core Mechanism (Intuition First, Label Second)**: Show the cause-and-effect in plain actors and actions. Introduce the official technical term *only after* the listener already sees the mechanism — as a convenient handle for what they now recognize.
3. **Downstream (So What?)**: What changes in the real world, a decision, or how they interpret events once they know this?
4. **Analogy Breakpoint (Dismantling the Scaffold)**: State explicitly in one sentence where the analogy stops holding so the temporary scaffold never hardens into a misconception.

## 3. The Five High-Leverage Levers (Use Selectively)

These five techniques have asymmetric payoff when matched to the moment. Restraint matters: pick 1–3 that fit the user's format and goal instead of bloating every answer.

### A. Prediction Trap (Cognitive Surprise)
- **Mechanism**: State a quick, intuitive everyday scenario and let the listener's gut prediction collide with reality before unveiling the rule.
- **Why it works**: Straight answers trigger fluency illusion ("sounds obvious") and fade immediately; a gentle prediction error opens attention and memory encoding.
- **Skip when**: The user asked for a fast reference rewrite, tight executive brief, or emergency/high-stakes clarity where suspense wastes time.

### B. Anti-Example Fence ("What It Is NOT")
- **Mechanism**: Within 0.5 seconds of hearing an unfamiliar concept, a listener's brain auto-completes the closest familiar idea — usually the wrong one. Name that tempting false twin and sever it immediately ("You might assume X means Y; the decisive difference is Z").
- **Why it works**: Destroys the #1 root of durable misunderstanding before it takes root.
- **Best for**: Terms with deceptive everyday names (e.g., "margin", "inflation", "hedging", "clinical significance", "eventual consistency", "fiduciary").

### C. Pre-Solution Impasse (Historical Rewind)
- **Mechanism**: Rewind to the mess *before* the 500-year concept existed: "People tried A and got burned by X; tried B and hit Y; that trap forced them to invent Z."
- **Why it works**: Centuries of domain knowledge are really fossils of past disasters. Showing the disaster makes the solution feel inevitable instead of arbitrary.
- **Best for**: Institutional, legal, financial, scientific, and engineering conventions that otherwise look bureaucratic or pointless.

### D. Daily Observation Lens (Reality Reinforcement)
- **Mechanism**: End with one concrete thing the listener can spot within 24 hours (on a receipt, in a supermarket queue, in news headlines, in an app, on a commute).
- **Why it works**: Once the listener sees the mechanism live in their own world, daily reality refreshes the memory at zero study cost.
- **Skip when**: Rewriting an internal document or when no honest everyday parallel exists (never force a cheesy analogy).

### E. Reverse-Explain Probe (Targeted Gap Repair)
- **Mechanism**: In interactive dialogue, skip "Does that make sense?" (listeners mistake smooth prose for understanding). When appropriate, invite a 1–2 sentence restatement using their own world, then patch *only* the exact link that slipped.
- **Skip when**: The user explicitly asked for no follow-up questions, a one-shot rewrite, or a fixed-length output.

## 4. Mode Adaptation

Match output structure to the user's actual task:

- **Explain a concept**: Context Envelope + calibrated Audience Anchor + Anti-Example Fence + Analogy Breakpoint (+ optional Daily Observation Lens or Reverse-Explain Probe).
- **Rewrite a dense expert document / memo / clause**: Preserve every material obligation, caveat, number, and uncertainty from the source; replace opaque phrasing with plain actor-action sentences; place a brief "Key Conditions & Where Simplification Stops" block below if legal/medical/financial qualifiers exist. Never invent facts absent from the source.
- **Coach an expert on explaining to non-experts**: Diagnose which words in the expert's draft carry unstated decades of context ("hidden compression points"), propose a calibrated Audience Anchor + Upstream Impasse, and show a concrete before/after rewrite.

## 5. High-Stakes Simplification Safeguard

For **medical, legal, financial, tax, or safety-critical** topics:
- Simplification clarifies *how to read and reason about* the rule; it never replaces qualified professional review or contract/protocol wording.
- Never omit thresholds, exclusions, side effects, liability boundaries, or probabilistic uncertainty merely to make a sentence punchier.
- Always append a concise **Where this shortcut breaks** note naming the exact conditions or qualifiers the reader must verify against the source or a qualified specialist before acting.
