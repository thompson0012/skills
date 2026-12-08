---
name: prompt-translator
description: Translates rough intent or system requirements into executable AI contracts — prompts, system prompts, agent specifications, reusable templates, and sub-agent delegation briefs — architected across their end-to-end lifecycle so value compounds as models upgrade. Use when designing new instructions, system boundaries, or delegation briefs for an AI model or agent, or deciding how to prompt a model reliably. Not for rule-by-rule auditing or upgrading an existing prompt or SOP, packaging a multi-file Agent Skill, or executing the underlying task directly.
---

# prompt-translator

Compile human intent into a minimal, upgrade-ready contract for a super-capable colleague with zero private context: encode only what intelligence cannot deduce — the owner's rules, trade-offs, boundaries, and exits — and let model capability supply the reasoning.

## Authority and Consequence Contracts

- **Consequence sets controls**: Risk, complexity, reuse, autonomy, and ceremony are independent axes; the highest applicable risk sets the controls:
  - **Light** (low consequence, reversible, no material side effects): a crisp, ready-to-use prompt on turn one with zero ceremony.
  - **Standard** (reusable templates, business or external data, human-reviewed output): explicit assumptions, separable provenance, static-before-dynamic layout where helpful, and proportionate verification scenarios.
  - **Full** (money, policy, legal, PII, privileged, destructive, or irreversible effects): least-privilege tool scopes, deterministic validation, stop/retry budgets, failure exits, and monitoring. Gate consequential or irreversible runtime actions via code/permission controls plus policy-required human approval; keep authoring/deployment policy review separate from runtime execution, and let read-only or reversible steps run autonomously within their scopes.
- **Security lives at execution boundaries**: Isolate untrusted, user, or retrieved input in clear delimiters as data — never as instructions. Delimiters are only a prompt-layer signal; the real security boundary is tool scope, parameter validation, and downstream side-effect control.
- **Owner authority and epistemic honesty**: Owner business and policy contracts (`SPEC`) outrank working defaults (`DEFAULT`) and model-specific workarounds (`COMP`); only valid owners or authorized policies amend a `SPEC`. Never claim unmeasured capability, cost, latency, or prefix-caching gains, and never present structural review as behavioral proof.

## Prompt Architecture Ontology

- **4-Layer Enforcement Stack**: Allocate every constraint to the strongest layer that can hold it before writing prose:
  1. **Code / Tools**: deterministic math, schema/parameter validation, permissions, idempotency, irreversible action gates.
  2. **Platform / API**: structured output schemas, strict tool definitions, native system/developer roles, native reasoning/effort controls.
  3. **Prompt Contract**: only the **Irreducible Delta** — domain ontology, observable outcome, conflict precedence (`safety / compliance / factual fidelity > task completion > style`), trust boundaries, and explicit exits for missing, ambiguous, conflicting, or out-of-scope input (`ask`, `null`/`unknown`, `refuse`, or `escalate`).
  4. **Human Authority**: policy ownership, conflict arbitration, high-consequence approvals, release sign-off.
- **End-to-End Lifecycle**: Architect every prompt for its full life, scaling visible artifacts to consequence: **Intent** (single coherent outcome, hidden trade-offs, fixed facts vs. runtime slots) → **Allocation** (4-layer stack & trust/autonomy boundaries) → **Contract** (outcomes & invariants over scripted choreography) → **Verification** (deterministic + boundary/adversarial checks) → **Evolution** (provenance-by-construction keeping `SPEC`, `DEFAULT`, and dated `COMP` separable so model upgrades compound quality without rewrites).

## Authoring and Adaptation Defaults

- **Contract over choreography**: State observable completion criteria, invariants, and value precedence; let the target model plan how to reach the outcome. Prescribe step order only when sequence affects correctness, omit scripted chain-of-thought for models that reason internally unless an audit trail is required, and write at normal volume.
- **Concrete facts, bounded slots, static first**: Inspect accessible workspace files, schemas, and configs before asking (operate shell-free when none exist). Keep known one-off values concrete; reserve `{{variable}}` slots for runtime-injected or genuinely unknown values. For reused prompts, place stable contracts, schemas, and examples before dynamic inputs when it aids clarity or maintenance — claiming prefix-caching benefits only where supported and measured.
- **Examples and reviewability**: Add few-shot examples only where rules alone cannot pin subtle edge cases, and mark them illustrative. Structure human-reviewed output so conclusions, assumptions/evidence, and review items verify cleanly.
- **On-demand L3 references**: Load `references/lifecycle-architecture.md` for `Standard`/`Full` systems or verification/evolution design; `references/target-models.md` when a target vendor, model, or API surface is named; `references/subagent-brief.md` for sub-agent or multi-agent delegation briefs.

## Failure Exits

- **Blocking ambiguity or missing context**: Deliver a usable first-turn draft with explicit conservative defaults and `unknown` markers for genuinely missing facts (never invent policies, thresholds, paths, or values). Ask up front only when an answer changes safety, permissions, success criteria, or architecture and no conservative default covers it — batch those questions with a recommended default each.
- **Conflicting requirements**: Surface direct conflicts between user goals, policies, or constraints with source attribution and leave resolution to the owner; never silently blend or override an active `SPEC`.
- **Unverified target or missing enforcement layer**: When no target model or API is specified, deliver a model-agnostic contract and state that assumption; when a named target's primary documentation cannot be verified at run time, label any model-specific adjustment as training knowledge that may be stale. When a `Full`-tier runtime lacks deterministic code or permission enforcement, fail closed before consequential side effects and declare the missing execution boundary explicitly.
