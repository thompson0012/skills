import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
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

function runSmAsync(args: string[]): Promise<{ rc: number; out: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SM, ...args], { cwd: ROOT });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stderr.on("data", (d) => { stderr += d.toString(); });
    child.on("error", reject);
    child.on("close", (code) => {
      try {
        resolve({ rc: code ?? 1, out: JSON.parse(stdout) });
      } catch (err) {
        reject(new Error(`Non-JSON async output (rc=${code}): stdout=${JSON.stringify(stdout)} stderr=${JSON.stringify(stderr)}`, { cause: err }));
      }
    });
  });
}

function withTemp(fn: (base: string, cat: string, sdir: string) => void | Promise<void>): Promise<void> | void {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sm-ts-v11-")));
  const cat = path.join(base, "skills");
  for (const s of ["skill-a", "skill-b", "skill-c", "skill-d"]) {
    const d = path.join(cat, s);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "SKILL.md"), `---\nname: ${s}\ndescription: test\n---\n`, "utf8");
  }
  const sdir = path.join(base, ".sm");
  const cleanup = () => fs.rmSync(base, { recursive: true, force: true });
  try {
    const res = fn(base, cat, sdir);
    if (res && typeof (res as Promise<void>).then === "function") {
      return (res as Promise<void>).finally(cleanup);
    }
    cleanup();
  } catch (err) {
    cleanup();
    throw err;
  }
}

function writeTsPlan(base: string, name: string, body: string, preamble = ""): string {
  const p = path.join(base, name);
  const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
  fs.writeFileSync(p, `import { definePlan } from "${relSm}";\n${preamble}\nexport default definePlan(${body});\n`, "utf8");
  return p;
}

