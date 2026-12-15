# 2B Control-Inversion Orchestration Protocol

Load on demand when compiling a dynamic multi-skill workflow plan, binding a host Agent to an external deterministic state-machine kernel, handling cross-Agent resume, or auditing degradation and replan rules.

## 1. Orthogonal Node State Axes

Never collapse execution progress, epistemic standing, and commit status into a single status enum:

| Axis | Allowed Values | Promotion & Invalidation Rules |
|---|---|---|
| **`execution_axis`** | `pending` \| `ready` \| `running` \| `produced` \| `failed` \| `skipped_cached` \| `skipped_branch` | Advances to `ready` only when all `depends_on` are satisfied and within budget; `skipped_branch` triggers deterministically when `when` evaluates false or any dependency was skipped. |
| **`standing_axis`** | `none` \| `stale` \| `disputed` \| `self_reported` \| `deterministic_passed` \| `independently_verified` | Workers only reach `self_reported`; passing an objective verifier reaches `deterministic_passed`; reaching `independently_verified` strictly requires `isolation_mode=fresh_context_required`, `isolation_honored=true`, `tier != tier0_chat_only`, and `provenance != untrusted_external`. Upstream artifact hash change cascades `stale` to all transitive dependents. |
| **`commit_axis`** | `none` \| `staged` \| `awaiting_owner_gate` \| `committed` \| `rolled_back` | `reversible_local` stops at `staged`; `irreversible_gate` halts at `awaiting_owner_gate` (`BLOCKED_GATE`) until an explicit owner `approve` (`committed`) or `reject` (`rolled_back` / `ABORTED`). |

## 2. Abstract 2B State-Machine Interface

Any conforming state-machine binding (local CLI kernel, MCP server, or remote service) exposes six deterministic operations over durable state (`state.json` + append-only `receipts.jsonl`):

| Operation | Deterministic Responsibility | Fail-Closed Rejections |
|---|---|---|
| **`init`** | Validate DAG acyclicity, ancestor-only `revise_target`, trusted skill catalog whitelist, and monotonic `root_budget`; lock `spec_sha256` and `kernel_sha256`. | `DAG_CYCLE`, `INVALID_SKILL_REF`, `SKILL_NOT_IN_CATALOG`, `UNSAFE_PLAN_IMPORT`, `INVALID_SPEC` |
| **`next`** | Re-verify spec and kernel hashes, evaluate deterministic `when` guards, check on-disk artifact integrity, and emit `ready_nodes[]` or terminal status (`DONE`, `BLOCKED_GATE`, `HALTED_BUDGET`, `REPLANNING`, `ABORTED`). | `TAMPER_DETECTED`, `STATE_NOT_FOUND` |
| **`start`** | Verify dependencies and remaining attempts/budget, decrement `transitions_remaining`, increment `attempts`, record input artifact hashes, and issue a monotonic `fencing_token`. | `UNMET_DEPENDENCIES`, `BUDGET_EXHAUSTED`, `INVALID_STATE` |
| **`advance`** | Verify active `fencing_token` and locked hashes, hash produced artifact and evidence, execute objective verifier if declared, update orthogonal axes, handle bounded `revise_target` back-edge or `replan` signal, cascade `stale` on hash change, and append a `TransitionReceipt`. | `STALE_FENCING_TOKEN`, `ARTIFACT_NOT_FOUND`, `NOT_RUNNING`, `TAMPER_DETECTED` |
| **`replan`** | Validate new epoch plan against catalog whitelist and epoch-1 `max_node_attempts` ceiling, preserve unchanged verified nodes as `skipped_cached` (checking skill, inputs, verifier hash, and on-disk artifact hash), decrement `replans_remaining`, clamp `transitions_remaining` monotonically, and increment `epoch_id`. | `REPLAN_BUDGET_EXHAUSTED`, `BUDGET_ESCALATION`, `DAG_CYCLE` |
| **`approve`** | Record explicit owner decision (`approve` or `reject`) for a node in `awaiting_owner_gate`, updating `commit_axis` and `run_status`. | `NO_GATE_PENDING` |

## 3. Cross-Agent Capability Tier Matrix

| Capability Tier | Typical Host | Parallel `ready_nodes` | Fulfilling `fresh_context_required` | Honesty Guarantee |
|---|---|---|---|---|
| **`tier2_subagent`** | Multi-agent IDE/CLI host with native fresh-context subagents | Dispatch independent ready nodes concurrently, each with its own `fencing_token` | Spawn a fresh subagent receiving only `skill_path` and `input_artifacts` paths (no prior transcript) → `isolation_honored=true` | Full context isolation |
| **`tier1_single_shell`** | Single-session CLI/IDE host with filesystem and shell | Execute ready nodes sequentially | Prefer pausing after upstream `advance` so a clean session or second Agent resumes via `next` (`isolation_honored=true`); if executed in-session, pass `isolation_honored=false` → kernel logs `isolation_degraded` and blocks `independently_verified` | Never fakes independent verification |
| **`tier0_chat_only`** | Pure web chat without local shell or state-machine tool | Manual sequential text steps | Declare `enforcement: best_effort_text_only`; keep lightweight text ledger; do not claim deterministic enforcement or independent isolation | Honest exit and narrowed claim |

## 4. Compact Plan Contract & Security Boundaries

```text
PlanSpec:
  goal: string
  root_budget: { max_transitions: int >= 1, max_replans: int >= 0, max_node_attempts: int >= 1 }
  nodes[2..6]:
    node_id, depends_on[], skill_ref (catalog whitelist only),
    input_artifacts[], output_artifact,
    isolation_mode (none | fresh_context_required),
    effect_class (reversible_local | irreversible_gate),
    required_standing (self_reported | deterministic_passed | independently_verified),
    verifier (declarative command or typed inline predicate),
    when (optional deterministic guard on upstream artifacts/standings),
    max_attempts (1..root_budget.max_node_attempts),
    revise_target (optional ancestor node_id for bounded revision loop)
```

### Security Boundary Disclosure
- **Shared-workspace tamper boundary**: When the state-machine files live in the same writable filesystem as the host Agent, hash verification (`spec_sha256`, `kernel_sha256`, artifact hashes) plus append-only `receipts.jsonl` provides strong **detective** protection against accidental drift, skipped gates, and mid-run spec edits — not absolute prevention against a malicious root-equivalent actor with unrestricted write access to the state directory. For high-assurance or adversarial production workloads, isolate the state-machine kernel behind an external read-only process or tool server boundary without changing the abstract protocol.
- **Executable vs. declarative plan loading**: Typed executable plans increase expressiveness (inline verification predicates and conditional `when` functions) but execute plan-module code during load; require Clean-Context Compilation before loading untrusted data, restrict plan imports strictly to the kernel and standard library, and switch to pure JSON plans whenever zero-eval loading is required.
