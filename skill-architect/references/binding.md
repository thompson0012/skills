# Format Binding

Load when writing or checking frontmatter, file layout, provenance, or eval files. Every fact here tracks the open Agent Skills format or this repository's file schemas. When either changes, update this file and leave the rest of the skill alone.

Bound to the Agent Skills specification at agentskills.io, read 2026-12-04.

## Layers and Files

| Layer | Holds | Lives in |
|---|---|---|
| L1 | The always-loaded trigger | `description` in the `SKILL.md` frontmatter |
| L2 | What every run needs | The `SKILL.md` body |
| L3 | What only some branches reach | `references/*.md`, linked from `SKILL.md` by a relative path one level deep |
| Evals | Authoring- and upgrade-time evidence, never loaded at runtime | `evals/` |

A section is a `## ` heading outside fenced code blocks, running to the next such heading. It is the unit of provenance and ablation. Text before the first section is the preamble, which stays in every variant. The specification recommends keeping `SKILL.md` under 500 lines (about 5,000 tokens).

## Frontmatter

- `name` (required): 1-64 characters of lowercase letters, digits, and single hyphens, with no hyphen at either end. It equals the directory name.
- `description` (required): 1-1,024 characters. A model-invoked description states what the skill does, when to use it, and the lookalike intents it excludes.
- Optional fields: `license`; `compatibility` (1-500 characters, only for real environment requirements); `metadata` (string keys to string values); `allowed-tools` (experimental, space-separated).
- Custom fields go under `metadata`. `version: "3.0"` there names the revision of a copy that travels without its repository; change it with every edit to `SKILL.md` or `references/`.
- Any other top-level key is a host extension, such as `disable-model-invocation: true`, which makes a skill user-invoked on hosts that support it. Strict open-standard loaders reject a file that carries one, so keep host extensions in a host-specific copy.
- Quote any value that contains `: ` or starts with a YAML indicator character such as `[`, `{`, `&`, `*`, or `!`. Strict YAML parsers reject it unquoted.

## Directory Layout

```text
<skill-name>/
├── SKILL.md                 # L1 frontmatter + L2 body (shell-free)
├── references/              # L3 on-demand files (shell-free)
└── evals/                   # Authoring- and upgrade-time evidence
    ├── trigger-evals.json   # Positive and lookalike intent-boundary cases
    ├── task-evals.json      # Fixtures with critical assertions and critical failures
    ├── provenance.json      # One entry per SKILL.md section
    ├── checks/              # Optional eval-time deterministic graders, never required at runtime
    └── runs/                # Run records written by an external eval harness
```

Repository-wide validators, eval runners, and API adapters live in a top-level `harness/` outside every skill folder, so any skill directory copies into any runtime as a self-contained unit. A standard shared by several skills keeps its canonical copy in a top-level `standards/` folder. Each skill embeds it verbatim between `<!-- standard:<name> v<N> -->` and `<!-- /standard:<name> -->` markers, and a repository test compares every copy with the canonical one.

## Status Fields

| Claim | Established by | Field |
|---|---|---|
| Files are well formed | A structural check (validator or the manual checklist below) | `structural_ok` |
| Behavior was measured | An executed run record from paired evaluation | `evaluation_status: executed` with `latest_run` |
| Ready to release | The owner, weighing run records against risk | Outside the files (`release_ready: null` in automated checks) |

`evaluation_status` is `unexecuted_draft` or `executed`. `executed` requires `latest_run`, an existing path under `evals/runs/`.

## Eval Files

Both eval files share `{"skill": "<name>", "evaluation_status": "...", "cases": [...]}` with unique case ids.

**Trigger cases** (`evals/trigger-evals.json`): `id`, `prompt`, `expected_trigger` (boolean). Optional: `expected_route` (`direct_execution` or, only in multi-skill suite tests, a suite member), `type`, `rationale`.

**Task cases** (`evals/task-evals.json`): `id`, `prompt`, `critical_assertions`, `critical_failures` (non-empty string lists). Optional:

- `history`: prior `{"role", "content"}` turns.
- `fixtures`: user-supplied inputs (`{"files": [{"path", "content"}]}` or JSON data).
- `assets`: `[{"path": "evals/assets/<file>", "role": "input"}]` relative to the skill root, paired with `ground_truth`.
- `deterministic_checks`: `[{"script": "evals/checks/<file>.py", "args": []}]` for eval-time graders.
- `category`: the prefix `capability_delta_<topic>` marks a case a no-skill baseline is expected to fail.

The task file may also carry a root `regression_sample`: task case ids that a guarded ablation runs for every section in addition to its guards.

## Provenance File

```json
{"skill": "<name>", "classified_on": "YYYY-MM-DD", "classified_by": "<who or what, and the evidence basis>",
 "sections": [{"heading": "<exact heading>", "class": "SPEC|DEFAULT|COMP",
               "basis": "<why this section exists>", "tuned_on_model": "unknown|<model id>",
               "evidence": "none executed|<run record path>",
               "guards": ["<eval case id>"], "retire_when": "<condition that retires it>"}]}
```

- Every section appears exactly once, under its exact heading.
- Every `COMP` names its model in `tuned_on_model`; `unknown` is allowed only for `SPEC` and `DEFAULT`.
- `guards` lists ids that exist in the skill's eval files. At Standard and Full tiers, every `DEFAULT` or `COMP` section names at least one; a `SPEC` section may name regression guards.
- `retire_when` is a sentence. A `SPEC` section retires only when its owner revokes it.

## Manual Structural Checklist

When no validator can run, check these by hand and report `structural_ok` as manually checked, unverified by script:

- Frontmatter follows the rules above, and a model-invoked description carries intent-based exclusions.
- Every `references/` pointer in `SKILL.md` exists and stays inside the skill directory, and nothing the skill needs at runtime lives outside it or requires a shell.
- `evals/provenance.json` matches the `SKILL.md` sections one to one, with valid classes, models, and guard ids.
- Eval files have unique case ids, `critical_assertions` and `critical_failures` on every task case, and `evaluation_status: "unexecuted_draft"` unless an existing run record backs them.
- Each normative rule has one home across L2 and L3, every embedded standard matches its canonical copy, and no line fails the ASI Test.
