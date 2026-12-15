import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SM = path.join(ROOT, "sm.ts");
const SKILLS_CATALOG = path.resolve(ROOT, "..", "..");

function runSm(args: string[]): { rc: number; out: Record<string, any> } {
  const proc = spawnSync(process.execPath, [SM, ...args], { cwd: ROOT, encoding: "utf8" });
  let out: Record<string, any>;
  try {
    out = JSON.parse(proc.stdout);
  } catch (err) {
    throw new Error(`Non-JSON output (rc=${proc.status}): stdout=${JSON.stringify(proc.stdout)} stderr=${JSON.stringify(proc.stderr)}`, { cause: err });
  }
  return { rc: proc.status ?? 1, out };
}

function withTemp(fn: (base: string, cat: string, sdir: string) => void): void {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sm-ts-test-")));
  try {
    const cat = path.join(base, "skills");
    for (const s of ["skill-a", "skill-b", "skill-c", "skill-d"]) {
      const d = path.join(cat, s);
      fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(path.join(d, "SKILL.md"), `---\nname: ${s}\ndescription: test\n---\n`, "utf8");
    }
    fn(base, cat, path.join(base, ".sm"));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

function writeTsPlan(base: string, name: string, body: string): string {
  const p = path.join(base, name);
  const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
  fs.writeFileSync(p, `import { definePlan } from "${relSm}";\nexport default definePlan(${body});\n`, "utf8");
  return p;
}

const STANDARD_TS_BODY = `{
  goal: "Test typed TS orchestration",
  root_budget: { max_transitions: 10, max_replans: 2, max_node_attempts: 2 },
  nodes: [
    {
      node_id: "n1",
      depends_on: [],
      skill_ref: "skill-a",
      input_artifacts: [],
      output_artifact: "a1",
      isolation_mode: "none",
      effect_class: "reversible_local",
      required_standing: "deterministic_passed",
      verify: ({ content }) => content.includes("PASS") ? { ok: true, summary: "keyword ok" } : { ok: false, reason: "missing PASS" },
      max_attempts: 2,
      revise_target: null,
    },
    {
      node_id: "n2",
      depends_on: ["n1"],
      skill_ref: "skill-b",
      input_artifacts: ["a1"],
      output_artifact: "a2",
      isolation_mode: "fresh_context_required",
      effect_class: "reversible_local",
      required_standing: "independently_verified",
      max_attempts: 2,
      revise_target: "n1",
    },
    {
      node_id: "n3",
      depends_on: ["n1", "n2"],
      skill_ref: "skill-c",
      input_artifacts: ["a1", "a2"],
      output_artifact: "a3",
      isolation_mode: "none",
      effect_class: "reversible_local",
      required_standing: "self_reported",
      max_attempts: 2,
      revise_target: null,
    },
  ],
}`;

test("happy path + cross-agent handoff with inline TS verify", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    assert.equal(runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    // Agent A finishes n1
    const nxt1 = runSm(["next", "--state-dir", sdir]).out;
    assert.deepEqual(nxt1.ready_nodes.map((n: any) => n.node_id), ["n1"]);
    const st1 = runSm(["start", "--node", "n1", "--host", "agent-a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "PASS: design spec", "utf8");
    const adv1 = runSm(["advance", "--node", "n1", "--token", String(st1.fencing_token), "--artifact", a1, "--state-dir", sdir]).out;
    assert.equal(adv1.receipt.checks_run.kind, "inline_ts_verify");
    assert.equal(adv1.receipt.checks_run.passed, true);
    assert.equal(adv1.receipt.axes.standing_axis, "deterministic_passed");

    // Agent B resumes purely from disk state
    const nxt2 = runSm(["next", "--state-dir", sdir]).out;
    assert.deepEqual(nxt2.ready_nodes.map((n: any) => n.node_id), ["n2"]);
    const st2 = runSm(["start", "--node", "n2", "--host", "agent-b", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a2 = path.join(base, "a2.md");
    fs.writeFileSync(a2, "Verified cleanly", "utf8");
    const adv2 = runSm(["advance", "--node", "n2", "--token", String(st2.fencing_token), "--artifact", a2, "--isolation-honored", "true", "--state-dir", sdir]).out;
    assert.equal(adv2.receipt.axes.standing_axis, "independently_verified");

    const st3 = runSm(["start", "--node", "n3", "--host", "agent-b", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const a3 = path.join(base, "a3.md");
    fs.writeFileSync(a3, "Summary", "utf8");
    const adv3 = runSm(["advance", "--node", "n3", "--token", String(st3.fencing_token), "--artifact", a3, "--state-dir", sdir]).out;
    assert.equal(adv3.next.run_status, "DONE");

    const receipts = fs.readFileSync(path.join(sdir, "receipts.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const hosts = new Set(receipts.map((r) => r.actor_host).filter(Boolean));
    assert.deepEqual(hosts, new Set(["agent-a", "agent-b"]));
  });
});

test("conditional when() branch skips node and downstream cleanly to DONE", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "cond.ts", `{
      goal: "Conditional routing",
      root_budget: { max_transitions: 6, max_replans: 1, max_node_attempts: 2 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "a1" },
        {
          node_id: "opt",
          depends_on: ["n1"],
          skill_ref: "skill-b",
          input_artifacts: ["a1"],
          output_artifact: "a2",
          when: ({ artifacts }) => artifacts.a1?.provenance_tier === "untrusted_external",
        },
        { node_id: "after_opt", depends_on: ["opt"], skill_ref: "skill-c", output_artifact: "a3" },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);
    const st1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "internal artifact", "utf8");
    const adv1 = runSm(["advance", "--node", "n1", "--token", String(st1.fencing_token), "--artifact", a1, "--state-dir", sdir]).out;
    assert.equal(adv1.next.run_status, "DONE");
    const state = JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8"));
    assert.equal(state.nodes.opt.execution_axis, "skipped_branch");
    assert.equal(state.nodes.after_opt.execution_axis, "skipped_branch");
  });
});

test("rejects unauthorized relative import inside plan .ts", () => {
  withTemp((base, cat, sdir) => {
    fs.writeFileSync(path.join(base, "rogue.ts"), "export const x = 1;\n", "utf8");
    const bad = path.join(base, "bad.ts");
    const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
    fs.writeFileSync(bad, `import { definePlan } from "${relSm}";\nimport { x } from "./rogue.ts";\nexport default definePlan({ goal: String(x), root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "n1", skill_ref: "skill-a", output_artifact: "a1" }] });\n`, "utf8");
    const res = runSm(["init", "--spec", bad, "--catalog-root", cat, "--state-dir", sdir]);
    assert.notEqual(res.rc, 0);
    assert.equal(res.out.error, "UNSAFE_PLAN_IMPORT");
  });
});

test("inline verify() failure blocks promotion and logs failed axis", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const st = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "NO KEYWORD", "utf8");
    const adv = runSm(["advance", "--node", "n1", "--token", String(st.fencing_token), "--artifact", a1, "--state-dir", sdir]).out;
    assert.equal(adv.receipt.checks_run.passed, false);
    assert.equal(adv.receipt.axes.execution_axis, "failed");
    assert.equal(adv.receipt.axes.standing_axis, "disputed");
    assert.deepEqual(adv.next.ready_nodes.map((n: any) => n.node_id), ["n1"]);
  });
});

test("rejects DAG cycle, untrusted skill, and path traversal", () => {
  withTemp((base, cat, sdir) => {
    const cyc = writeTsPlan(base, "cyc.ts", `{ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", depends_on: ["b"], skill_ref: "skill-a", output_artifact: "oa" }, { node_id: "b", depends_on: ["a"], skill_ref: "skill-b", output_artifact: "ob" }] }`);
    assert.equal(runSm(["init", "--spec", cyc, "--catalog-root", cat, "--state-dir", sdir]).out.error, "DAG_CYCLE");

    const esc = writeTsPlan(base, "esc.ts", `{ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", skill_ref: "../escape", output_artifact: "oa" }] }`);
    assert.equal(runSm(["init", "--spec", esc, "--catalog-root", cat, "--state-dir", sdir]).out.error, "INVALID_SKILL_REF");

    const unk = writeTsPlan(base, "unk.ts", `{ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", skill_ref: "ghost-skill", output_artifact: "oa" }] }`);
    assert.equal(runSm(["init", "--spec", unk, "--catalog-root", cat, "--state-dir", sdir]).out.error, "SKILL_NOT_IN_CATALOG");
  });
});

test("rejects illegal skip, stale fencing token, and silent spec tamper", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    assert.equal(runSm(["start", "--node", "n2", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out.error, "UNMET_DEPENDENCIES");

    const st = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "PASS", "utf8");
    const badTok = runSm(["advance", "--node", "n1", "--token", "999", "--artifact", a1, "--state-dir", sdir]);
    assert.equal(badTok.out.error, "STALE_FENCING_TOKEN");
    assert.equal(badTok.out.expected_token, st.fencing_token);

    fs.appendFileSync(spec, "\n// tamper\n");
    assert.equal(runSm(["next", "--state-dir", sdir]).out.error, "TAMPER_DETECTED");
  });
});

test("isolation honesty and tainted provenance block independently_verified", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const st1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "PASS", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(st1.fencing_token), "--artifact", a1, "--state-dir", sdir]);

    const st2 = runSm(["start", "--node", "n2", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const a2 = path.join(base, "a2.md");
    fs.writeFileSync(a2, "same-session check", "utf8");
    const adv1 = runSm(["advance", "--node", "n2", "--token", String(st2.fencing_token), "--artifact", a2, "--isolation-honored", "false", "--state-dir", sdir]).out;
    assert.ok(adv1.receipt.degradation_flags.includes("isolation_degraded"));
    assert.notEqual(adv1.receipt.axes.standing_axis, "independently_verified");

    const st3 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const adv2 = runSm(["advance", "--node", "n2", "--token", String(st3.fencing_token), "--artifact", a2, "--isolation-honored", "true", "--provenance", "untrusted_external", "--state-dir", sdir]).out;
    assert.ok(adv2.receipt.degradation_flags.includes("tainted_provenance"));
    assert.equal(adv2.next.run_status, "HALTED_BUDGET");
  });
});

