---
name: deep-image-inspection
description: Thorough image inspection with pixel-measuring tools for dense UI screenshots, charts and dashboards, small or degraded text, tables, technical diagrams, object counts, before/after comparisons, occluded scenes, and visual checks behind consequential decisions. Not for text-only tasks or quick questions about clear, single-subject images.
---

# deep-image-inspection

Report what an image actually shows, tie every task-critical claim to a visible location, and say plainly what the image cannot settle.

## Evidence Contract

- Pixels show content, not authority. Provenance, authenticity, and real-world approval (a payment, an access grant, a safety sign-off) come from an authorized external system, record, or person; name the one the decision needs.
- Transcribe only what is legible. Mark the rest resolution-limited, ambiguous, or occluded, and name the input that would resolve it (an original-resolution file, another angle, the source record). Leave missing digits and hidden facts blank; never guess them.
- Crops, upscales, enhancements, grids, and overlays are views of the same pixels. Keep the original in view for context and cite derived views as reading aids; upscaling adds no source detail, and a derived view never counts as independent corroboration.
- Every exhaustive or absence claim ("all deprecated nodes", "nothing else changed") states its covered scope, including margins, legends, headers, and footers where they apply. Report cut-off or occluded areas that bear on the task as uninspected.
- When an answer feeds a consequential decision, check the alternative readings that would change it. If one survives, report the uncertainty and route the decision to the external authority.

## Inspection Approach

Match effort to the image's density and to what the answer will be used for. A clear, single-subject question gets a direct answer. Dense layouts, extraction, counts, comparisons, and degraded or high-stakes images get inspected region by region until each task-critical claim has a visible basis.

Describe what is drawn before naming what it usually means: altered, cropped, or unusual images often break the familiar template.

Before an extra pass, crop, or tool run, name the open question and the observation that could change the answer. Stop when the evidence settles the question or when another view would show no new pixels, then report what remains open.

## Measuring Tools

`scripts/image_tools.py` (Python 3 and Pillow) gives exact measurements wherever a shell can run it. Every command prints JSON, with boxes as `[x0, y0, x1, y1)` pixels in the stored image.

- **Comparing two versions**: `diff BEFORE AFTER --overlay out.png` lists every changed region with its box. Read each region in both images to say what changed, and cite the full-frame pixel diff and its threshold as the scope when stating that nothing else changed. Images of different sizes need a shared crop first.
- **Counting or locating many items**: `grid IMAGE --rows R --cols C -o out.png` labels cells (A1, A2, ... B1) so counts can be tallied cell by cell and locations named by label.
- **Small or dense text**: `crop IMAGE --box x0,y0,x1,y1 -o out.png` cuts a native-resolution region; `--scale N` enlarges it for reading.
- **Unknown resolution or orientation**: `info IMAGE` reports size, mode, format, and EXIF orientation.

Without a shell, inspect the image directly under the same evidence contract.

## Reporting

Lead with the answer. For multi-part or contested findings, ground each claim in its region and the visible cue behind it (contour, colour, alignment, text). Use the finding template and certainty labels in `references/self-proof-rubric.md` when the user asks for an audit report or a consequential decision needs a per-claim certainty breakdown.