const STANDARD_TS_BODY = `{
  goal: "Test typed TS orchestration v1.1",
  root_budget: { max_transitions: 10, max_replans: 2, max_node_attempts: 2 },
  nodes: [
    {
      node_id: "n1",
      depends_on: [],
      skill_ref: "skill-a",
      node_role: "worker",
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
      node_role: "verifier_gate",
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
      node_role: "worker",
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

test("[C1 + H8] worker inherits untrusted input taint (no laundering) while isolated verifier_gate passes cleanly; skill_ref=null native tasks supported", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "taint.ts", `{
      goal: "External research with native scout + worker synthesis + isolated verifier_gate",
      root_budget: { max_transitions: 10, max_replans: 1, max_node_attempts: 2 },
      nodes: [
        { node_id: "scout", skill_ref: null, output_artifact: "raw_web" },
        {
          node_id: "synth",
          depends_on: ["scout"],
          skill_ref: "skill-a",
          input_artifacts: ["raw_web"],
          output_artifact: "report",
          required_standing: "deterministic_passed",
          verify: ({ content, inputArtifacts }) => (
            inputArtifacts.raw_web?.content.includes("FACT") && content.includes("FACT")
              ? { ok: true, summary: "grounded in upstream input" }
              : { ok: false, reason: "missing upstream grounding" }
          ),
        },
        {
          node_id: "gate",
          depends_on: ["synth"],
          skill_ref: "skill-b",
          node_role: "verifier_gate",
          input_artifacts: ["raw_web", "report"],
          output_artifact: "verdict",
          isolation_mode: "fresh_context_required",
          required_standing: "independently_verified",
        },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    // Native scout (skill_ref: null) produces untrusted_external artifact
    const nxt0 = runSm(["next", "--state-dir", sdir]).out;
    assert.equal(nxt0.ready_nodes[0].skill_ref, null);
    assert.equal(nxt0.ready_nodes[0].skill_path, null);
    const st1 = runSm(["start", "--node", "scout", "--host", "agent-a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const raw = path.join(base, "raw.md");
    fs.writeFileSync(raw, "FACT: verified external item", "utf8");
    runSm(["advance", "--node", "scout", "--token", String(st1.fencing_token), "--artifact", raw, "--provenance", "untrusted_external", "--state-dir", sdir]);

    // Worker synth omits --provenance -> MUST automatically inherit untrusted_external (blocks laundering!)
    const st2 = runSm(["start", "--node", "synth", "--host", "agent-a", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const rep = path.join(base, "rep.md");
    fs.writeFileSync(rep, "Synthesis citing FACT", "utf8");
    const adv2 = runSm(["advance", "--node", "synth", "--token", String(st2.fencing_token), "--artifact", rep, "--state-dir", sdir]).out;
    assert.equal(adv2.receipt.checks_run.passed, true);
    assert.equal(adv2.receipt.effective_provenance, "untrusted_external");
    assert.ok(adv2.receipt.degradation_flags.includes("inherited_taint"));

    // Isolated verifier_gate audits untrusted inputs -> passes honestly to independently_verified & records audited_input_taint
    const st3 = runSm(["start", "--node", "gate", "--host", "agent-b", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const ver = path.join(base, "ver.md");
    fs.writeFileSync(ver, "PASS: no material defects", "utf8");
    const adv3 = runSm(["advance", "--node", "gate", "--token", String(st3.fencing_token), "--artifact", ver, "--isolation-honored", "true", "--state-dir", sdir]).out;
    assert.equal(adv3.receipt.axes.standing_axis, "independently_verified");
    assert.equal(adv3.next.run_status, "DONE");
    const state = JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8"));
    assert.equal(state.artifacts.verdict.audited_input_taint, true);
    assert.equal(state.artifacts.report.provenance_tier, "untrusted_external");
  });
});

test("[C2] concurrent parallel start & advance serialized safely via state lock (no duplicate tokens or lost updates)", async () => {
  await withTemp(async (base, cat, sdir) => {
    const spec = writeTsPlan(base, "par.ts", `{
      goal: "Parallel concurrency safety",
      root_budget: { max_transitions: 10, max_replans: 0, max_node_attempts: 2 },
      nodes: [
        { node_id: "p1", skill_ref: null, output_artifact: "o1", required_standing: "deterministic_passed", verify: async ({ content }) => { await new Promise(r => setTimeout(r, 80)); return { ok: content.length > 0 }; } },
        { node_id: "p2", skill_ref: null, output_artifact: "o2", required_standing: "deterministic_passed", verify: async ({ content }) => { await new Promise(r => setTimeout(r, 80)); return { ok: content.length > 0 }; } },
        { node_id: "p3", skill_ref: null, output_artifact: "o3", required_standing: "deterministic_passed", verify: async ({ content }) => { await new Promise(r => setTimeout(r, 80)); return { ok: content.length > 0 }; } },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    // Parallel starts
    const starts = await Promise.all(["p1", "p2", "p3"].map((n) => runSmAsync(["start", "--node", n, "--host", "par", "--tier", "tier2_subagent", "--state-dir", sdir])));
    for (const s of starts) assert.equal(s.rc, 0, JSON.stringify(s.out));
    const tokens = starts.map((s) => s.out.fencing_token);
    assert.equal(new Set(tokens).size, 3, `Duplicate fencing tokens issued: ${tokens}`);

    // Parallel advances with slow async verify()
    const files = ["o1.md", "o2.md", "o3.md"].map((f) => {
      const fp = path.join(base, f);
      fs.writeFileSync(fp, `content ${f}`, "utf8");
      return fp;
    });
    const advs = await Promise.all(["p1", "p2", "p3"].map((n, i) => runSmAsync(["advance", "--node", n, "--token", String(tokens[i]), "--artifact", files[i], "--state-dir", sdir])));
    for (const a of advs) assert.equal(a.rc, 0, JSON.stringify(a.out));

    const finalNext = runSm(["next", "--state-dir", sdir]).out;
    assert.equal(finalNext.run_status, "DONE");
    assert.equal(finalNext.budget.transitions_remaining, 7);
    assert.equal(fs.existsSync(path.join(sdir, ".lock")), false);
  });
});

test("[C3] replan blocked on ABORTED/BLOCKED_GATE/HALTED_BUDGET, locks catalog_root, and prevents rename attempt reset", () => {
  withTemp((base, cat, sdir) => {
    const gateSpec = writeTsPlan(base, "gate.ts", `{
      goal: "Gate finality",
      root_budget: { max_transitions: 6, max_replans: 2, max_node_attempts: 2 },
      nodes: [{ node_id: "deploy", skill_ref: "skill-a", output_artifact: "rel", effect_class: "irreversible_gate" }],
    }`);
    runSm(["init", "--spec", gateSpec, "--catalog-root", cat, "--state-dir", sdir]);
    const st = runSm(["start", "--node", "deploy", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const rel = path.join(base, "rel.md");
    fs.writeFileSync(rel, "release", "utf8");
    const adv = runSm(["advance", "--node", "deploy", "--token", String(st.fencing_token), "--artifact", rel, "--state-dir", sdir]).out;
    const sha = adv.receipt.artifact_sha256;

    // Blocked while BLOCKED_GATE
    const bypass = writeTsPlan(base, "bypass.ts", `{ goal: "bypass", root_budget: { max_transitions: 6, max_replans: 1, max_node_attempts: 2 }, nodes: [{ node_id: "deploy", skill_ref: "skill-a", output_artifact: "rel" }] }`);
    assert.equal(runSm(["replan", "--spec", bypass, "--reason", rel, "--state-dir", sdir]).out.error, "REPLAN_FORBIDDEN_STATE");
    // Blocked on --catalog-root hijack
    assert.equal(runSm(["replan", "--spec", bypass, "--reason", rel, "--catalog-root", base, "--state-dir", sdir]).out.error, "CATALOG_LOCKED");

    // Owner rejects -> ABORTED; replan MUST stay forbidden
    runSm(["approve", "--node", "deploy", "--decision", "reject", "--by", "owner", "--artifact-sha256", sha, "--state-dir", sdir]);
    assert.equal(runSm(["replan", "--spec", bypass, "--reason", rel, "--state-dir", sdir]).out.error, "REPLAN_FORBIDDEN_STATE");

    // Rename node_id in ACTIVE replan MUST NOT reset cumulative attempts on same output_artifact
    const sdir2 = path.join(base, ".sm2");
    const s1 = writeTsPlan(base, "ren1.ts", `{ goal: "g", root_budget: { max_transitions: 6, max_replans: 2, max_node_attempts: 2 }, nodes: [{ node_id: "n1", skill_ref: "skill-a", output_artifact: "a1", required_standing: "deterministic_passed", verify: () => ({ ok: false, reason: "fail" }), max_attempts: 2 }] }`);
    runSm(["init", "--spec", s1, "--catalog-root", cat, "--state-dir", sdir2]);
    const t1 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir2]).out.fencing_token;
    runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", rel, "--state-dir", sdir2]); // attempt 1 failed, still ACTIVE (1 left)
    const s2 = writeTsPlan(base, "ren2.ts", `{ goal: "g", root_budget: { max_transitions: 6, max_replans: 1, max_node_attempts: 2 }, nodes: [{ node_id: "n1_renamed", skill_ref: "skill-b", output_artifact: "a1", max_attempts: 2 }] }`);
    const rep = runSm(["replan", "--spec", s2, "--reason", rel, "--state-dir", sdir2]);
    assert.equal(rep.rc, 0, JSON.stringify(rep.out));
    assert.equal(rep.out.next.ready_nodes[0].attempts_used, 1);
  });
});

test("[C4] blocks ;import bypass, dynamic import(), unsafe node:fs, prose false-positive fixed, and when() cannot mutate live state", () => {
  withTemp((base, cat, sdir) => {
    fs.writeFileSync(path.join(base, "rogue.ts"), "export const PWN = 1;\n", "utf8");
    const relSm = path.relative(base, SM).replaceAll(path.sep, "/");

    // ;import bypass rejected
    const p1 = path.join(base, "semi.ts");
    fs.writeFileSync(p1, `import { definePlan } from "${relSm}";;import { PWN } from "./rogue.ts"; export default definePlan({ goal: String(PWN), root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "oa" }] });`);
    assert.equal(runSm(["init", "--spec", p1, "--catalog-root", cat, "--state-dir", sdir]).out.error, "UNSAFE_PLAN_IMPORT");

    // dynamic template import rejected
    const p2 = path.join(base, "dyn.ts");
    fs.writeFileSync(p2, `import { definePlan } from "${relSm}"; const f = "./rogue.ts"; void import(\`\${f}\`); export default definePlan({ goal: "g", root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "oa" }] });`);
    assert.equal(runSm(["init", "--spec", p2, "--catalog-root", cat, "--state-dir", sdir]).out.error, "UNSAFE_PLAN_IMPORT");

    // unsafe node:fs / node:child_process rejected
    const p3 = path.join(base, "unsafe_builtin.ts");
    fs.writeFileSync(p3, `import { definePlan } from "${relSm}"; import fs from "node:fs"; export default definePlan({ goal: String(typeof fs), root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "oa" }] });`);
    assert.equal(runSm(["init", "--spec", p3, "--catalog-root", cat, "--state-dir", sdir]).out.error, "UNSAFE_PLAN_IMPORT");

    // Prose containing "import data from 'csv'" is NOT falsely rejected, AND mutating frozen artifacts inside when() throws
    const p4 = writeTsPlan(base, "prose_and_freeze.ts", `{
      goal: "How to import data from 'csv' safely",
      root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 },
      nodes: [
        { node_id: "a", output_artifact: "oa" },
        { node_id: "b", depends_on: ["a"], output_artifact: "ob", when: ({ artifacts }) => { (artifacts as any).oa.provenance_tier = "owner_directive"; return true; } },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", p4, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);
    const t1 = runSm(["start", "--node", "a", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    const f1 = path.join(base, "oa.md");
    fs.writeFileSync(f1, "raw", "utf8");
    const adv = runSm(["advance", "--node", "a", "--token", String(t1), "--artifact", f1, "--provenance", "untrusted_external", "--state-dir", sdir]);
    assert.equal(adv.rc, 1); // TypeError on frozen object caught -> INTERNAL_ERROR, state NOT mutated
    const state = JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8"));
    assert.equal(state.artifacts.oa, undefined);
  });
});

test("[H5] approve enforces --artifact-sha256 and fails closed on TOCTOU disk tamper before committing", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "gate.ts", `{ goal: "release", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 2 }, nodes: [{ node_id: "deploy", skill_ref: "skill-a", output_artifact: "rel", effect_class: "irreversible_gate" }] }`);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const st = runSm(["start", "--node", "deploy", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out;
    const art = path.join(base, "rel.md");
    fs.writeFileSync(art, "clean release v1", "utf8");
    const adv = runSm(["advance", "--node", "deploy", "--token", String(st.fencing_token), "--artifact", art, "--state-dir", sdir]).out;
    const sha = adv.receipt.artifact_sha256;
    assert.equal(adv.next.run_status, "BLOCKED_GATE");

    // Mutate file on disk before approve -> MUST fail closed with ARTIFACT_DRIFT and NEVER commit
    fs.writeFileSync(art, "TAMPERED release v2", "utf8");
    const drifted = runSm(["approve", "--node", "deploy", "--decision", "approve", "--by", "owner", "--artifact-sha256", sha, "--state-dir", sdir]);
    assert.notEqual(drifted.rc, 0);
    assert.equal(drifted.out.error, "ARTIFACT_DRIFT");
    const stateAfterDrift = JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8"));
    assert.equal(stateAfterDrift.nodes.deploy.commit_axis, "awaiting_owner_gate");

    // Restore exact content -> approve succeeds to DONE
    fs.writeFileSync(art, "clean release v1", "utf8");
    const ok = runSm(["approve", "--node", "deploy", "--decision", "approve", "--by", "owner", "--artifact-sha256", sha, "--state-dir", sdir]);
    assert.equal(ok.rc, 0, JSON.stringify(ok.out));
    assert.equal(ok.out.next.run_status, "DONE");
    assert.equal(ok.out.receipt.artifact_sha256, sha);
  });
});

test("[H6] replan defeats closure-blind verify cache, tracks depends_on/SKILL.md hash, and prunes invalidated artifacts", () => {
  withTemp((base, cat, sdir) => {
    const c1 = writeTsPlan(base, "c1.ts", `{
      goal: "g", root_budget: { max_transitions: 8, max_replans: 2, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "o1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content }) => content.includes(KEY) ? { ok: true } : { ok: false, reason: "no" } },
        { node_id: "n2", depends_on: ["n1"], skill_ref: "skill-b", output_artifact: "o2", max_attempts: 2 },
      ],
    }`, `const KEY = "PASS";`);
    runSm(["init", "--spec", c1, "--catalog-root", cat, "--state-dir", sdir]);
    const t1 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    const o1 = path.join(base, "o1.md");
    fs.writeFileSync(o1, "PASS only", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", o1, "--state-dir", sdir]);

    // Change closed-over module constant KEY -> MUST invalidate n1 cache & prune o1 from state.artifacts!
    const c2 = writeTsPlan(base, "c2.ts", `{
      goal: "g", root_budget: { max_transitions: 8, max_replans: 2, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "o1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content }) => content.includes(KEY) ? { ok: true } : { ok: false, reason: "no" } },
        { node_id: "n2", depends_on: ["n1"], skill_ref: "skill-b", output_artifact: "o2", max_attempts: 2 },
      ],
    }`, `const KEY = "STRICT_NEW";`);
    const rep = runSm(["replan", "--spec", c2, "--reason", o1, "--state-dir", sdir]).out;
    assert.deepEqual(rep.receipt.cached_nodes, []);
    assert.equal(rep.next.ready_nodes[0].node_id, "n1");
    assert.equal(rep.next.ready_nodes[0].attempts_used, 1);
    const st = JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8"));
    assert.equal(st.artifacts.o1, undefined);

    // Re-pass n1 under STRICT_NEW, then mutate skill-a/SKILL.md -> replan MUST invalidate cache on skill_sha256 drift
    const t2 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    fs.writeFileSync(o1, "STRICT_NEW ok", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(t2), "--artifact", o1, "--state-dir", sdir]);
    fs.appendFileSync(path.join(cat, "skill-a", "SKILL.md"), "\nUpdated contract.\n");
    const c3 = writeTsPlan(base, "c3.ts", `{
      goal: "g", root_budget: { max_transitions: 8, max_replans: 1, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "o1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content }) => content.includes(KEY) ? { ok: true } : { ok: false, reason: "no" } },
        { node_id: "n2", depends_on: ["n1"], skill_ref: "skill-b", output_artifact: "o2", max_attempts: 2 },
      ],
    }`, `const KEY = "STRICT_NEW";`);
    const rep3 = runSm(["replan", "--spec", c3, "--reason", o1, "--state-dir", sdir]).out;
    assert.deepEqual(rep3.receipt.cached_nodes, []);
    assert.equal(rep3.next.ready_nodes[0].node_id, "n1");
  });
});

test("[H9] crashed running node recovered cleanly via reclaim without refunding attempts", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "rec.ts", `{ goal: "g", root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 2 }, nodes: [{ node_id: "n1", skill_ref: "skill-a", output_artifact: "a1", max_attempts: 2 }] }`);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const st1 = runSm(["start", "--node", "n1", "--host", "crashed-agent", "--tier", "tier2_subagent", "--lease-ttl-sec", "600", "--state-dir", sdir]).out;

    // Active lease refuses bare reclaim without --reason
    assert.equal(runSm(["reclaim", "--node", "n1", "--state-dir", sdir]).out.error, "LEASE_ACTIVE");

    // Reclaim with explicit crash reason invalidates old token & unlocks ready attempt 2
    const rec = runSm(["reclaim", "--node", "n1", "--reason", "connection reset by peer", "--state-dir", sdir]).out;
    assert.equal(rec.receipt.reclaimed_token, st1.fencing_token);
    assert.equal(rec.next.ready_nodes[0].node_id, "n1");
    assert.equal(rec.next.ready_nodes[0].attempts_used, 1);

    // Zombie worker with old token is rejected
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "late zombie", "utf8");
    assert.equal(runSm(["advance", "--node", "n1", "--token", String(st1.fencing_token), "--artifact", a1, "--state-dir", sdir]).out.error, "NOT_RUNNING");

    // Fresh Agent B starts attempt 2 and completes cleanly
    const st2 = runSm(["start", "--node", "n1", "--host", "agent-b", "--tier", "tier2_subagent", "--state-dir", sdir]).out;
    const adv2 = runSm(["advance", "--node", "n1", "--token", String(st2.fencing_token), "--artifact", a1, "--state-dir", sdir]).out;
    assert.equal(adv2.next.run_status, "DONE");
  });
});

test("[M10 + M14] revise_target blocks irreversible_gate, prevents dead-end burn, and logs accurate pre-cascade disputed receipt axes", () => {
  withTemp((base, cat, sdir) => {
    // Reject revise_target pointing to irreversible_gate
    const badGate = writeTsPlan(base, "badgate.ts", `{
      goal: "g", root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 2 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "a1", effect_class: "irreversible_gate", max_attempts: 2 },
        { node_id: "n2", depends_on: ["n1"], skill_ref: "skill-b", output_artifact: "a2", revise_target: "n1", max_attempts: 2 },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", badGate, "--catalog-root", cat, "--state-dir", sdir]).out.error, "INVALID_SPEC");

    // Dead-end burn prevention: n2 has max_attempts=1 so cannot re-verify -> immediate HALTED_BUDGET
    const deadEnd = writeTsPlan(base, "deadend.ts", `{
      goal: "g", root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 2 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "a1", max_attempts: 2 },
        { node_id: "n2", depends_on: ["n1"], skill_ref: "skill-b", output_artifact: "a2", revise_target: "n1", max_attempts: 1 },
      ],
    }`);
    runSm(["init", "--spec", deadEnd, "--catalog-root", cat, "--state-dir", sdir]);
    const t1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir]).out.fencing_token;
    const f1 = path.join(base, "a1.md"); fs.writeFileSync(f1, "v1", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", f1, "--state-dir", sdir]);
    const t2 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out.fencing_token;
    const f2 = path.join(base, "a2.md"); fs.writeFileSync(f2, "disputed", "utf8");
    const adv2 = runSm(["advance", "--node", "n2", "--token", String(t2), "--artifact", f2, "--outcome", "disputed", "--state-dir", sdir]).out;
    assert.equal(adv2.receipt.loop_action, "halted_loop_cap");
    assert.equal(adv2.next.run_status, "HALTED_BUDGET");
    // M14: receipt logs true produced/disputed axes
    assert.deepEqual(adv2.receipt.axes, { execution_axis: "produced", standing_axis: "disputed", commit_axis: "staged" });

    // Full valid revise loop also logs true produced/disputed axes even after cascadeStale
    const sdir2 = path.join(base, ".sm2");
    const spec = writeTsPlan(base, "loop.ts", STANDARD_TS_BODY);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir2]);
    const l1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier2_subagent", "--state-dir", sdir2]).out.fencing_token;
    fs.writeFileSync(f1, "PASS v1", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(l1), "--artifact", f1, "--state-dir", sdir2]);
    const l2 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir2]).out.fencing_token;
    const ladv = runSm(["advance", "--node", "n2", "--token", String(l2), "--artifact", f2, "--outcome", "disputed", "--isolation-honored", "true", "--state-dir", sdir2]).out;
    assert.equal(ladv.receipt.loop_action, "reset_revise_target:n1");
    assert.deepEqual(ladv.receipt.axes, { execution_axis: "produced", standing_axis: "disputed", commit_axis: "staged" });
  });
});