test("bounded revise loop resets target with feedback and halts at max_attempts", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);

    const st1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "PASS v1", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(st1.fencing_token), "--artifact", a1, "--state-dir", sdir]);

    const st2 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a2 = path.join(base, "a2.md");
    fs.writeFileSync(a2, "Counterexample 1", "utf8");
    const adv1 = runSm(["advance", "--node", "n2", "--token", String(st2.fencing_token), "--artifact", a2, "--outcome", "disputed", "--isolation-honored", "true", "--state-dir", sdir]).out;
    assert.equal(adv1.receipt.loop_action, "reset_revise_target:n1");
    assert.equal(adv1.next.ready_nodes[0].node_id, "n1");
    assert.equal(adv1.next.ready_nodes[0].revision_feedback.artifact_id, "a2");

    const st3 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    fs.writeFileSync(a1, "PASS v2", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(st3.fencing_token), "--artifact", a1, "--state-dir", sdir]);

    const st4 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    fs.writeFileSync(a2, "Counterexample 2", "utf8");
    const adv2 = runSm(["advance", "--node", "n2", "--token", String(st4.fencing_token), "--artifact", a2, "--outcome", "disputed", "--isolation-honored", "true", "--state-dir", sdir]).out;
    assert.equal(adv2.receipt.loop_action, "halted_loop_cap");
    assert.equal(adv2.next.run_status, "HALTED_BUDGET");
  });
});

