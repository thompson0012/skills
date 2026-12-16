# 2B Control-Inversion Orchestration Protocol (v1.1)

Load on demand when compiling a dynamic multi-skill workflow plan, binding a host Agent to an external deterministic state-machine kernel, handling cross-Agent resume or crashed lease recovery, or auditing security boundaries.

## 1. Orthogonal Node State Axes & Provenance Rules

Never collapse execution progress, epistemic standing, commit status, and data provenance into one field:

| Dimension | Allowed Values | Promotion & Invalidation Rules |
|---|---|---|
| **`execution_axis`** | `pending` \| `ready` \| `running` \| `produced` \| `failed` \| `skipped_cached` \| `skipped_branch` | Advances to `ready` only when all `depends_on` are satisfied and within budget; `skipped_branch` triggers deterministically when frozen-context `when` evaluates false or any dependency was skipped. |
| **`standing_axis`** | `none` \| `stale` \| `disputed` \| `self_reported` \| `deterministic_passed` \| `independently_verified` | Workers reach `self_reported`, or `deterministic_passed` on objective check pass. Reaching `independently_verified` strictly requires `node_role=verifier_gate`, `isolation_mode=fresh_context_required`, `isolation_honored=true`, `tier != tier0_chat_only`, non-empty artifact (`> 0` bytes), and no direct unisolated external taint. Upstream hash or provenance change cascades `stale` downstream. |
| **`commit_axis`** | `none` \| `staged` \| `awaiting_owner_gate` \| `committed` \| `rolled_back` | `reversible_local` stops at `staged`; `irreversible_gate` halts at `awaiting_owner_gate` (`BLOCKED_GATE`) until explicit hash-bound owner `approve` (`committed`) or `reject` (`rolled_back` / `ABORTED`). |
| **`provenance_tier` × `node_role`** | `owner_directive` \| `internal_verified` \| `untrusted_external` × (`worker` \| `verifier_gate`) | **Automatic Taint Propagation**: `worker` nodes automatically inherit the worst `provenance_tier` of their `input_artifacts` (`inherited_taint`), blocking silent laundering. A clean isolated `verifier_gate` auditing `untrusted_external` inputs may emit an `internal_verified` review verdict (recording `audited_input_taint: true`) without inheriting a Catch-22 deadlock, while original untrusted inputs retain their taint. |

## 2. Abstract 2B State-Machine Interface (7 Deterministic Operations)

All state mutations execute under an exclusive state lock with atomic rename and append-only `receipts.jsonl`:

| Operation | Deterministic Responsibility | Fail-Closed Rejections |
|---|---|---|
| **`init`** | Validate DAG acyclicity, unique `output_artifact`, ancestor-only non-irreversible `revise_target`, optional `skill_ref` whitelist & `SKILL.md` hash, and monotonic `root_budget` **before** touching existing state/receipts; lock `spec_sha256`, `kernel_sha256`, and `catalog_root`. | `DAG_CYCLE`, `DUPLICATE_OUTPUT_ARTIFACT`, `INVALID_SKILL_REF`, `SKILL_NOT_IN_CATALOG`, `UNSAFE_PLAN_IMPORT`, `VERIFIER_CMD_DISABLED`, `INVALID_SPEC` |
| **`next`** | Re-verify spec and kernel hashes, evaluate `when` guards on deep-frozen clones, verify on-disk integrity (including post-`DONE` final artifacts), report active running leases (with expiry status, never leaking `active_token`), and emit `ready_nodes[]` or terminal status. | `TAMPER_DETECTED`, `STATE_NOT_FOUND` |
| **`start`** | Verify dependencies and remaining attempts/budget under lock, decrement `transitions_remaining`, increment monotonic `attempts` and cross-epoch attempt ledger, record input hashes, and issue a monotonic `fencing_token` with `lease_expires_at` (`lease_ttl`). | `UNMET_DEPENDENCIES`, `BUDGET_EXHAUSTED`, `INVALID_STATE` |
| **`reclaim`** | Reclaim an expired or explicitly crashed `running` lease (`--reason`), invalidate the old `active_token`, mark node `failed`, log an immutable `RECLAIM` receipt, and preserve monotonic attempt counts so a fresh session can recover without wedging. | `NOT_RUNNING`, `LEASE_ACTIVE` |
| **`advance`** | Pre-verify token and run objective checks (`declarative_checks`, frozen-context inline `verify`, or opt-in `verifier_cmd`) outside the lock; re-verify token/hashes under lock; refuse to overwrite `state.artifacts` on failed checks; apply automatic taint propagation; snapshot pre-cascade `axes`; enforce bounded `revise_target` loops (checking both target and verifier attempts + ≥ 2 transitions); append `TransitionReceipt`. | `STALE_FENCING_TOKEN`, `ARTIFACT_NOT_FOUND`, `NOT_RUNNING`, `TAMPER_DETECTED` |
| **`replan`** | Permitted **only** in `ACTIVE` or `REPLANNING` (never overrides `ABORTED`, `BLOCKED_GATE`, `HALTED_BUDGET`, or `DONE`); enforces locked Epoch-1 `catalog_root` and `max_node_attempts`; preserves unchanged verified nodes as `skipped_cached` (checking `depends_on`, `skill_sha256`, contract equality, on-disk integrity, and re-running inline `verify`/`when` to defeat closure-blindness); inherits cumulative attempts by `node_id` and `output_artifact`; prunes invalidated artifacts; clamps `transitions_remaining` monotonically. | `REPLAN_FORBIDDEN_STATE`, `CATALOG_LOCKED`, `REPLAN_BUDGET_EXHAUSTED`, `BUDGET_ESCALATION`, `DAG_CYCLE` |
| **`approve`** | Requires exact `--artifact-sha256`; verifies staged output and recorded input artifact integrity on disk **before** setting `commit_axis=committed` (or `rolled_back`/`ABORTED` on reject); logs `artifact_sha256` in the `OWNER_GATE` receipt. | `NO_GATE_PENDING`, `ARTIFACT_DRIFT` |

