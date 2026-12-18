# Clarity & Decompression Playbook

Load on demand when penetrating deeply condensed expertise under tight time or incomplete information, choosing between direct contrast and analogy, rewriting jargon-dense documents for non-experts, coaching experts to remove bloat, or handling high-stakes simplification.

## 0. Source & Gap Audit (Before Writing a Word)

Scan the topic or supplied text across five points before drafting:
1. **Load-bearing spine vs. 80% noise**: What single causal mechanism and **Irreducible Trade-Off** carry the whole idea? Cut everything else first.
2. **Hidden actors & opaque nouns**: Abstract jargon hiding who does what to whom (convert to visible actors and actions).
3. **Hidden numbers, thresholds & caveats**: Uncertainty bounds, timelines, or exceptions that must survive simplification intact.
4. **Tempting false twins**: Familiar words (`margin`, `risk reduction`, `zero-knowledge`, `eventual consistency`, `mean`) the audience will misread unless severed immediately by an **Anti-Example Fence**.
5. **Missing variables, undefined acronyms & contradictions**: Separate what is confirmed from what is missing or conflicting — never invent smooth bridges to hide a gap.

## 1. Fractal Bandwidth Calibration (Time-Budget Zoom)

Never inflate a 20-second truth into an 800-word essay. Pick the lightest zoom level that matches the user's stated budget or context, while keeping sentence one self-sufficient:

| Zoom Tier | Budget | What Fits (Strict Priority) | What to Cut |
|---|---|---|---|
| **10-Second Piercing Core** | 1–3 sentences | Jargon-free Piercing Core (tension + mechanism + impact) + sharpest contrast or trade-off | Historical backstory, extended stories, follow-up questions |
| **60-Second Mechanism & Trade-Off** *(default)* | ~100–220 words | Piercing Core → Minimal Contrast or Concrete Instance → Irreducible Trade-Off → Anti-Example Fence + Breakpoint / Decisive Unknown | Multi-paragraph anecdotes, secondary edge cases, stacked levers |
| **3-Minute Full Decompression** | Structured walkthrough / rewrite / coaching | Full Context Envelope (Upstream Impasse, Core, Downstream), Audience Anchor, Boundary Hardening, optional Daily Observation Lens or Reverse-Explain Probe | Unrequested tangential theory or filler questions |

## 2. Direct Clarity Hierarchy (Replacing Forced Metaphors)

Choose the shortest, lowest-distortion explanatory carrier first — never invent a clunky everyday story when a direct cut is sharper:

1. **Minimal Contrastive Pair (First Choice)**: Place `with X vs. without X` or `X vs. its False Twin` side by side so the boundary snaps into focus with zero analogy distortion (e.g., single-line cash log vs. double-entry source-and-destination ledger; monolith function call vs. microservice network hop).
2. **One Concrete Scale / Number Instance (Second Choice)**: Replace vague adjectives with one vivid, indisputable concrete example (e.g., 9 ordinary salaries + 1 billionaire showing why mean diverges from median; 2-in-100 dropping to 1-in-100 showing 50% relative vs. 1% absolute risk drop).
3. **Calibrated Lived-Experience Analogy (Third Choice — Only When Needed)**: Use when the underlying mechanism is invisible to everyday experience. Match the audience's real world, keep it compact, and immediately dismantle the scaffold with a one-sentence **Analogy Breakpoint**.

## 3. Penetrating to the Core: The Irreducible Trade-Off

Making an idea *simpler* often leaves listeners feeling it was watered down. Making an idea *transparent* ("說透") requires exposing two things every serious mechanism has:
- **What it buys vs. what it pays**: State the exact tension (e.g., eventual consistency buys speed and availability during network splits, paying with temporary stale reads; microservices buy independent team shipping, paying with network latency and distributed failure modes).
- **Where it stops working**: State the threshold or condition where the trade-off flips from smart to harmful.

