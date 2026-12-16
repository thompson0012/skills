#!/usr/bin/env node
/** Detached Background Execution Runner (Execution Plane) for sm.ts — zero-dep Node 22.6+/26+ native TS.
 *
 * Keeps the foreground Main Agent unblocked while driving ready nodes in the background with:
 * - Parallel dispatch up to max_concurrency
 * - Dual-timer OS Watchdog (hard wall_timeout_ms + idle_timeout_ms on stdout/stderr/artifact activity)
 * - Automatic `sm.ts reclaim` on timeout/crash + optional fallback_adapters[] per attempt
 * - Clean pause/resume cooperation with foreground control-plane edits (steer / replan / approve)
 * - Graceful SIGINT/SIGTERM shutdown: terminates active worker trees, reclaims in-flight leases, and exits cleanly for instant resume
 * - Live status snapshot (`runner-status.json`) and append-only event log (`runner-events.jsonl`)
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export interface AdapterSpec {
  kind: "opencode" | "cursor" | "cmd";
  host_label: string;
  tier?: "tier2_subagent" | "tier1_single_shell";
  model?: string;
  workspace?: string;
  bin?: string;
  argv?: string[];
  wall_timeout_ms?: number;
  idle_timeout_ms?: number;
}

export interface RunnerConfig {
  cwd?: string;
  max_concurrency?: number;
  poll_ms?: number;
  max_consecutive_errors?: number;
  default_wall_timeout_ms?: number;
  default_idle_timeout_ms?: number;
  artifact_dir?: string;
  default_adapter: AdapterSpec;
  routes?: Record<string, AdapterSpec | AdapterSpec[]>;
  node_prompts?: Record<string, string>;
}

interface ReadyNode {
  node_id: string;
  node_role: string;
  skill_ref: string | null;
  skill_path: string | null;
  output_artifact: string;
  isolation_mode: string;
  effect_class: string;
  required_standing: string;
  attempts_used: number;
  max_attempts: number;
  revision_feedback: { path: string; content_sha256: string } | null;
  input_artifacts: Record<string, { path: string; content_sha256: string; provenance_tier: string }>;
  steering_notes?: Array<{ seq: number; node_id: string | null; note: string; timestamp: string }>;
}

interface ActiveWorker {
  node_id: string;
  pid: number;
  host_label: string;
  attempt: number;
  started_at: string;
  last_activity_at: string;
  artifact_path: string;
}

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SM_PATH = path.join(ROOT_DIR, "sm.ts");

function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  const bools = new Set(["once", "exit-on-pause"]);
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (!tok.startsWith("--")) throw new Error(`Unexpected arg: ${tok}`);
    const k = tok.slice(2);
    if (bools.has(k)) out[k] = true;
    else {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw new Error(`Missing value for --${k}`);
      out[k] = v;
      i += 1;
    }
  }
  return out;
}

function callSm(sdir: string, cwd: string, args: string[]): { rc: number; out: Record<string, any> } {
  const r = spawnSync(process.execPath, [SM_PATH, ...args, "--state-dir", sdir], { cwd, encoding: "utf8" });
  try {
    return { rc: r.status ?? 1, out: JSON.parse(r.stdout) };
  } catch {
    return { rc: r.status ?? 1, out: { error: "NON_JSON_SM", stdout: r.stdout, stderr: r.stderr } };
  }
}

function writeStatus(sdir: string, status: Record<string, unknown>): void {
  const tmp = path.join(sdir, `runner-status.json.tmp.${process.pid}`);
  fs.writeFileSync(tmp, `${JSON.stringify({ ...status, pid: process.pid, updated_at: new Date().toISOString() }, null, 2)}\n`, "utf8");
  fs.renameSync(tmp, path.join(sdir, "runner-status.json"));
}

function logEvent(sdir: string, event: string, data: Record<string, unknown> = {}): void {
  const rec = { timestamp: new Date().toISOString(), pid: process.pid, event, ...data };
  fs.appendFileSync(path.join(sdir, "runner-events.jsonl"), `${JSON.stringify(rec)}\n`, "utf8");
}

function selectAdapter(cfg: RunnerConfig, node: ReadyNode): AdapterSpec {
  const route = cfg.routes?.[node.node_id];
  if (!route) return cfg.default_adapter;
  if (Array.isArray(route)) {
    const idx = Math.min(node.attempts_used, route.length - 1);
    return route[idx] ?? cfg.default_adapter;
  }
  return route;
}

function buildWorkerPrompt(
  node: ReadyNode,
  adapter: AdapterSpec,
  sdir: string,
  cwd: string,
  artifactPath: string,
  customInstructions?: string,
): string {
  const inputsList = Object.entries(node.input_artifacts)
    .map(([k, v]) => `- \`${k}\`: \`${v.path}\` (provenance: ${v.provenance_tier})`)
    .join("\n") || "- (none)";
  const feedbackBlock = node.revision_feedback
    ? `\n## Revision Feedback (MUST address every material finding)\n- \`${node.revision_feedback.path}\`\n`
    : "";
  const steeringBlock = node.steering_notes && node.steering_notes.length > 0
    ? `\n## Owner Steering Updates\n${node.steering_notes.map((s) => `- [${s.timestamp}] ${s.note}`).join("\n")}\n`
    : "";
  const isoFlag = node.isolation_mode === "fresh_context_required" ? "--isolation-honored true" : "--isolation-honored false";
  const outcomeHint = node.node_role === "verifier_gate"
    ? "Use `--outcome disputed` if you find Critical/High material defects; otherwise `--outcome produced`."
    : "Use `--outcome produced` upon completion.";

  return [
    `# Automated Runner Dispatch — Node \`${node.node_id}\` (attempt ${node.attempts_used + 1}/${node.max_attempts})`,
    `Working directory: \`${cwd}\``,
    `State dir: \`${sdir}\``,
    "",
    `1. Acquire your fencing lease first:`,
    "```sh",
    `node sm.ts start --node ${node.node_id} --host ${adapter.host_label} --tier ${adapter.tier ?? "tier1_single_shell"} --state-dir "${sdir}"`,
    "```",
    `2. Read ONLY:`,
    node.skill_path ? `- Assigned skill: \`${node.skill_path}\`` : `- Native task node (no skill required)`,
    inputsList,
    feedbackBlock,
    steeringBlock,
    customInstructions ? `\n## Task Instructions\n${customInstructions}\n` : "",
    `3. Write your output artifact strictly to: \`${artifactPath}\``,
    `4. Advance ONLY node \`${node.node_id}\` using your fencing token (${outcomeHint}):`,
    "```sh",
    `node sm.ts advance --node ${node.node_id} --token <YOUR_TOKEN> --artifact "${artifactPath}" ${isoFlag} --state-dir "${sdir}"`,
    "```",
    `5. Stop immediately after advancing \`${node.node_id}\`. Do NOT touch any other node.`,
  ].filter(Boolean).join("\n");
}

function buildCommand(adapter: AdapterSpec, promptFile: string, cwd: string, node: ReadyNode, sdir: string, artifactPath: string): { bin: string; args: string[] } {
  const shortPrompt = `Read and execute ${promptFile} strictly from ${cwd}.`;
  if (adapter.kind === "opencode") {
    return {
      bin: adapter.bin ?? "opencode",
      args: [
        "run", "--standalone", "--auto", "--archived",
        ...(adapter.model ? ["--model", adapter.model] : []),
        shortPrompt,
      ],
    };
  }
  if (adapter.kind === "cursor") {
    const home = process.env.HOME ?? "";
    const defaultBin = path.join(home, ".local", "bin", "cursor-agent");
    return {
      bin: adapter.bin ?? defaultBin,
      args: [
        "-p", "--trust", "--force", "--output-format", "text",
        ...(adapter.model ? ["--model", adapter.model] : []),
        "--workspace", adapter.workspace ?? cwd,
        shortPrompt,
      ],
    };
  }
  // Generic deterministic command adapter (for testing or custom harnesses)
  const argv = (adapter.argv ?? []).map((tok) => tok
    .replaceAll("{node_id}", node.node_id)
    .replaceAll("{prompt_file}", promptFile)
    .replaceAll("{artifact_path}", artifactPath)
    .replaceAll("{state_dir}", sdir)
    .replaceAll("{sm_path}", SM_PATH)
    .replaceAll("{host}", adapter.host_label)
    .replaceAll("{attempt}", String(node.attempts_used + 1)));
  if (argv.length === 0) throw new Error(`Adapter kind="cmd" on node ${node.node_id} requires non-empty argv.`);
  return { bin: argv[0], args: argv.slice(1) };
}

function killProcessTree(pid: number): NodeJS.Timeout {
  const send = (sig: NodeJS.Signals) => {
    if (process.platform !== "win32") {
      try {
        process.kill(-pid, sig);
        return;
      } catch {}
    }
    try { process.kill(pid, sig); } catch {}
  };
  send("SIGTERM");
  const timer = setTimeout(() => send("SIGKILL"), 3000);
  timer.unref();
  return timer;
}

function spawnWorkerWithWatchdog(
  node: ReadyNode,
  adapter: AdapterSpec,
  cfg: RunnerConfig,
  sdir: string,
  cwd: string,
  activeMap: Map<string, ActiveWorker>,
  cancelMap: Map<string, (reason: string) => void>,
): Promise<{ node_id: string; outcome: string; code: number | null; reason?: string }> {
  const artDir = path.resolve(cwd, cfg.artifact_dir ?? path.dirname(sdir));
  fs.mkdirSync(artDir, { recursive: true });
  const artifactPath = path.join(artDir, `${node.output_artifact}.md`);
  const promptFile = path.join(sdir, `prompt_${node.node_id}_a${node.attempts_used + 1}.md`);
  const logFile = path.join(sdir, `worker_${node.node_id}_a${node.attempts_used + 1}.log`);
  const promptText = buildWorkerPrompt(node, adapter, sdir, cwd, artifactPath, cfg.node_prompts?.[node.node_id]);
  fs.writeFileSync(promptFile, promptText, "utf8");

  const { bin, args } = buildCommand(adapter, promptFile, cwd, node, sdir, artifactPath);
  const wallMs = adapter.wall_timeout_ms ?? cfg.default_wall_timeout_ms ?? 300_000;
  const idleMs = adapter.idle_timeout_ms ?? cfg.default_idle_timeout_ms ?? 120_000;

  return new Promise((resolve) => {
    const logStream = fs.createWriteStream(logFile, { flags: "a" });
    const child = spawn(bin, args, {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    let lastActivity = Date.now();
    let lastArtMtime = fs.existsSync(artifactPath) ? fs.statSync(artifactPath).mtimeMs : 0;
    let killedReason: string | null = null;
    let killEscalationTimer: NodeJS.Timeout | null = null;

    const terminate = (reason: string, eventName: "WATCHDOG_KILL" | "SIGNAL_KILL") => {
      if (killedReason) return;
      killedReason = reason;
      logEvent(sdir, eventName, { node_id: node.node_id, pid: child.pid, reason });
      if (child.pid) killEscalationTimer = killProcessTree(child.pid);
    };

    const workerMeta: ActiveWorker = {
      node_id: node.node_id,
      pid: child.pid ?? -1,
      host_label: adapter.host_label,
      attempt: node.attempts_used + 1,
      started_at: new Date().toISOString(),
      last_activity_at: new Date().toISOString(),
      artifact_path: artifactPath,
    };
    activeMap.set(node.node_id, workerMeta);
    cancelMap.set(node.node_id, (reason: string) => terminate(reason, "SIGNAL_KILL"));
    logEvent(sdir, "WORKER_SPAWNED", { ...workerMeta, bin, wall_timeout_ms: wallMs, idle_timeout_ms: idleMs });

    const touch = () => {
      lastActivity = Date.now();
      workerMeta.last_activity_at = new Date(lastActivity).toISOString();
    };
    child.stdout.on("data", (chunk) => { touch(); logStream.write(chunk); });
    child.stderr.on("data", (chunk) => { touch(); logStream.write(chunk); });

    const wallTimer = setTimeout(() => {
      terminate(`wall_timeout_ms(${wallMs})`, "WATCHDOG_KILL");
    }, wallMs);

    const idleInterval = setInterval(() => {
      if (fs.existsSync(artifactPath)) {
        const mt = fs.statSync(artifactPath).mtimeMs;
        if (mt !== lastArtMtime) {
          lastArtMtime = mt;
          touch();
        }
      }
      if (Date.now() - lastActivity >= idleMs) {
        terminate(`idle_timeout_ms(${idleMs})`, "WATCHDOG_KILL");
      }
    }, Math.min(5000, Math.max(500, Math.floor(idleMs / 4))));

    child.on("close", (code) => {
      clearTimeout(wallTimer);
      clearInterval(idleInterval);
      if (killEscalationTimer) clearTimeout(killEscalationTimer);
      logStream.end();
      activeMap.delete(node.node_id);
      cancelMap.delete(node.node_id);

      // Check if node was left stuck in running (worker crashed, timed out, signaled, or forgot to call sm.ts advance)
      const post = callSm(sdir, cwd, ["next"]);
      const stillRunning = Array.isArray(post.out.running_nodes)
        && post.out.running_nodes.some((r: any) => r.node_id === node.node_id);
      if (stillRunning) {
        const reason = killedReason ?? `worker_exited_without_advance(code=${code})`;
        const rec = callSm(sdir, cwd, ["reclaim", "--node", node.node_id, "--reason", reason]);
        logEvent(sdir, "AUTO_RECLAIM", { node_id: node.node_id, reason, reclaim_rc: rec.rc });
        resolve({ node_id: node.node_id, outcome: "reclaimed", code, reason });
        return;
      }

      logEvent(sdir, "WORKER_EXITED", { node_id: node.node_id, code, killed_reason: killedReason });
      resolve({ node_id: node.node_id, outcome: killedReason ? "killed" : "completed", code, reason: killedReason ?? undefined });
    });

    child.on("error", (err) => {
      clearTimeout(wallTimer);
      clearInterval(idleInterval);
      if (killEscalationTimer) clearTimeout(killEscalationTimer);
      logStream.end();
      activeMap.delete(node.node_id);
      cancelMap.delete(node.node_id);
      logEvent(sdir, "WORKER_SPAWN_ERROR", { node_id: node.node_id, error: err.message });
      resolve({ node_id: node.node_id, outcome: "spawn_error", code: 1, reason: err.message });
    });
  });
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const sdir = path.resolve(String(args["state-dir"] ?? ".sm"));
  const cfgPath = path.resolve(String(args.config ?? ""));
  if (!args.config || !fs.existsSync(cfgPath)) throw new Error(`Missing --config file: ${cfgPath}`);
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as RunnerConfig;
  const cwd = path.resolve(cfg.cwd ?? ROOT_DIR);
  const maxConc = Math.max(1, cfg.max_concurrency ?? 2);
  const pollMs = Math.max(100, Number(args["poll-ms"] ?? cfg.poll_ms ?? 1500));
  const maxErrs = Math.max(1, cfg.max_consecutive_errors ?? 3);
  const runOnce = Boolean(args.once);
  const exitOnPause = Boolean(args["exit-on-pause"]);

  const active = new Map<string, ActiveWorker>();
  const cancelers = new Map<string, (reason: string) => void>();
  const inflight = new Map<string, Promise<unknown>>();
  let consecutiveErrors = 0;
  let shutdownSignal: NodeJS.Signals | null = null;
  let wakeWaiter: (() => void) | null = null;

  const sleepInterruptible = (ms: number): Promise<void> => new Promise((resolve) => {
    if (shutdownSignal) {
      resolve();
      return;
    }
    const t = setTimeout(() => {
      wakeWaiter = null;
      resolve();
    }, ms);
    wakeWaiter = () => {
      clearTimeout(t);
      wakeWaiter = null;
      resolve();
    };
  });

  const handleSignal = (sig: NodeJS.Signals) => {
    if (shutdownSignal) return;
    shutdownSignal = sig;
    const reason = `runner_signal(${sig})`;
    logEvent(sdir, "RUNNER_SIGNAL_RECEIVED", { signal: sig, active_workers: [...active.keys()] });
    for (const cancel of cancelers.values()) cancel(reason);
    if (wakeWaiter) wakeWaiter();
  };
  process.on("SIGINT", () => handleSignal("SIGINT"));
  process.on("SIGTERM", () => handleSignal("SIGTERM"));

  logEvent(sdir, "RUNNER_STARTED", { cwd, max_concurrency: maxConc, poll_ms: pollMs });

  while (!shutdownSignal) {
    const res = callSm(sdir, cwd, ["next"]);
    if (res.rc !== 0) {
      consecutiveErrors += 1;
      logEvent(sdir, "SM_NEXT_ERROR", { consecutive_errors: consecutiveErrors, out: res.out });
      writeStatus(sdir, { runner_state: "error", consecutive_errors: consecutiveErrors, last_error: res.out, active_workers: [...active.values()] });
      if (consecutiveErrors >= maxErrs || res.out.error === "TAMPER_DETECTED") {
        await Promise.allSettled(inflight.values());
        const summary = { runner_exit: "ERROR", error: res.out };
        fs.writeFileSync(path.join(sdir, "runner-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
        process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
        process.exit(2);
      }
      await sleepInterruptible(pollMs);
      continue;
    }
    consecutiveErrors = 0;
    const status = String(res.out.run_status);
    const runningNodes: Array<{ node_id: string; expired: boolean }> = res.out.running_nodes ?? [];
    const readyNodes: ReadyNode[] = res.out.ready_nodes ?? [];

    // Reclaim any externally expired lease not currently owned by this runner process
    for (const rn of runningNodes) {
      if (rn.expired && !inflight.has(rn.node_id)) {
        const rec = callSm(sdir, cwd, ["reclaim", "--node", rn.node_id, "--reason", "runner_expired_lease_reclaim"]);
        logEvent(sdir, "EXPIRED_LEASE_RECLAIMED", { node_id: rn.node_id, rc: rec.rc });
      }
    }

    if (status === "DONE" || status === "BLOCKED_GATE" || status === "HALTED_BUDGET" || status === "ABORTED" || status === "REPLANNING") {
      await Promise.allSettled(inflight.values());
      const summary = { runner_exit: status, next: res.out };
      writeStatus(sdir, { runner_state: "exited", run_status: status, active_workers: [] });
      fs.writeFileSync(path.join(sdir, "runner-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
      logEvent(sdir, "RUNNER_EXITED", summary);
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
      process.exit(status === "DONE" || status === "BLOCKED_GATE" ? 0 : 2);
    }

    if (status === "PAUSED") {
      writeStatus(sdir, { runner_state: "paused", run_status: status, active_workers: [...active.values()], budget: res.out.budget });
      if (exitOnPause && inflight.size === 0) {
        const summary = { runner_exit: "PAUSED", next: res.out };
        fs.writeFileSync(path.join(sdir, "runner-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
        process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
        process.exit(0);
      }
      await sleepInterruptible(pollMs);
      continue;
    }

    // Dispatch ready nodes up to max_concurrency
    let dispatchedThisTick = 0;
    for (const node of readyNodes) {
      if (shutdownSignal || inflight.size >= maxConc) break;
      if (inflight.has(node.node_id)) continue;
      const adapter = selectAdapter(cfg, node);
      const p = spawnWorkerWithWatchdog(node, adapter, cfg, sdir, cwd, active, cancelers).finally(() => {
        inflight.delete(node.node_id);
      });
      inflight.set(node.node_id, p);
      dispatchedThisTick += 1;
    }

    writeStatus(sdir, {
      runner_state: inflight.size > 0 ? "running" : "idle",
      run_status: status,
      active_workers: [...active.values()],
      budget: res.out.budget,
    });

    if (runOnce && dispatchedThisTick > 0) {
      await Promise.allSettled(inflight.values());
      const finalNext = callSm(sdir, cwd, ["next"]);
      const summary = { runner_exit: "ONCE_COMPLETE", next: finalNext.out };
      fs.writeFileSync(path.join(sdir, "runner-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
      process.exit(0);
    }

    if (inflight.size > 0) {
      await Promise.race([...inflight.values(), sleepInterruptible(pollMs)]);
    } else {
      await sleepInterruptible(pollMs);
    }
  }

  // Graceful SIGINT/SIGTERM cleanup: drain canceled workers (which auto-reclaim leases on close) + defensive reclaim
  const ownedNodes = [...inflight.keys()];
  const drainDeadline = new Promise((r) => setTimeout(r, 5000));
  await Promise.race([Promise.allSettled(inflight.values()), drainDeadline]);
  const postDrain = callSm(sdir, cwd, ["next"]);
  const remainingRunning: Array<{ node_id: string }> = postDrain.out.running_nodes ?? [];
  for (const rn of remainingRunning) {
    if (ownedNodes.includes(rn.node_id)) {
      const rec = callSm(sdir, cwd, ["reclaim", "--node", rn.node_id, "--reason", `runner_signal(${shutdownSignal})`]);
      logEvent(sdir, "SIGNAL_DEFENSIVE_RECLAIM", { node_id: rn.node_id, signal: shutdownSignal, rc: rec.rc });
    }
  }
  const finalNext = callSm(sdir, cwd, ["next"]);
  const summary = { runner_exit: "INTERRUPTED", signal: shutdownSignal, next: finalNext.out };
  writeStatus(sdir, { runner_state: "interrupted", signal: shutdownSignal, run_status: finalNext.out.run_status, active_workers: [] });
  fs.writeFileSync(path.join(sdir, "runner-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  logEvent(sdir, "RUNNER_INTERRUPTED", summary);
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  process.exit(shutdownSignal === "SIGINT" ? 130 : 143);
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
