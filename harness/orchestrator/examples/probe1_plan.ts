import { definePlan } from "../sm.ts";

const REQUIRED_SECTIONS = ["Regime", "One-Way", "Invariants", "Falsification Contract"] as const;

export default definePlan({
  goal: "Design a minimal idempotent webhook delivery contract, independently falsify it, and produce a plain-language summary of accepted trade-offs.",
  root_budget: {
    max_transitions: 10,
    max_replans: 2,
    max_node_attempts: 3,
  },
  nodes: [
    {
      node_id: "design",
      depends_on: [],
      skill_ref: "design-architect",
      node_role: "worker",
      input_artifacts: [],
      output_artifact: "design_spec",
      isolation_mode: "none",
      effect_class: "reversible_local",
      required_standing: "deterministic_passed",
      verify: ({ content }) => {
        const lower = content.toLowerCase();
        const missing = REQUIRED_SECTIONS.filter((s) => !lower.includes(s.toLowerCase()));
        if (missing.length > 0) return { ok: false, reason: `Missing required sections: ${missing.join(", ")}` };
        if (content.trim().length < 200) return { ok: false, reason: `Too short (${content.trim().length} < 200 chars)` };
        return { ok: true, summary: `All ${REQUIRED_SECTIONS.length} required sections present (${content.length} chars)` };
      },
      max_attempts: 2,
      revise_target: null,
    },
    {
      node_id: "adversarial_verify",
      depends_on: ["design"],
      skill_ref: "adversarial-verifier",
      node_role: "verifier_gate",
      input_artifacts: ["design_spec"],
      output_artifact: "verification_report",
      isolation_mode: "fresh_context_required",
      effect_class: "reversible_local",
      required_standing: "independently_verified",
      max_attempts: 2,
      revise_target: "design",
    },
    {
      node_id: "plain_brief",
      depends_on: ["design", "adversarial_verify"],
      skill_ref: "plain-explainer",
      node_role: "worker",
      input_artifacts: ["design_spec", "verification_report"],
      output_artifact: "executive_brief",
      isolation_mode: "none",
      effect_class: "reversible_local",
      required_standing: "self_reported",
      when: ({ standings }) => standings.adversarial_verify === "independently_verified",
      max_attempts: 2,
      revise_target: null,
    },
  ],
});