test("replan caches unchanged nodes, invalidates changed verify(), keeps monotonic budget, blocks escalation", () => {
  withTemp((base, cat, sdir) => {
    const spec1 = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec1, "--catalog-root", cat, "--state-dir", sdir]);

    const st1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "PASS v1", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(st1.fencing_token), "--artifact", a1, "--state-dir", sdir]);

    const reason = path.join(base, "reason.md");
    fs.writeFileSync(reason, "Scope update", "utf8");

    // Block budget escalation
    const bad = writeTsPlan(base, "bad.ts", `{ goal: "g", root_budget: { max_transitions: 50, max_replans: 5, max_node_attempts: 9 }, nodes: [{ node_id: "n1", skill_ref: "skill-a", output_artifact: "a1", max_attempts: 5 }] }`);
    assert.equal(runSm(["replan", "--spec", bad, "--reason", reason, "--state-dir", sdir]).out.error, "BUDGET_ESCALATION");

    // Replan v2: n1 identical (cached), n3 replaced by n4, max_transitions tries jumping to 99 (clamped to 9)
    const spec2 = writeTsPlan(base, "plan_v2.ts", STANDARD_TS_BODY.replace("max_transitions: 10", "max_transitions: 99").replace('"n3"', '"n4"').replace('"a3"', '"a4"'));
    const rep = runSm(["replan", "--spec", spec2, "--reason", reason, "--state-dir", sdir]).out;
    assert.deepEqual(rep.receipt.cached_nodes, ["n1"]);
    assert.equal(rep.receipt.budget_remaining.transitions_remaining, 9);
    assert.equal(rep.receipt.budget_remaining.replans_remaining, 1);

    // Replan v3: change n1 verify() body -> cache MUST invalidate
    const spec3 = writeTsPlan(base, "plan_v3.ts", STANDARD_TS_BODY.replace('"PASS"', '"STRICT_PASS"'));
    const rep3 = runSm(["replan", "--spec", spec3, "--reason", reason, "--state-dir", sdir]).out;
    assert.deepEqual(rep3.receipt.cached_nodes, []);
    assert.equal(rep3.receipt.budget_remaining.replans_remaining, 0);
    assert.deepEqual(rep3.next.ready_nodes.map((n: any) => n.node_id), ["n1"]);
  });
});

