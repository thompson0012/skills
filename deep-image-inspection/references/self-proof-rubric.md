# Self-Proof Rubric for Formal Image Audits

Use this rubric when the user asks for an audit report, or when a consequential decision needs a per-claim certainty breakdown. Every formal finding is traceable to the image without unstated assumptions; the evidence contract in `SKILL.md` still governs what the image can establish.

## Visual Truth Stack Check

| Truth Layer | Audit Question | Forbidden Leap |
|---|---|---|
| **Pixel / Signal** | Which exact spatial coordinates and raw visual cues (strokes, contrast, glyphs, occlusion) exist in the source pixels? | Treating upscaled/cropped views as new detail or guessing occluded/blurred characters |
| **Semantic / Structural** | Which layout, chart, or diff interpretation connects those cues, and what confounders could produce the same pattern? | Claiming `confirmed` before ruling out decision-changing alternatives |
| **External Authority** | What lies outside the frame, or requires an authorized system, record, or human owner to approve? | Treating in-frame diagram completeness or screenshot text as real-world authorization |

## Four Self-Proof Pillars

### 1. Spatial and Structural Anchor
- Locate the evidence in clear spatial terms: quadrant, row/column band, parent container, layer, or coordinates/labels if the runtime provides them.
- When an item spans several regions or overlaps another element, note the overlapping boundaries.

### 2. Observable Visual Cue
- Cite concrete, non-circular cues: contours, stroke weight, tonal or colour contrast, texture, alignment, typography, or repetition.
- State the observable cue first, then the interpretation.

### 3. Counter-Hypothesis Check
- For each plausible alternative that would change the answer or action, ask what else could produce this visual pattern.
- Check the confounders that apply:
  - Foreground/background occlusion or layer overlap
  - Compression artifacts, blur, motion smear, or glare
  - Visual lookalikes or cropped/partial framing
  - Specialized colour or intensity encoding (false colour, heatmaps, inverted contrast)
- If a decision-changing alternative survives, downgrade certainty or escalate to the external authority.

### 4. Certainty Label and Defeasibility
Give each formal finding one status:
- `confirmed`: Clear, unoccluded visual evidence directly supports the claim within the current image.
- `inferred`: Visual cues plus structural or domain reasoning support the claim where pixels alone are partial or indirect.
- `ambiguous`: Several interpretations remain plausible because of low resolution, overlap, or visual similarity.
- `occluded`: The evidence is blocked, cut off, or hidden behind another layer or boundary.

`confirmed` describes the current image only. For each decision-relevant claim, state one defeasibility condition: the original-resolution view, alternate angle, or external input that would overturn or refine it. Ask for a higher-resolution view or crop only when additional source pixels could resolve the uncertainty.

## Formal Audit Output Template

```markdown
### Findings
- **[Status | Region]** Claim statement.
  - **Evidence:** Observable visual cues.
  - **Counter-check:** Decision-changing alternative considered and why it was kept or ruled out.
  - **Falsified if:** Condition that would overturn or refine this claim.

### Unverified / Blind Spots
- Region or question that could not be verified from the current image, plus the exact additional input or authority needed.
```
