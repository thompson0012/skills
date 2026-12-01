# Self-Proof Rubric for Formal Image Audits

Load this reference for formal audit outputs, structured verification tables, or Tier 3 cases that need an explicit certainty/falsification breakdown; Tier 3 alone does not mandate the template. Every major visual finding must be traceable to the image without unstated assumptions. Image-only support must not be promoted to external fact.

## Four Self-Proof Pillars

### 1. Spatial and Structural Anchor
- Locate the evidence using clear spatial terms (quadrant, grid cell, relative offset, parent container, or layer).
- If an item spans multiple regions or overlaps another element, note the overlapping boundaries.

### 2. Observable Visual Cue
- Cite concrete, non-circular visual cues: contours, stroke weight, tonal/color contrast, texture, alignment, typography, or repetition.
- State the observable cues before the interpretation in formal findings; this template is not required for trivial answers.

### 3. Counter-Hypothesis and Falsification Check
- When a plausible alternative would change the answer or action, ask: *"What else could produce this visual pattern?"*
- Check relevant primary confounders:
  - Foreground/background occlusion or layer overlap
  - Compression artifacts, blur, motion smear, or glare
  - Visual lookalikes or cropped/partial framing
  - Specialized color or intensity encoding (false color, heatmaps, inverted contrast)
- If a decision-changing alternative cannot be ruled out from the image alone, downgrade certainty or escalate.

### 4. Certainty Tier and Defeasibility
Assign one explicit status in a formal finding:
- `confirmed`: Clear, unoccluded visual evidence directly supports the claim **within the current image**.
- `inferred`: Supported by visual cues plus structural/domain reasoning where pixels alone are partial or indirect.
- `ambiguous`: Multiple interpretations remain plausible due to low resolution, overlap, or visual similarity.
- `occluded`: Blocked, cut off, or hidden behind another layer or boundary.

`confirmed` never by itself establishes provenance, authenticity, transaction authorization, or another external fact. Enhanced or reconstructed pixels are not independent corroboration.

For non-trivial, decision-relevant claims, state one concrete **defeasibility condition** (what original-resolution view, alternate angle, or external input would overturn or refine the claim). Do not manufacture a crop requirement when no crop could resolve the uncertainty.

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