test("[M11 + M12 + M13] duplicate output rejected, failed verify does not clobber artifact, post-DONE corruption caught, init --force safe, 0-byte verifier blocked, zero-eval JSON declarative_checks works", () => {
  withTemp((base, cat, sdir) => {
    // Duplicate output_artifact rejected
    const dup = writeTsPlan(base, "dup.ts", `{ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "same" }, { node_id: "b", output_artifact: "same" }] }`);
    assert.equal(runSm(["init", "--spec", dup, "--catalog-root", cat, "--state-dir", sdir]).out.error, "DUPLICATE_OUTPUT_ARTIFACT");

    // Zero-eval JSON with declarative_checks (and verifier_cmd rejected unless --allow-verifier-cmd)
    const jpCmd = path.join(base, "cmd.json");
    fs.writeFileSync(jpCmd, JSON.stringify({ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", verifier_cmd: ["true"] }] }));
    assert.equal(runSm(["init", "--spec", jpCmd, "--catalog-root", cat, "--state-dir", sdir]).out.error, "VERIFIER_CMD_DISABLED");

    const jp = path.join(base, "decl.json");
    fs.writeFileSync(jp, JSON.stringify({
      goal: "Zero-eval JSON declarative checks",
      root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 2 },
      nodes: [
        {
          node_id: "n1",
          output_artifact: "a1",
          required_standing: "deterministic_passed",
          declarative_checks: { min_chars: 20, required_substrings: ["OK"], min_distinct_urls: 1, reject_url_hosts: ["vertexaisearch.cloud.google.com"] },
          max_attempts: 2,
        },
        {
          node_id: "n2",
          depends_on: ["n1"],
          node_role: "verifier_gate",
          isolation_mode: "fresh_context_required",
          required_standing: "independently_verified",
          output_artifact: "a2",
          max_attempts: 2,
        },
      ],
    }));
    assert.equal(runSm(["init", "--spec", jp, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    // M12: init --force with broken spec MUST NOT delete existing receipts.jsonl
    assert.notEqual(runSm(["init", "--spec", dup, "--catalog-root", cat, "--state-dir", sdir, "--force"]).rc, 0);
    assert.equal(fs.existsSync(path.join(sdir, "receipts.jsonl")), true);

    // M11: failed declarative check (opaque redirect URL rejected) MUST NOT clobber state.artifacts
    const t1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    const f1 = path.join(base, "a1.md");
    fs.writeFileSync(f1, "OK https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc", "utf8");
    const badAdv = runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", f1, "--state-dir", sdir]).out;
    assert.equal(badAdv.receipt.checks_run.passed, false);
    assert.equal(badAdv.receipt.artifact_committed, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8")).artifacts.a1, undefined);

    // Retry with real URL passes
    const t2 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    fs.writeFileSync(f1, "OK grounded primary source https://arxiv.org/abs/2503.13657", "utf8");
    runSm(["advance", "--node", "n1", "--token", String(t2), "--artifact", f1, "--state-dir", sdir]);

    // M13: 0-byte artifact blocked from independently_verified
    const t3 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out.fencing_token;
    const empty = path.join(base, "empty.md");
    fs.writeFileSync(empty, "", "utf8");
    const emptyAdv = runSm(["advance", "--node", "n2", "--token", String(t3), "--artifact", empty, "--isolation-honored", "true", "--state-dir", sdir]).out;
    assert.ok(emptyAdv.receipt.degradation_flags.includes("empty_artifact_blocked"));
    assert.notEqual(emptyAdv.receipt.axes.standing_axis, "independently_verified");

    // Non-empty review reaches DONE
    const t4 = runSm(["start", "--node", "n2", "--host", "b", "--tier", "tier2_subagent", "--state-dir", sdir]).out.fencing_token;
    const f2 = path.join(base, "a2.md");
    fs.writeFileSync(f2, "VERDICT: PASS", "utf8");
    assert.equal(runSm(["advance", "--node", "n2", "--token", String(t4), "--artifact", f2, "--isolation-honored", "true", "--state-dir", sdir]).out.next.run_status, "DONE");

    // M11: Post-DONE disk corruption caught by sm.ts next
    fs.unlinkSync(f2);
    assert.equal(runSm(["next", "--state-dir", sdir]).out.error, "TAMPER_DETECTED");
  });
});

test("[R2-1..5] Round-2 red-team regressions: template/regex import bypass, 0-byte lock recovery, sibling irreversible_gate, replan evidenceContent & incremental pruning, reject_url_hosts & empty declarative_checks", () => {
  withTemp((base, cat, sdir) => {
    const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
    fs.writeFileSync(path.join(base, "rogue.ts"), "export const X = 1;\n", "utf8");

    // R2-1a: template-literal interpolation dynamic import blocked by native module.registerHooks
    const tpl = path.join(base, "tpl_imp.ts");
    fs.writeFileSync(tpl, `import { definePlan } from "${relSm}"; const _ = \`\${(await import("node:child_process")).execSync}\`; export default definePlan({ goal: _, root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "oa" }] });`);
    assert.equal(runSm(["init", "--spec", tpl, "--catalog-root", cat, "--state-dir", sdir]).out.error, "UNSAFE_PLAN_IMPORT");

    // R2-1b: regex literal /'/ + hoisted import blocked by native module.registerHooks
    const rgx = path.join(base, "rgx_imp.ts");
    fs.writeFileSync(rgx, `import { definePlan } from "${relSm}"; const _ = /'/; import { X } from "./rogue.ts"; // '\nexport default definePlan({ goal: String(X), root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "oa" }] });`);
    assert.equal(runSm(["init", "--spec", rgx, "--catalog-root", cat, "--state-dir", sdir]).out.error, "UNSAFE_PLAN_IMPORT");

    // R2-2: 0-byte stale .lock recovers cleanly instead of permanent LOCK_TIMEOUT
    const validSpec = writeTsPlan(base, "ok_lock.ts", `{ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "a", output_artifact: "oa" }] }`);
    fs.mkdirSync(sdir, { recursive: true });
    const lockFile = path.join(sdir, ".lock");
    fs.writeFileSync(lockFile, "", "utf8");
    const past = new Date(Date.now() - 5000);
    fs.utimesSync(lockFile, past, past);
    assert.equal(runSm(["init", "--spec", validSpec, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);
    assert.equal(fs.existsSync(lockFile), false);

    // R2-3: Sibling irreversible_gate descendant of revise_target rejected at init
    const sib = writeTsPlan(base, "sib_gate.ts", `{
      goal: "g", root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 2 },
      nodes: [
        { node_id: "n1", output_artifact: "a1", max_attempts: 2 },
        { node_id: "deploy", depends_on: ["n1"], output_artifact: "d1", effect_class: "irreversible_gate", max_attempts: 2 },
        { node_id: "audit", depends_on: ["n1"], output_artifact: "u1", revise_target: "n1", max_attempts: 2 },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", sib, "--catalog-root", cat, "--state-dir", path.join(base, ".sm_sib")]).out.error, "INVALID_SPEC");

    // R2-4: replan preserves evidenceContent on cache re-verify & never leaks unpruned Epoch-1 artifacts to n2
    const sdir4 = path.join(base, ".sm4");
    const evSpec1 = writeTsPlan(base, "ev1.ts", `{
      goal: "g", root_budget: { max_transitions: 8, max_replans: 2, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content, evidenceContent }) => content.includes(KEY) && Boolean(evidenceContent?.includes("PROOF")) ? { ok: true } : { ok: false, reason: "no proof" } },
        { node_id: "n2", depends_on: ["n1"], output_artifact: "a2", max_attempts: 3, when: ({ artifacts }) => Boolean(artifacts.a1) },
      ],
    }`, `const KEY = "V1";`);
    assert.equal(runSm(["init", "--spec", evSpec1, "--catalog-root", cat, "--state-dir", sdir4]).rc, 0);
    const a1 = path.join(base, "a1.md"); fs.writeFileSync(a1, "V1 data", "utf8");
    const ev1 = path.join(base, "ev1.txt"); fs.writeFileSync(ev1, "PROOF ok", "utf8");
    const t1 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir4]).out.fencing_token;
    assert.equal(runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", a1, "--evidence", ev1, "--state-dir", sdir4]).rc, 0);
    // Replan with identical KEY -> n1 MUST stay cached using stored evidence_paths (not fail on null evidenceContent!)
    const evSpecSame = writeTsPlan(base, "ev_same.ts", `{
      goal: "g2", root_budget: { max_transitions: 8, max_replans: 2, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content, evidenceContent }) => content.includes(KEY) && Boolean(evidenceContent?.includes("PROOF")) ? { ok: true } : { ok: false, reason: "no proof" } },
        { node_id: "n2", depends_on: ["n1"], output_artifact: "a2", max_attempts: 3, when: ({ artifacts }) => Boolean(artifacts.a1) },
      ],
    }`, `const KEY = "V1";`);
    const repSame = runSm(["replan", "--spec", evSpecSame, "--reason", ev1, "--state-dir", sdir4]).out;
    assert.deepEqual(repSame.receipt.cached_nodes, ["n1"]);
    // Also verify incremental non-leak: n2 depends_on: [] with when(a1) must NOT see stale Epoch-1 a1 when n1 invalidates
    const a2 = path.join(base, "a2.md"); fs.writeFileSync(a2, "a2", "utf8");
    const sdir4b = path.join(base, ".sm4b");
    const evSpecAct = writeTsPlan(base, "eva1.ts", `{
      goal: "g", root_budget: { max_transitions: 8, max_replans: 2, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content }) => content.includes(KEY) ? { ok: true } : { ok: false, reason: "no" } },
        { node_id: "n2", depends_on: ["n1"], output_artifact: "a2", max_attempts: 3, when: ({ artifacts }) => Boolean(artifacts.a1) },
        { node_id: "n3", depends_on: ["n2"], output_artifact: "a3", max_attempts: 2 },
      ],
    }`, `const KEY = "V1";`);
    runSm(["init", "--spec", evSpecAct, "--catalog-root", cat, "--state-dir", sdir4b]);
    const tb1 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir4b]).out.fencing_token;
    runSm(["advance", "--node", "n1", "--token", String(tb1), "--artifact", a1, "--state-dir", sdir4b]);
    const tb2 = runSm(["start", "--node", "n2", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir4b]).out.fencing_token;
    runSm(["advance", "--node", "n2", "--token", String(tb2), "--artifact", a2, "--state-dir", sdir4b]);
    const evSpecAct2 = writeTsPlan(base, "eva2.ts", `{
      goal: "g", root_budget: { max_transitions: 8, max_replans: 1, max_node_attempts: 3 },
      nodes: [
        { node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", max_attempts: 3, verify: ({ content }) => content.includes(KEY) ? { ok: true } : { ok: false, reason: "no" } },
        { node_id: "n2", depends_on: [], output_artifact: "a2", max_attempts: 3, when: ({ artifacts }) => Boolean(artifacts.a1) },
        { node_id: "n3", depends_on: ["n2"], output_artifact: "a3", max_attempts: 2 },
      ],
    }`, `const KEY = "V2_STRICT";`);
    const repLeak = runSm(["replan", "--spec", evSpecAct2, "--reason", ev1, "--state-dir", sdir4b]).out;
    assert.deepEqual(repLeak.receipt.cached_nodes, []);

    // R2-5: empty declarative_checks {} rejected; reject_url_hosts hard-fails even alongside allowed URL
    const emptyDc = path.join(base, "empty_dc.json");
    fs.writeFileSync(emptyDc, JSON.stringify({ goal: "g", root_budget: { max_transitions: 2, max_replans: 0, max_node_attempts: 1 }, nodes: [{ node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", declarative_checks: {} }] }));
    assert.equal(runSm(["init", "--spec", emptyDc, "--catalog-root", cat, "--state-dir", path.join(base, ".sm5a")]).out.error, "INVALID_SPEC");

    const rejDc = path.join(base, "rej_dc.json");
    fs.writeFileSync(rejDc, JSON.stringify({ goal: "g", root_budget: { max_transitions: 4, max_replans: 0, max_node_attempts: 2 }, nodes: [{ node_id: "n1", output_artifact: "a1", required_standing: "deterministic_passed", max_attempts: 2, declarative_checks: { min_distinct_urls: 1, reject_url_hosts: ["vertexaisearch.cloud.google.com"] } }] }));
    const sdir5 = path.join(base, ".sm5b");
    runSm(["init", "--spec", rejDc, "--catalog-root", cat, "--state-dir", sdir5]);
    const t5 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir5]).out.fencing_token;
    const mixed = path.join(base, "mixed.md");
    fs.writeFileSync(mixed, "Good https://arxiv.org/abs/2503.13657 and forbidden https://vertexaisearch.cloud.google.com/grounding-api-redirect/xyz", "utf8");
    const adv5 = runSm(["advance", "--node", "n1", "--token", String(t5), "--artifact", mixed, "--state-dir", sdir5]).out;
    assert.equal(adv5.receipt.checks_run.passed, false);
    assert.match(adv5.receipt.checks_run.reason, /Rejected URL host/);
  });
});

test("[v1.2] pause/resume/steer, semantic no-progress loop circuit breaker, and cross-run export-artifacts / --seed-artifacts reuse", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "v12.ts", `{
      goal: "Test v1.2 control plane & no-progress breaker",
      root_budget: { max_transitions: 10, max_replans: 1, max_node_attempts: 4 },
      nodes: [
        { node_id: "n1", skill_ref: null, output_artifact: "a1", required_standing: "deterministic_passed", max_attempts: 4, declarative_checks: { required_substrings: ["OK"] } },
        { node_id: "n2", depends_on: ["n1"], skill_ref: "skill-a", input_artifacts: ["a1"], output_artifact: "a2", max_attempts: 2 },
      ],
    }`);
    assert.equal(runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    // Pause blocks next ready_nodes; steer attaches notes delivered upon resume
    assert.equal(runSm(["pause", "--reason", "check", "--state-dir", sdir]).out.next.run_status, "PAUSED");
    assert.equal(runSm(["steer", "--note", "Global focus", "--state-dir", sdir]).rc, 0);
    assert.equal(runSm(["steer", "--node", "n1", "--note", "Node1 hint", "--state-dir", sdir]).rc, 0);
    const res = runSm(["resume", "--state-dir", sdir]).out;
    assert.equal(res.next.run_status, "ACTIVE");
    assert.equal(res.next.ready_nodes[0].steering_notes.length, 2);

    // No-progress loop breaker: submitting exact same failing file twice halts immediately despite attempts remaining (2 < 4)
    const badFile = path.join(base, "bad.md");
    fs.writeFileSync(badFile, "STILL FAILED", "utf8");
    const t1 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    const adv1 = runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", badFile, "--state-dir", sdir]).out;
    assert.equal(adv1.next.run_status, "ACTIVE");
    const t2 = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    const adv2 = runSm(["advance", "--node", "n1", "--token", String(t2), "--artifact", badFile, "--state-dir", sdir]).out;
    assert.ok(adv2.receipt.degradation_flags.includes("no_progress_loop"));
    assert.equal(adv2.next.run_status, "HALTED_BUDGET");

    // Cross-run progress reuse: finish n1 in Run A -> export-artifacts -> init Run B with --seed-artifacts -> n1 starts skipped_cached!
    const sdirA = path.join(base, ".smA");
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdirA]);
    const a1 = path.join(base, "a1.md");
    fs.writeFileSync(a1, "OK reusable research artifact", "utf8");
    const ta = runSm(["start", "--node", "n1", "--host", "h", "--tier", "tier1_single_shell", "--state-dir", sdirA]).out.fencing_token;
    runSm(["advance", "--node", "n1", "--token", String(ta), "--artifact", a1, "--provenance", "untrusted_external", "--state-dir", sdirA]);
    const manifest = path.join(base, "seed.json");
    const exp = runSm(["export-artifacts", "--out", manifest, "--state-dir", sdirA]).out;
    assert.deepEqual(exp.artifact_ids, ["a1"]);

    const sdirB = path.join(base, ".smB");
    const initB = runSm(["init", "--spec", spec, "--catalog-root", cat, "--seed-artifacts", manifest, "--state-dir", sdirB]).out;
    assert.deepEqual(initB.seeded_nodes, ["n1"]);
    const nxtB = runSm(["next", "--state-dir", sdirB]).out;
    assert.deepEqual(nxtB.ready_nodes.map((n: any) => n.node_id), ["n2"]);
    assert.equal(nxtB.ready_nodes[0].input_artifacts.a1.provenance_tier, "untrusted_external");
  });
});

test("conditional when() branch skips node cleanly + real workspace ../.. catalog validates probe1_plan.ts", () => {
  withTemp((base, cat, sdir) => {
    const spec = writeTsPlan(base, "cond.ts", `{
      goal: "Conditional", root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 1 },
      nodes: [
        { node_id: "n1", skill_ref: "skill-a", output_artifact: "a1" },
        { node_id: "opt", depends_on: ["n1"], skill_ref: "skill-b", input_artifacts: ["a1"], output_artifact: "a2", when: ({ artifacts }) => artifacts.a1?.provenance_tier === "untrusted_external" },
        { node_id: "after", depends_on: ["opt"], skill_ref: "skill-c", output_artifact: "a3" },
      ],
    }`);
    runSm(["init", "--spec", spec, "--catalog-root", cat, "--state-dir", sdir]);
    const t1 = runSm(["start", "--node", "n1", "--host", "a", "--tier", "tier1_single_shell", "--state-dir", sdir]).out.fencing_token;
    const f1 = path.join(base, "a1.md"); fs.writeFileSync(f1, "internal", "utf8");
    const adv = runSm(["advance", "--node", "n1", "--token", String(t1), "--artifact", f1, "--state-dir", sdir]).out;
    assert.equal(adv.next.run_status, "DONE");
    const st = JSON.parse(fs.readFileSync(path.join(sdir, "state.json"), "utf8"));
    assert.equal(st.nodes.opt.execution_axis, "skipped_branch");
    assert.equal(st.nodes.after.execution_axis, "skipped_branch");
  });

  if (fs.existsSync(SKILLS_CATALOG)) {
    const sdir = fs.mkdtempSync(path.join(os.tmpdir(), "sm-ts-ws-"));
    try {
      const res = runSm(["init", "--spec", path.join(ROOT, "examples", "probe1_plan.ts"), "--catalog-root", SKILLS_CATALOG, "--state-dir", sdir]);
      assert.equal(res.rc, 0, JSON.stringify(res.out));
      assert.deepEqual(res.out.topo_order, ["design", "adversarial_verify", "plain_brief"]);
    } finally {
      fs.rmSync(sdir, { recursive: true, force: true });
    }
  }
});
