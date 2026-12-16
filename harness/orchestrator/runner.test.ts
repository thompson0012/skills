import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SM = path.join(ROOT, "sm.ts");
const RUNNER = path.join(ROOT, "runner.ts");

function runSm(args: string[]): { rc: number; out: Record<string, any> } {
  const proc = spawnSync(process.execPath, [SM, ...args], { cwd: ROOT, encoding: "utf8" });
  return { rc: proc.status ?? 1, out: JSON.parse(proc.stdout) };
}

function withTemp(fn: (base: string, cat: string, sdir: string) => void | Promise<void>): Promise<void> | void {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "runner-test-")));
  const cat = path.join(base, "skills");
  fs.mkdirSync(path.join(cat, "s1"), { recursive: true });
  fs.writeFileSync(path.join(cat, "s1", "SKILL.md"), "---\nname: s1\ndescription: test\n---\n", "utf8");
  const sdir = path.join(base, ".sm");
  const cleanup = () => fs.rmSync(base, { recursive: true, force: true });
  try {
    const res = fn(base, cat, sdir);
    if (res && typeof (res as Promise<void>).then === "function") return (res as Promise<void>).finally(cleanup);
    cleanup();
  } catch (err) {
    cleanup();
    throw err;
  }
}

test("runner drives parallel DAG to DONE, enforces idle watchdog auto-reclaim + fallback adapter switch", () => {
  withTemp((base, cat, sdir) => {
    const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
    const plan = path.join(base, "plan.ts");
    fs.writeFileSync(plan, `import { definePlan } from "${relSm}";
export default definePlan({
  goal: "Test background runner with watchdog + fallback",
  root_budget: { max_transitions: 10, max_replans: 1, max_node_attempts: 2 },
  nodes: [
    { node_id: "fast", skill_ref: null, output_artifact: "a_fast", max_attempts: 2 },
    { node_id: "flaky", skill_ref: null, output_artifact: "a_flaky", max_attempts: 2 },
    { node_id: "join", depends_on: ["fast", "flaky"], skill_ref: "s1", input_artifacts: ["a_fast", "a_flaky"], output_artifact: "a_join", max_attempts: 2 },
  ],
});\n`, "utf8");
    assert.equal(runSm(["init", "--spec", plan, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    // Helper script that either stalls silently (attempt 1 on flaky) or cleanly runs start->write->advance
    const workerScript = path.join(base, "mock_worker.mjs");
    fs.writeFileSync(workerScript, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const [mode, nodeId, smPath, sdir, artPath, host] = process.argv.slice(2);
const st = JSON.parse(spawnSync(process.execPath, [smPath, "start", "--node", nodeId, "--host", host, "--tier", "tier1_single_shell", "--state-dir", sdir], { encoding: "utf8" }).stdout);
if (mode === "stall") {
  // Hang silently until idle watchdog kills us!
  setInterval(() => {}, 10000);
} else {
  fs.writeFileSync(artPath, "OK from " + host + " for " + nodeId, "utf8");
  const adv = spawnSync(process.execPath, [smPath, "advance", "--node", nodeId, "--token", String(st.fencing_token), "--artifact", artPath, "--state-dir", sdir], { encoding: "utf8" });
  process.exit(adv.status ?? 1);
}
`, "utf8");

    const cfgPath = path.join(base, "runner.json");
    fs.writeFileSync(cfgPath, JSON.stringify({
      cwd: base,
      artifact_dir: base,
      max_concurrency: 2,
      poll_ms: 150,
      default_wall_timeout_ms: 15000,
      default_idle_timeout_ms: 1200,
      default_adapter: {
        kind: "cmd",
        host_label: "mock-primary",
        argv: [process.execPath, workerScript, "ok", "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{host}"],
      },
      routes: {
        flaky: [
          {
            kind: "cmd",
            host_label: "mock-staller",
            idle_timeout_ms: 800,
            argv: [process.execPath, workerScript, "stall", "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{host}"],
          },
          {
            kind: "cmd",
            host_label: "mock-fallback",
            argv: [process.execPath, workerScript, "ok", "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{host}"],
          },
        ],
      },
    }, null, 2), "utf8");

    const proc = spawnSync(process.execPath, [RUNNER, "--state-dir", sdir, "--config", cfgPath], { cwd: base, encoding: "utf8", timeout: 25000 });
    assert.equal(proc.status, 0, `stdout=${proc.stdout} stderr=${proc.stderr}`);
    const out = JSON.parse(proc.stdout);
    assert.equal(out.runner_exit, "DONE");

    const events = fs.readFileSync(path.join(sdir, "runner-events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(events.some((e) => e.event === "WATCHDOG_KILL" && e.node_id === "flaky"));
    assert.ok(events.some((e) => e.event === "AUTO_RECLAIM" && e.node_id === "flaky"));
    const receipts = fs.readFileSync(path.join(sdir, "receipts.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(receipts.some((r) => r.event === "RECLAIM" && r.node_id === "flaky"));
    assert.ok(receipts.some((r) => r.event === "ADVANCE" && r.node_id === "flaky" && r.actor_host === "mock-fallback"));
  });
});

test("runner honors foreground pause/steer/resume without blocking control plane", async () => {
  await withTemp(async (base, cat, sdir) => {
    const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
    const plan = path.join(base, "plan.ts");
    fs.writeFileSync(plan, `import { definePlan } from "${relSm}";
export default definePlan({
  goal: "Test pause + steer + resume",
  root_budget: { max_transitions: 6, max_replans: 0, max_node_attempts: 2 },
  nodes: [{ node_id: "n1", skill_ref: null, output_artifact: "a1", max_attempts: 2 }],
});\n`, "utf8");
    assert.equal(runSm(["init", "--spec", plan, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);
    // Foreground pauses run and injects steering note BEFORE runner dispatches
    assert.equal(runSm(["pause", "--reason", "user reviewing scope", "--state-dir", sdir]).rc, 0);
    assert.equal(runSm(["steer", "--node", "n1", "--note", "Include V-JEPA 2.1 benchmarks", "--state-dir", sdir]).rc, 0);

    const workerScript = path.join(base, "steer_worker.mjs");
    fs.writeFileSync(workerScript, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const [nodeId, smPath, sdir, artPath, promptFile] = process.argv.slice(2);
const prompt = fs.readFileSync(promptFile, "utf8");
const st = JSON.parse(spawnSync(process.execPath, [smPath, "start", "--node", nodeId, "--host", "steer-bot", "--tier", "tier1_single_shell", "--state-dir", sdir], { encoding: "utf8" }).stdout);
fs.writeFileSync(artPath, prompt.includes("V-JEPA 2.1") ? "STEER_RECEIVED" : "NO_STEER", "utf8");
spawnSync(process.execPath, [smPath, "advance", "--node", nodeId, "--token", String(st.fencing_token), "--artifact", artPath, "--state-dir", sdir], { encoding: "utf8" });
`, "utf8");

    const cfgPath = path.join(base, "runner.json");
    fs.writeFileSync(cfgPath, JSON.stringify({
      cwd: base, artifact_dir: base, poll_ms: 150,
      default_adapter: { kind: "cmd", host_label: "steer-bot", argv: [process.execPath, workerScript, "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{prompt_file}"] },
    }), "utf8");

    const child = spawn(process.execPath, [RUNNER, "--state-dir", sdir, "--config", cfgPath], { cwd: base });
    let stdout = "";
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    // Wait briefly and confirm runner stays paused without starting n1
    await new Promise((r) => setTimeout(r, 450));
    const midStatus = JSON.parse(fs.readFileSync(path.join(sdir, "runner-status.json"), "utf8"));
    assert.equal(midStatus.runner_state, "paused");
    assert.equal(fs.existsSync(path.join(base, "a1.md")), false);

    // Foreground resumes -> runner dispatches n1 with steering note and exits DONE
    assert.equal(runSm(["resume", "--state-dir", sdir]).rc, 0);
    const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
    assert.equal(code, 0);
    assert.equal(JSON.parse(stdout).runner_exit, "DONE");
    assert.equal(fs.readFileSync(path.join(base, "a1.md"), "utf8"), "STEER_RECEIVED");
  });
});

test("runner handles SIGTERM gracefully: kills active worker, reclaims lease, and resumes cleanly without re-running completed nodes", async () => {
  await withTemp(async (base, cat, sdir) => {
    const relSm = path.relative(base, SM).replaceAll(path.sep, "/");
    const plan = path.join(base, "plan.ts");
    fs.writeFileSync(plan, `import { definePlan } from "${relSm}";
export default definePlan({
  goal: "Test SIGTERM graceful shutdown and instant zero-rework resume",
  root_budget: { max_transitions: 10, max_replans: 0, max_node_attempts: 2 },
  nodes: [
    { node_id: "n1", skill_ref: null, output_artifact: "a1", max_attempts: 2 },
    { node_id: "n2", depends_on: ["n1"], skill_ref: null, input_artifacts: ["a1"], output_artifact: "a2", max_attempts: 2 },
  ],
});\n`, "utf8");
    assert.equal(runSm(["init", "--spec", plan, "--catalog-root", cat, "--state-dir", sdir]).rc, 0);

    const n1RunsFile = path.join(base, "n1_runs.txt");
    const workerScript = path.join(base, "sig_worker.mjs");
    fs.writeFileSync(workerScript, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const [mode, nodeId, smPath, sdir, artPath, host, markerFile] = process.argv.slice(2);
const st = JSON.parse(spawnSync(process.execPath, [smPath, "start", "--node", nodeId, "--host", host, "--tier", "tier1_single_shell", "--state-dir", sdir], { encoding: "utf8" }).stdout);
if (nodeId === "n1") fs.appendFileSync(markerFile, "run\\n", "utf8");
if (mode === "hold") {
  // Stay running until runner receives SIGTERM and terminates us cleanly
  setInterval(() => {}, 10000);
} else {
  fs.writeFileSync(artPath, "DONE:" + nodeId + ":" + host, "utf8");
  const adv = spawnSync(process.execPath, [smPath, "advance", "--node", nodeId, "--token", String(st.fencing_token), "--artifact", artPath, "--state-dir", sdir], { encoding: "utf8" });
  process.exit(adv.status ?? 1);
}
`, "utf8");

    const cfgPath = path.join(base, "runner.json");
    fs.writeFileSync(cfgPath, JSON.stringify({
      cwd: base,
      artifact_dir: base,
      poll_ms: 100,
      default_wall_timeout_ms: 30000,
      default_idle_timeout_ms: 30000,
      default_adapter: {
        kind: "cmd",
        host_label: "worker-fast",
        argv: [process.execPath, workerScript, "ok", "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{host}", n1RunsFile],
      },
      routes: {
        n2: [
          {
            kind: "cmd",
            host_label: "worker-interrupted",
            argv: [process.execPath, workerScript, "hold", "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{host}", n1RunsFile],
          },
          {
            kind: "cmd",
            host_label: "worker-resumed",
            argv: [process.execPath, workerScript, "ok", "{node_id}", "{sm_path}", "{state_dir}", "{artifact_path}", "{host}", n1RunsFile],
          },
        ],
      },
    }, null, 2), "utf8");

    // 1. Launch runner and wait until n1 is done and n2 is actively running
    const child = spawn(process.execPath, [RUNNER, "--state-dir", sdir, "--config", cfgPath], { cwd: base });
    let stdout = "";
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const nxt = runSm(["next", "--state-dir", sdir]);
      if (Array.isArray(nxt.out.running_nodes) && nxt.out.running_nodes.some((r: any) => r.node_id === "n2")) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const midNext = runSm(["next", "--state-dir", sdir]);
    assert.ok(midNext.out.running_nodes.some((r: any) => r.node_id === "n2"), "n2 should be running before SIGTERM");

    // 2. Send SIGTERM to runner
    child.kill("SIGTERM");
    const exitCode = await new Promise<number | null>((resolve) => child.on("close", resolve));
    assert.equal(exitCode, 143);
    const interruptedSummary = JSON.parse(stdout);
    assert.equal(interruptedSummary.runner_exit, "INTERRUPTED");
    assert.equal(interruptedSummary.signal, "SIGTERM");

    // 3. Verify zero wedged leases, reclaimed receipt, and n2 immediately ready
    const afterNext = runSm(["next", "--state-dir", sdir]);
    assert.equal(afterNext.out.running_nodes.length, 0);
    assert.deepEqual(afterNext.out.ready_nodes.map((r: any) => r.node_id), ["n2"]);
    const statusJson = JSON.parse(fs.readFileSync(path.join(sdir, "runner-status.json"), "utf8"));
    assert.equal(statusJson.runner_state, "interrupted");
    assert.equal(statusJson.active_workers.length, 0);

    // 4. Restart runner -> resumes from n2 immediately without re-running n1, escalates to attempt 2 adapter, reaches DONE
    const resumed = spawnSync(process.execPath, [RUNNER, "--state-dir", sdir, "--config", cfgPath], { cwd: base, encoding: "utf8", timeout: 15000 });
    assert.equal(resumed.status, 0, `stdout=${resumed.stdout} stderr=${resumed.stderr}`);
    assert.equal(JSON.parse(resumed.stdout).runner_exit, "DONE");
    assert.equal(fs.readFileSync(n1RunsFile, "utf8").trim().split("\n").length, 1, "n1 must not be re-executed on resume");
    assert.equal(fs.readFileSync(path.join(base, "a2.md"), "utf8"), "DONE:n2:worker-resumed");
  });
});