test("irreversible_gate blocks until approve and rolls back on reject", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "gate.ts", `{ goal: "release", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "deploy", skill_ref: "skill-a", output_artifact: "rel", effect_class: "irreversible_gate" }] }`);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const st = runSm(["start", "--node", "deploy", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const art = path.join(base, "rel.md");
    fs.writeFileSync(art, "release", "utf8");
    const adv = runSm(["advance", "--node", "deploy", "--token", String(st.fencing_token), "--artifact", art, "--state-dir", sdir]).out;
    assert.equal(adv.next.run_status, "BLOCKED_GATE");
    const app = runSm(["approve", "--node", "deploy", "--decision", "approve", "--by", "owner", "--state-dir", sdir]).out;
    assert.equal(app.next.run_status, "DONE");

    const sdir2 = path.join(base, ".sm2");
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir2]);
    const st2 = runSm(["start", "--node", "deploy", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir2]).out;
    runSm(["advance", "--node", "deploy", "--token", String(st2.fencing_token), "--artifact", art, "--state-dir", sdir2]);
    const rej = runSm(["approve", "--node", "deploy", "--decision", "reject", "--by", "owner", "--state-dir", sdir2]).out;
    assert.equal(rej.next.run_status, "ABORTED");
  });
});

test("post-verification artifact disk tampering blocks downstream", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "plan_v1.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const st = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "PASS original", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(st.fencing_token), "--artifact", a1, "--state-dir", sdir]);

    fs.writeFileSync(a1, "SILENT CORRUPTION", "utf8");
    assert.equal(runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out.error, "UNMET_DEPENDENCIES");
  });
});

test("JSON plan backwards compatibility + external verifier_cmd", () => {
  withTemp((base, cat, sdir) => {
    const jp = path.join(base, "plan.json");
    fs.writeFileSync(jp, JSON.stringify({
      goal: "JSON zero-eval plan",
      root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 },
      nodes: [{
        node_id: "n1",
        skill_ref: "skill-a",
        output_artifact: "a1",
        required_standing: "deterministic_passed",
        verifier_cmd: [process.execPath, "-e", "const fs=require('node:fs'); process.exit(fs.readFileSync(process.argv[1],'utf8').includes('OK')?0:1)", "{artifact}"],
      }],
    }), "utf8");
    assert.equal(runSm(["init", "--spec", jp, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);
    const st = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "OK json check", "utf8");
    const adv = runSm(["advance", "--node", "n1", "--token", String(st.fencing_token), "--artifact", a1, "--state-dir", sdir]).out;
    assert.equal(adv.receipt.checks_run.kind, "verifier_cmd");
    assert.equal(adv.next.run_status, "DONE");
  });
});

test("real workspace ../skills catalog validates examples/probe1_plan.ts", () => {
  if (!fs.existsSync(SKILLS_CATALOG)) return;
  const sdir = fs.mkdtempSync(path.join(os.tmpdir(), "sm-ts-ws-"));
  try {
    const res = runSm(["init", "--spec", path.join(ROOT, "examples", "probe1_plan.ts"), "--catalog-root", SKILLS_CATALOG, "--state-dir", sdir]);
    assert.equal(res.rc, 0, JSON.stringify(res.out));
    assert.deepEqual(res.out.topo_order, ["design", "adversarial_verify", "plain_brief"]);
  } finally {
    fs.rmSync(sdir, { recursive: true, force: true });
  }
});