## 4. Bounded Truth Under Limited or Incomplete Information

When the user supplies only a fragment, partial memo, or ambiguous jargon with no time for back-and-forth interrogation:
1. **State the Confirmed Spine immediately**: Explain the causal core that holds reliably from the supplied facts alone.
2. **Isolate 1–2 Decisive Unknowns**: Ignore minor missing trivia; name *only* the missing variable(s) that would flip the conclusion or right action, written as conditional forks (`"If delay is milliseconds on a non-critical feed → safe; if seconds/minutes on balance or inventory → double-spend or oversell risk"`).
3. **Never backfill gaps silently**: Label undefined acronyms and internal contradictions explicitly so the reader knows exactly what to confirm with the source owner.

## 5. Audience Anchor Calibration

Experts speak in compressed symbols backed by decades of failures and institutional memory. Ordinary listeners lack those failure memories — not intelligence.

| Audience Profile | Reliable Lived Anchors | Common Failure Mode | Calibration Move |
|---|---|---|---|
| **Everyday layperson (~20 yrs life experience, default)** | Queuing, splitting bills, receipts, part-time pay, online shopping, group chats, commuting | Textbook jargon OR talking down like they are 5 | Lead with Piercing Core; use Minimal Contrast / crisp numbers first; keep respect high |
| **Child / Teen** | School rules, sports, allowances, building blocks, games | Abstract nouns ("allocation", "equilibrium") | Turn nouns into visible actors doing concrete actions |
| **Cross-domain professional** | Their own craft's bottlenecks (budgets, queues, quality control, handoff delays, customer trust) | Kindergarten stories hiding real operational trade-offs | Anchor in an isomorphic bottleneck from their own craft, then expose the exact trade-off |
| **Non-technical decision-maker** | Risk, cost, irreversible commitments, timing, accountability | Plumbing details before stating what decision changes | Lead with Piercing Core (decision impact + trade-off), then minimum mechanism needed to judge risk |

## 6. Optional Cognitive Levers (Use Selectively — Never Stack All)

- **Anti-Example Fence ("What It Is NOT")**: Sever the brain's 0.5-second auto-completed false twin immediately (`"Not X — the decisive difference is Y"`).
- **Upstream Impasse (Historical Rewind)**: Briefly show what broke *before* the concept existed so an odd rule feels inevitable — place *after* the Piercing Core (or fold into sentence one) so tight-time readers never wait through backstory.
- **Prediction Trap (Cognitive Surprise)**: Let an intuitive gut guess collide with reality before unveiling the rule. *Skip* on urgent briefs, tight length limits, or reference rewrites.
- **Daily Observation Lens**: Close with one concrete place to spot the mechanism within 24 hours. *Skip* when rewriting internal memos or when no honest parallel exists.
- **Reverse-Explain Probe**: In interactive dialogue, invite a 1–2 sentence restatement instead of asking "Does that make sense?", then patch only the link that slipped. *Skip* whenever the user declined questions or asked for a one-shot output.

## 7. Mode Adaptation & High-Stakes Safeguard

- **Explain a concept**: Piercing Core → Direct Contrast / Concrete Instance (or Calibrated Analogy + Breakpoint) → Irreducible Trade-Off → Anti-Example Fence (+ Bounded Unknowns if info is partial).
- **Rewrite a dense expert document / memo / clause**: Preserve every material obligation, caveat, number, and uncertainty; convert opaque phrasing into plain actor-action prose; never invent facts absent from the source.
- **Coach an expert**: Diagnose the exact **hidden compression points** in their draft, cut filler, recalibrate to the audience's stakes, and show a crisp before/after rewrite.
- **High-Stakes Safeguard (medical, legal, financial, tax, safety-critical)**: Simplification explains how to read and reason — never replaces qualified professional review or binding wording. Preserve thresholds, exclusions, side effects, and uncertainty; always append a concise **Where this shortcut breaks** notice naming what to verify before acting.
