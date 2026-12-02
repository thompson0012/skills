---
name: prompt-translator
description: Drafts new prompts, system prompts, agent instructions, reusable prompt templates, and sub-agent delegation briefs from rough or spoken intent. Use when the user wants instructions written for an AI model or agent, or asks how to prompt a model reliably. For an existing prompt, skill, or SOP to review or upgrade, use prompt-auditor; for a new Agent Skill package, use skill-architect; when the user wants the task itself done, do it directly.
---

# prompt-translator

Write each prompt or brief as an executable contract for a capable colleague with zero context: strong at reasoning, blind to the owner's business rules, risk boundaries, and environment. Spend words on what only the owner knows. The main deliverable picks one primary owner; consult the sibling skill for the rest.

## Target Model and Inputs

The target model is a contract input. Take it from the request, then from the environment (workspace config, SDK calls, model IDs); otherwise write model-agnostic contracts and say so in the deliverable's assumptions. When a vendor or model is named, load `references/target-models.md` and apply that vendor's current guidance, citing what you used.

Read accessible workspace files, schemas, and configs before asking for them. Deliver a usable draft on the first turn with conservative defaults. Use `{{variable}}` slots for runtime-injected or genuinely unknown values, and write known one-off values concretely. Ask up front only when an answer changes safety, success criteria, permissions, or architecture and no conservative default covers it; batch those questions, each with a recommended default.

## Risk and Safety Contracts

Scale controls to consequence. Risk, complexity, reuse, autonomy, and ceremony are separate axes, and the highest applicable risk sets the controls.

- **Light** (low consequence, one-off or internal, no consequential side effects): a crisp, ready-to-use prompt.
- **Standard** (reusable templates, business or external data, human-reviewed output): explicit assumptions, stable instructions separated from dynamic inputs, and proportionate verification scenarios.
- **Full** (money, policy, PII, destructive or irreversible effects): least-privilege tool scopes, parameter validation, stop and retry budgets, failure exits, and monitoring. Gate each consequential or irreversible action with code or permission controls plus the human approval its policy requires, and let read-only and reversible steps run within their scopes.

For Standard and Full, load `references/contract-and-eval.md` to check the contract and design its evaluation.

Wrap untrusted or external input in clear delimiters with a rule to treat its contents as data. Delimiters are a prompt-layer mitigation; the real boundary is tool scope, parameter validation, and side-effect control.

Business and policy contracts (`SPEC`) outrank model-crutch patches (`COMP`). Valid owners and policies change a `SPEC`; experiments inform procedures, `COMP`, and optional defaults.

## Drafting Defaults

1. **Success criteria and failure exits**: Define observable completion conditions and the behavior for missing, ambiguous, or out-of-scope input: ask, mark unknown or null, or escalate to human review.
2. **Context over method**: Spend tokens on domain definitions, authority limits, conflict precedence (safety, compliance, and factual accuracy before style), and checks that code or schemas can enforce. State the outcome and let the model plan; prescribe steps only where order matters to correctness. Write at normal volume.
3. **Static first for reused prompts**: Put stable rules, schemas, and examples before dynamic `{{context}}` and `{{user_input}}`. Claim prefix-caching benefits only where the provider supports caching and you have measured them.
4. **Examples and reviewability**: Add few-shot examples when rules alone cannot pin a format or subtle edge case, and label them illustrative. Structure human-reviewed output so conclusions, evidence and assumptions, and review items are easy to check.

For sub-agent briefs, load `references/subagent-brief.md`.
