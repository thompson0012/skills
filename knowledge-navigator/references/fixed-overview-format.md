# Fixed 50% Overview Format

The owner's product contract for the standard 50% overview. Follow it exactly when the user or the product configuration selects this format. The counts set presentation only; they say nothing about what the learner knows.

## Contract

- **Scope**: 50% practical scope. Cover core terms, where each sits in the system, cause and effect, and common pitfalls. Stay inside any limit the learner sets.
- **Terms**: exactly 25 distinct, high-frequency terms, each with a short plain-language label.
- **Layers**: the 25 terms are grouped into 4 or 5 system layers.
- **Stars**: 3 to 5 terms tied to the learner's immediate goal carry `★` and are explained first, in the start block. The other terms keep their one-line labels until the learner asks for more.
- **Gap questions**: up to 3, after the map. Use fishbone branches to find gaps, such as a missing prerequisite, an unclear causal mechanism, or an untested boundary or application. Each question names the gap it tests. Ask a question only when its answer would change the next step. When none would, or the learner declined questions, leave the block out.
- **Accuracy first**: every term, label, and explanation must be correct. If the topic cannot honestly fill 25 terms at this scope, say so and ask whether to widen the scope.

## Markup

Headings and labels may be in the learner's language. The heading prefixes `Start here`, `Layer N:` and `Gap questions` stay as written, so the checker can parse them.

```markdown
### Start here
- ★ **Trace**: Two to four sentences tied to the learner's goal.
- ★ **Span**: ...
- ★ **Sampling**: ...

### Layer 1: Data model
- ★ **Trace**: the end-to-end record of one request across services
- ★ **Span**: one named unit of work with a start and end time

### Layer 2: Instrumentation
- **SDK**: library that creates spans inside a service
- **Context propagation**: passing the trace ID to the next service

### Layer 3: Collection
- ★ **Sampling**: deciding which traces to keep
- ...

### Layer 4: ...

### Gap questions
1. [prerequisite: request volume] Roughly how many requests per second does the busiest service handle?
2. [boundary: vendor lock-in] Does the team need to switch backends without re-instrumenting?
```

Rules the checker enforces:

- `### Start here` comes first. It lists exactly the starred terms, each as `- ★ **Term**: explanation`. Continuation lines are allowed.
- Layer headings read `### Layer N: <name>`, numbered 1 to N in order, with 4 or 5 layers and at least one term each.
- Each map term is one top-level line, `- **Term**: label`, with `★ ` before the bold term when it is starred. Terms are unique, and 25 in total across all layers.
- `### Gap questions` is optional and comes last. Its items are numbered `N. [<gap>] <question>`, with a distinct gap in each.
- The overview stays out of code fences.

## Checking a response

Pipe the response into `scripts/check_overview.py`. It prints a JSON report of counts and violations, and exits 0 when the markup holds:

```sh
python3 scripts/check_overview.py --terms 25 --layers 4-5 --stars 3-5 --max-questions 3 < response.md
```

The checker tests structure only. Whether the terms are accurate, goal-relevant, and free of filler is still a judgment for the reviewer.
