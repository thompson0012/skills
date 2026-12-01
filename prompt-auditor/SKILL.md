---
name: prompt-auditor
description: Audits, diagnoses, compresses, refactors, and model-upgrades rule-level semantics of existing prompts, system prompts, SKILL content, and human-AI SOPs while protecting authorized contracts. Use when reviewing an existing artifact, removing anti-patterns, diagnosing injection or cache risks, or deciding what to keep after models, tools, data sources, or policies change. Do NOT use for greenfield prompts or briefs (use prompt-translator), full L1/L2/L3 or trigger/eval/scripts topology redesign (use skill-architect), or direct project execution.
---

# prompt-auditor

## Core Principles

1. **Authorized Contracts Survive Capability Changes**: Active `SPEC` comes from valid authority, policy, or business contracts. Model strength and no-gain ablations do not revoke it; experiments may support an amendment request but cannot grant amendment authority.
2. **Unknown Is Not Guilty—or Permanent**: Unknown provenance is neither proof of `COMP` nor a reason for permanent retention. Static review can expose contradictions, missing pieces, and risks; it cannot by itself prove net harm or that no external tests ever existed.
3. **Origin ≠ Present Need**: Record why a rule was added separately from whether it earns its place now. Use primary/secondary tags and extract active invariants before changing the surrounding procedure.
4. **Default Reversible**: Do not delete on model assumptions or neatness. Convert uncertain changes into explicit lifecycle decisions with non-regression criteria, evidence status, and single-point rollback.

## Audit Workflow

1. **Identify Mode, Risk & One Primary**:
   - **Quality Refactor**: Fix `DEBT`, `DUP`, and counterproductive procedures while preserving active `SPEC`.
   - **Upgrade / Assumption Shift**: Recheck present need, verify `STALE` facts, isolate pre-existing `DEBT`, and assess capability opportunities. Any claimed capability, reliability, cost, or autonomy gain requires evidence; otherwise label it a hypothesis.
   - This skill owns rule-level semantic audits of existing artifacts. `skill-architect` owns full L1/L2/L3, trigger/eval/scripts topology, and cross-skill architecture. For mixed requests, choose one primary from the main deliverable and consult the other without double-hijacking.
   - Inspect available authority, workspace context, tests, and history. State assumptions and proceed with a bounded audit when facts are missing; never invent target models, limits, or results.
2. **Tag & Extract Invariants**:
   - `SPEC`: Currently authorized business/domain rules, policies, permissions, output contracts, and priority order. If policy is revoked, update only from the authorized replacement; preserve unaffected contracts.
   - `COMP`: A workaround with evidence of its compensatory origin. Fixed numbers, repetition, style, or old wording alone do not prove `COMP`; unresolved procedures remain `HYPOTHESIS` or optional `DEFAULT`.
   - `STALE`: Verified outdated names, limits, APIs, dates, rates, roles, or revoked policies. Update only from supplied or verified target facts.
   - `DEBT`: Missing failure exits, weak trust boundaries, conditional cache-hostile ordering, or deterministic work left to prose. `DUP`: redundant repetition. `CONFLICT`: unresolved contradictions—surface rather than silently choosing.
   - Assign `primary_tag` plus optional `secondary_tags`; separate active invariants from procedures before editing either.
3. **Apply the Reversible Lifecycle**:
   - `unexecuted_candidate`: A proposed change with no behavioral execution yet; do not call it safely removable.
   - `inconclusive+next_probe`: Evidence is insufficient or mixed; name the smallest discriminating next probe and review trigger.
   - `executed_retain_or_repair`: Executed evidence supports retention or repair, including a failed ablation; roll back only the offending edit.
   - `approved_removal`: Predefined non-regression checks passed and required authority was obtained. Unknown history may use same-environment with/without ablation plus edge/adversarial regression; high-risk or irreversible removal always requires the valid owner/safety gate.
4. **Rewrite & Report Proportionately**: Preserve active `SPEC` and safety/compliance rules. Audit-only requests do not automatically receive a full rewrite; scale classification, evidence, diff, and proposed checks to the request. Distinguish supplied evidence, executed checks, and unexecuted proposals. Load `references/audit-rubric.md` for the evidence protocol, classification traps, cache/injection caveats, SOPs, and rollback details.