## 3. Cross-Agent Capability Tier Matrix

| Capability Tier | Typical Host | Parallel `ready_nodes` | Fulfilling `fresh_context_required` | Honesty Guarantee |
|---|---|---|---|---|
| **`tier2_subagent`** | Multi-agent IDE/CLI host with native fresh-context subagents | Dispatch independent ready nodes concurrently (serialized cleanly by state lock) | Spawn a fresh subagent receiving only `skill_path` (if non-null) and `input_artifacts` paths → `isolation_honored=true` | Full context isolation |
| **`tier1_single_shell`** | Single-session CLI/IDE host with filesystem and shell | Execute ready nodes sequentially | Prefer pausing after upstream `advance` so a clean session or second Agent resumes via `next` (`isolation_honored=true`); if executed in-session, pass `isolation_honored=false` → kernel logs `isolation_degraded` and blocks `independently_verified` | Never fakes independent verification |
| **`tier0_chat_only`** | Pure web chat without local shell or state-machine tool | Manual sequential text steps | Declare `enforcement: best_effort_text_only`; keep lightweight text ledger; do not claim deterministic enforcement or independent isolation | Honest exit and narrowed claim |

## 4. Compact Plan Contract & Honest Security Boundaries

```text
PlanSpec:
  goal: string
  root_budget: { max_transitions: int >= 1, max_replans: int >= 0, max_node_attempts: int >= 1 }
  nodes[2..6]:
    node_id, depends_on[], skill_ref (catalog whitelist or null for native task),
    node_role (worker | verifier_gate), input_artifacts[], unique output_artifact,
    isolation_mode (none | fresh_context_required),
    effect_class (reversible_local | irreversible_gate),
    required_standing (self_reported | deterministic_passed | independently_verified),
    declarative_checks (zero-exec JSON predicates) | inline verify(frozenCtx) | opt-in verifier_cmd,
    when (optional frozen-context guard on upstream artifacts/standings),
    max_attempts (1..root_budget.max_node_attempts),
    revise_target (optional reversible ancestor node_id; cannot span irreversible_gate)
```

### Honest Security Boundary Disclosure
- **Local shared-workspace boundary (detective, not root-proof)**: When state files live in the same writable filesystem as the host Agent, hash verification, lockfiles, and append-only receipts provide strong **detective** protection against drift, skipped gates, concurrent races, and accidental spec edits — not absolute prevention against a malicious root-equivalent actor with unrestricted filesystem write access.
- **Adversarial / high-assurance external-server upgrade REQUIRES protocol authentication**: Moving the state machine behind an external read-only MCP/remote server alone is **insufficient** while the protocol trusts self-attested caller flags (`--tier`, `--isolation-honored`, `--by`). Production adversarial hardening **must extend the transport/protocol** with (a) runner-brokered isolation attestation (the server or trusted orchestrator spawns the isolated context and signs the token), and (b) an out-of-band authenticated owner channel for `approve`.
- **Zero-eval JSON vs. executable typed plans**: Executable typed plans (`.ts`) load module code during kernel invocation — even with import restrictions (`sm.ts` and safe built-ins only), treat `.ts` plans as **Clean-Context trusted code** authored strictly before ingesting untrusted inputs. For strict zero-code-evaluation loading, use `.json` plans with built-in `declarative_checks` and leave external `verifier_cmd` disabled.
