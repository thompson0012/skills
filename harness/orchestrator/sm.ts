#!/usr/bin/env node
/** Frozen Micro-Kernel State Machine (2B Control Inversion) — zero-dep Node 22.6+/26+ native TS. */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

export type ExecutionAxis = "pending" | "ready" | "running" | "produced" | "failed" | "skipped_cached" | "skipped_branch";
export type StandingAxis = "none" | "stale" | "disputed" | "self_reported" | "deterministic_passed" | "independently_verified";
export type RequiredStanding = "self_reported" | "deterministic_passed" | "independently_verified";
export type CommitAxis = "none" | "staged" | "awaiting_owner_gate" | "committed" | "rolled_back";
export type IsolationMode = "none" | "fresh_context_required";
export type EffectClass = "reversible_local" | "irreversible_gate";
export type CapabilityTier = "tier2_subagent" | "tier1_single_shell" | "tier0_chat_only";
export type ProvenanceTier = "owner_directive" | "internal_verified" | "untrusted_external";
export type RunStatus = "ACTIVE" | "REPLANNING" | "BLOCKED_GATE" | "DONE" | "HALTED_BUDGET" | "ABORTED";
export type AdvanceOutcome = "produced" | "disputed" | "replan";

export interface VerifyContext {
  artifactPath: string;
  content: string;
  artifactSha256: string;
  evidencePath: string | null;
  evidenceContent: string | null;
}
export type VerifyResult = { ok: true; summary?: string } | { ok: false; reason: string };

export interface RouteContext {
  artifacts: Readonly<Record<string, Readonly<ArtifactRecord>>>;
  standings: Readonly<Record<string, StandingAxis>>;
}

export interface NodeSpec {
  node_id: string;
  depends_on?: string[];
  skill_ref: string;
  input_artifacts?: string[];
  output_artifact: string;
  isolation_mode?: IsolationMode;
  effect_class?: EffectClass;
  required_standing?: RequiredStanding;
  verifier_cmd?: string[] | null;
  verify?: (ctx: VerifyContext) => VerifyResult | Promise<VerifyResult>;
  when?: (ctx: RouteContext) => boolean;
  max_attempts?: number;
  revise_target?: string | null;
}

export interface PlanSpec {
  goal: string;
  root_budget: { max_transitions: number; max_replans: number; max_node_attempts: number };
  nodes: NodeSpec[];
}

export function definePlan(spec: PlanSpec): PlanSpec {
  return spec;
}

interface StoredNodeSpec {
  node_id: string;
  depends_on: string[];
  skill_ref: string;
  input_artifacts: string[];
  output_artifact: string;
  isolation_mode: IsolationMode;
  effect_class: EffectClass;
  required_standing: RequiredStanding;
  verifier_cmd: string[] | null;
  verify_sha256: string | null;
  when_sha256: string | null;
  max_attempts: number;
  revise_target: string | null;
}

interface RuntimeNode {
  spec: StoredNodeSpec;
  execution_axis: ExecutionAxis;
  standing_axis: StandingAxis;
  commit_axis: CommitAxis;
  attempts: number;
  active_token: number | null;
  active_host?: string;
  active_tier?: CapabilityTier;
  recorded_input_hashes: Record<string, string>;
  revision_feedback_artifact: string | null;
}

export interface ArtifactRecord {
  artifact_id: string;
  path: string;
  content_sha256: string;
  produced_by_node: string;
  produced_in_epoch: number;
  provenance_tier: ProvenanceTier;
  evidence_refs: string[];
}

interface State {
  epoch_id: number;
  goal: string;
  run_status: RunStatus;
  halt_reason?: string;
  seq: number;
  spec_path: string;
  spec_sha256: string;
  kernel_sha256: string;
  catalog_root: string;
  skill_paths: Record<string, string>;
  root_budget_limit: PlanSpec["root_budget"];
  budget: { transitions_remaining: number; replans_remaining: number };
  topo_order: string[];
  nodes: Record<string, RuntimeNode>;
  artifacts: Record<string, ArtifactRecord>;
}

interface LoadedHooks {
  verify: Record<string, NonNullable<NodeSpec["verify"]>>;
  when: Record<string, NonNullable<NodeSpec["when"]>>;
}

const STANDING_RANK: Record<StandingAxis, number> = {
  none: 0, stale: 0, disputed: 0, self_reported: 1, deterministic_passed: 2, independently_verified: 3,
};
const VALID_REQ = new Set<string>(["self_reported", "deterministic_passed", "independently_verified"]);
const VALID_ISO = new Set<string>(["none", "fresh_context_required"]);
const VALID_EFF = new Set<string>(["reversible_local", "irreversible_gate"]);
const VALID_TIERS = new Set<string>(["tier2_subagent", "tier1_single_shell", "tier0_chat_only"]);
const VALID_PROV = new Set<string>(["owner_directive", "internal_verified", "untrusted_external"]);
const SELF_PATH = fs.realpathSync(fileURLToPath(import.meta.url));

const sha256Text = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");
const sha256File = (p: string): string => createHash("sha256").update(fs.readFileSync(p)).digest("hex");

function emit(payload: unknown, code = 0): never {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  process.exit(code);
}

function fail(error: string, message: string, extra: Record<string, unknown> = {}): never {
  emit({ error, message, ...extra }, 1);
}

function saveState(sdir: string, state: State): void {
  fs.mkdirSync(sdir, { recursive: true });
  const tmp = path.join(sdir, `state.json.tmp.${process.pid}`);
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  fs.renameSync(tmp, path.join(sdir, "state.json"));
}

function logReceipt(sdir: string, state: State, event: string, fields: Record<string, unknown> = {}): Record<string, unknown> {
  const rec = {
    seq: state.seq,
    timestamp: new Date().toISOString(),
    event,
    epoch_id: state.epoch_id,
    spec_sha256: state.spec_sha256,
    budget_remaining: { ...state.budget },
    ...fields,
  };
  fs.mkdirSync(sdir, { recursive: true });
  const fd = fs.openSync(path.join(sdir, "receipts.jsonl"), "a");
  try {
    fs.writeSync(fd, `${JSON.stringify(rec)}\n`);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  return rec;
}

function checkSelfContainedTs(specPath: string): void {
  const realSpec = fs.realpathSync(specPath);
  const src = fs.readFileSync(realSpec, "utf8");
  const importRe = /(?:^|\s)(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)|\brequire\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const m of src.matchAll(importRe)) {
    const target = m[1] || m[2] || m[3];
    if (!target || target.startsWith("node:")) continue;
    const rawPath = target.startsWith("file://") ? fileURLToPath(target) : path.resolve(path.dirname(realSpec), target);
    const resolved = fs.existsSync(rawPath) ? fs.realpathSync(rawPath) : rawPath;
    if (resolved !== SELF_PATH) {
      fail("UNSAFE_PLAN_IMPORT", `Plan .ts may only import sm.ts or node:* built-ins; rejected: ${target}`);
    }
  }
}

async function loadSpecModule(specPath: string): Promise<{ spec: PlanSpec; hooks: LoadedHooks }> {
  if (!fs.existsSync(specPath) || !fs.statSync(specPath).isFile()) {
    fail("SPEC_NOT_FOUND", `Spec file not found: ${specPath}`);
  }
  let raw: unknown;
  if (specPath.endsWith(".json")) {
    raw = JSON.parse(fs.readFileSync(specPath, "utf8"));
  } else if (specPath.endsWith(".ts") || specPath.endsWith(".mts")) {
    checkSelfContainedTs(specPath);
    const mod = await import(`${pathToFileURL(specPath).href}?h=${sha256File(specPath).slice(0, 12)}`);
    raw = mod.default ?? mod.plan;
  } else {
    fail("INVALID_SPEC", `Unsupported spec extension (use .ts or .json): ${specPath}`);
  }
  const spec = raw as PlanSpec;
  const hooks: LoadedHooks = { verify: {}, when: {} };
  if (spec && Array.isArray(spec.nodes)) {
    for (const n of spec.nodes) {
      if (typeof n?.verify === "function") hooks.verify[n.node_id] = n.verify;
      if (typeof n?.when === "function") hooks.when[n.node_id] = n.when;
    }
  }
  return { spec, hooks };
}

async function loadVerified(sdir: string): Promise<{ state: State; hooks: LoadedHooks }> {
  const sf = path.join(sdir, "state.json");
  if (!fs.existsSync(sf)) fail("STATE_NOT_FOUND", `No state.json in ${sdir}; run init first.`);
  const state = JSON.parse(fs.readFileSync(sf, "utf8")) as State;
  const khash = sha256File(SELF_PATH);
  if (khash !== state.kernel_sha256) {
    fail("TAMPER_DETECTED", "Frozen micro-kernel sm.ts modified after init.", { expected: state.kernel_sha256, actual: khash });
  }
  if (!fs.existsSync(state.spec_path) || sha256File(state.spec_path) !== state.spec_sha256) {
    fail("TAMPER_DETECTED", `Locked spec modified or missing: ${state.spec_path}`);
  }
  const { hooks } = await loadSpecModule(state.spec_path);
  return { state, hooks };
}

function resolveSkill(catalogRoot: string, ref: unknown): string {
  if (typeof ref !== "string" || !ref || ref.includes("/") || ref.includes("\\") || ref.includes("..") || path.isAbsolute(ref)) {
    fail("INVALID_SKILL_REF", `Unsafe skill_ref: ${String(ref)}`);
  }
  const root = path.resolve(catalogRoot);
  const md = path.resolve(root, ref, "SKILL.md");
  const rel = path.relative(root, md);
  if (rel.startsWith("..") || path.isAbsolute(rel)) fail("INVALID_SKILL_REF", `skill_ref escapes catalog: ${ref}`);
  if (!fs.existsSync(md) || !fs.statSync(md).isFile()) fail("SKILL_NOT_IN_CATALOG", `Skill '${ref}' missing at ${md}`);
  return md;
}

function validateSpec(spec: PlanSpec, catalogRoot: string): { topo: string[]; nodes: Record<string, StoredNodeSpec>; skillPaths: Record<string, string> } {
  if (!spec || typeof spec.goal !== "string" || !spec.goal.trim()) fail("INVALID_SPEC", "Missing non-empty goal.");
  const rb = spec.root_budget;
  if (!rb || !Number.isInteger(rb.max_transitions) || rb.max_transitions < 1 || !Number.isInteger(rb.max_replans) || rb.max_replans < 0 || !Number.isInteger(rb.max_node_attempts) || rb.max_node_attempts < 1) {
    fail("INVALID_SPEC", "Invalid root_budget.");
  }
  if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) fail("INVALID_SPEC", "Missing non-empty nodes list.");

  const nodes: Record<string, StoredNodeSpec> = {};
  const skillPaths: Record<string, string> = {};
  for (const raw of spec.nodes) {
    const nid = raw?.node_id;
    if (typeof nid !== "string" || !nid || nodes[nid]) fail("INVALID_SPEC", `Invalid/duplicate node_id: ${String(nid)}`);
    const iso = (raw.isolation_mode ?? "none") as IsolationMode;
    const eff = (raw.effect_class ?? "reversible_local") as EffectClass;
    const req = (raw.required_standing ?? "self_reported") as RequiredStanding;
    const vcmd = raw.verifier_cmd ?? null;
    const hasVerifyFn = typeof raw.verify === "function";
    const ma = raw.max_attempts ?? 1;
    if (!VALID_ISO.has(iso) || !VALID_EFF.has(eff) || !VALID_REQ.has(req)) fail("INVALID_SPEC", `Node ${nid}: invalid enum.`);
    if (req === "deterministic_passed" && !vcmd && !hasVerifyFn) fail("INVALID_SPEC", `Node ${nid}: deterministic_passed needs verify() or verifier_cmd.`);
    if (req === "independently_verified" && iso !== "fresh_context_required") fail("INVALID_SPEC", `Node ${nid}: independently_verified needs fresh_context_required.`);
    if (vcmd !== null && (!Array.isArray(vcmd) || vcmd.length === 0 || !vcmd.every((x) => typeof x === "string"))) {
      fail("INVALID_SPEC", `Node ${nid}: verifier_cmd must be non-empty string[] or null.`);
    }
    if (!Number.isInteger(ma) || ma < 1 || ma > rb.max_node_attempts || typeof raw.output_artifact !== "string" || !raw.output_artifact) {
      fail("INVALID_SPEC", `Node ${nid}: invalid max_attempts or output_artifact.`);
    }
    skillPaths[raw.skill_ref] = resolveSkill(catalogRoot, raw.skill_ref);
    nodes[nid] = {
      node_id: nid,
      depends_on: [...(raw.depends_on ?? [])],
      skill_ref: raw.skill_ref,
      input_artifacts: [...(raw.input_artifacts ?? [])],
      output_artifact: raw.output_artifact,
      isolation_mode: iso,
      effect_class: eff,
      required_standing: req,
      verifier_cmd: vcmd,
      verify_sha256: hasVerifyFn ? sha256Text(raw.verify!.toString()) : null,
      when_sha256: typeof raw.when === "function" ? sha256Text(raw.when.toString()) : null,
      max_attempts: ma,
      revise_target: raw.revise_target ?? null,
    };
  }

  const indeg: Record<string, number> = {};
  const children: Record<string, string[]> = {};
  for (const nid of Object.keys(nodes)) {
    indeg[nid] = 0;
    children[nid] = [];
  }
  for (const [nid, n] of Object.entries(nodes)) {
    for (const d of n.depends_on) {
      if (!nodes[d]) fail("INVALID_SPEC", `Node ${nid} depends on unknown node '${d}'.`);
      children[d].push(nid);
      indeg[nid] += 1;
    }
  }
  const q = Object.keys(nodes).filter((nid) => indeg[nid] === 0);
  const topo: string[] = [];
  while (q.length > 0) {
    const cur = q.shift()!;
    topo.push(cur);
    for (const ch of children[cur]) {
      indeg[ch] -= 1;
      if (indeg[ch] === 0) q.push(ch);
    }
  }
  if (topo.length !== Object.keys(nodes).length) fail("DAG_CYCLE", "Plan contains a dependency cycle.");

  const anc: Record<string, Set<string>> = Object.fromEntries(topo.map((id) => [id, new Set<string>()]));
  for (const nid of topo) {
    for (const d of nodes[nid].depends_on) {
      anc[nid].add(d);
      for (const a of anc[d]) anc[nid].add(a);
    }
  }
  for (const [nid, n] of Object.entries(nodes)) {
    if (n.revise_target !== null && !anc[nid].has(n.revise_target)) {
      fail("INVALID_SPEC", `Node ${nid} revise_target '${n.revise_target}' must be an ancestor.`);
    }
  }
  return { topo, nodes, skillPaths };
}

const newRuntime = (spec: StoredNodeSpec): RuntimeNode => ({
  spec, execution_axis: "pending", standing_axis: "none", commit_axis: "none",
  attempts: 0, active_token: null, recorded_input_hashes: {}, revision_feedback_artifact: null,
});

function artifactIntact(art: ArtifactRecord | undefined, expectedHash?: string): boolean {
  if (!art || !fs.existsSync(art.path) || !fs.statSync(art.path).isFile()) return false;
  const h = sha256File(art.path);
  return h === art.content_sha256 && (expectedHash === undefined || h === expectedHash);
}

function isSatisfied(n: RuntimeNode, arts: Record<string, ArtifactRecord>): boolean {
  if (n.execution_axis === "skipped_branch") return true;
  if (n.execution_axis !== "produced" && n.execution_axis !== "skipped_cached") return false;
  if (STANDING_RANK[n.standing_axis] < STANDING_RANK[n.spec.required_standing]) return false;
  if (n.spec.effect_class === "irreversible_gate" && n.commit_axis !== "committed") return false;
  if (n.spec.effect_class !== "irreversible_gate" && n.commit_axis !== "staged" && n.commit_axis !== "committed") return false;
  if (!artifactIntact(arts[n.spec.output_artifact])) return false;
  return Object.entries(n.recorded_input_hashes).every(([aid, h]) => artifactIntact(arts[aid], h));
}

function cascadeStale(nodes: Record<string, RuntimeNode>, rootNid: string): string[] {
  const children: Record<string, string[]> = Object.fromEntries(Object.keys(nodes).map((k) => [k, []]));
  for (const [nid, n] of Object.entries(nodes)) {
    for (const d of n.spec.depends_on) if (children[d]) children[d].push(nid);
  }
  const q = [...(children[rootNid] ?? [])];
  const seen = new Set<string>();
  const staled: string[] = [];
  while (q.length > 0) {
    const cur = q.shift()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const dn = nodes[cur];
    if (dn.execution_axis !== "pending" || dn.standing_axis !== "none") {
      dn.execution_axis = "pending";
      dn.standing_axis = "stale";
      dn.commit_axis = "none";
      dn.active_token = null;
      staled.push(cur);
    }
    q.push(...(children[cur] ?? []));
  }
  return staled;
}

function evalStatus(state: State, hooks: LoadedHooks): Record<string, unknown> {
  const { nodes, artifacts } = state;
  if (state.run_status === "DONE" || state.run_status === "HALTED_BUDGET" || state.run_status === "ABORTED" || state.run_status === "REPLANNING") {
    return { run_status: state.run_status, ready_nodes: [], budget: state.budget };
  }
  const blocked = Object.keys(nodes).filter((id) => nodes[id].commit_axis === "awaiting_owner_gate");
  if (blocked.length > 0) {
    state.run_status = "BLOCKED_GATE";
    return { run_status: "BLOCKED_GATE", blocked_nodes: blocked, ready_nodes: [], budget: state.budget };
  }

  // Evaluate deterministic conditional branches (when) in topo order
  const standings = Object.fromEntries(Object.entries(nodes).map(([k, v]) => [k, v.standing_axis])) as Record<string, StandingAxis>;
  for (const nid of state.topo_order) {
    const n = nodes[nid];
    if (n.execution_axis === "running" || isSatisfied(n, artifacts)) continue;
    const deps = n.spec.depends_on.map((d) => nodes[d]);
    if (!deps.every((d) => isSatisfied(d, artifacts))) continue;
    if (deps.some((d) => d.execution_axis === "skipped_branch")) {
      n.execution_axis = "skipped_branch";
      continue;
    }
    const whenFn = hooks.when[nid];
    if (whenFn && !whenFn({ artifacts, standings })) {
      n.execution_axis = "skipped_branch";
    }
  }

  if (Object.values(nodes).every((n) => isSatisfied(n, artifacts))) {
    state.run_status = "DONE";
    return { run_status: "DONE", ready_nodes: [], budget: state.budget };
  }

  const ready: unknown[] = [];
  const running: string[] = [];
  const exhausted: string[] = [];
  for (const nid of state.topo_order) {
    const n = nodes[nid];
    if (isSatisfied(n, artifacts)) continue;
    if (n.execution_axis === "running") {
      running.push(nid);
      continue;
    }
    if (!n.spec.depends_on.every((d) => isSatisfied(nodes[d], artifacts))) continue;
    if (n.attempts >= n.spec.max_attempts) {
      exhausted.push(nid);
      continue;
    }
    if (state.budget.transitions_remaining <= 0) continue;
    n.execution_axis = "ready";
    const resolvedInputs = Object.fromEntries(
      n.spec.input_artifacts.filter((a) => artifacts[a]).map((a) => [a, {
        path: artifacts[a].path, content_sha256: artifacts[a].content_sha256, provenance_tier: artifacts[a].provenance_tier,
      }]),
    );
    ready.push({
      node_id: nid, skill_ref: n.spec.skill_ref, skill_path: state.skill_paths[n.spec.skill_ref],
      output_artifact: n.spec.output_artifact, isolation_mode: n.spec.isolation_mode,
      effect_class: n.spec.effect_class, required_standing: n.spec.required_standing,
      attempts_used: n.attempts, max_attempts: n.spec.max_attempts,
      revision_feedback: n.revision_feedback_artifact ? (artifacts[n.revision_feedback_artifact] ?? null) : null,
      input_artifacts: resolvedInputs,
    });
  }

  if (ready.length === 0 && running.length === 0) {
    state.run_status = "HALTED_BUDGET";
    state.halt_reason = exhausted.length > 0 ? `Exhausted max_attempts: ${exhausted.join(", ")}` : "Transition budget exhausted.";
    return { run_status: "HALTED_BUDGET", halt_reason: state.halt_reason, ready_nodes: [], budget: state.budget };
  }
  return { run_status: state.run_status, epoch_id: state.epoch_id, running_nodes: running, ready_nodes: ready, budget: state.budget };
}

function parseFlags(argv: string[]): { cmd: string; flags: Record<string, string | boolean> } {
  const [cmd, ...rest] = argv;
  if (!cmd) fail("USAGE", "Subcommand required: init | next | start | advance | replan | approve");
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const tok = rest[i];
    if (!tok.startsWith("--")) fail("USAGE", `Unexpected positional argument: ${tok}`);
    const key = tok.slice(2);
    if (key === "force") {
      flags[key] = true;
    } else {
      const val = rest[i + 1];
      if (val === undefined || val.startsWith("--")) fail("USAGE", `Missing value for --${key}`);
      flags[key] = val;
      i += 1;
    }
  }
  return { cmd, flags };
}

const reqStr = (flags: Record<string, string | boolean>, key: string): string => {
  const v = flags[key];
  if (typeof v !== "string" || !v) fail("USAGE", `Missing required --${key}`);
  return v;
};

async function main(): Promise<void> {
  const { cmd, flags } = parseFlags(process.argv.slice(2));
  const sdir = path.resolve(typeof flags["state-dir"] === "string" ? flags["state-dir"] : ".sm");

  if (cmd === "init") {
    const sp = path.resolve(reqStr(flags, "spec"));
    const cat = path.resolve(reqStr(flags, "catalog-root"));
    if (!fs.existsSync(cat) || !fs.statSync(cat).isDirectory()) fail("CATALOG_NOT_FOUND", `Catalog not found: ${cat}`);
    const rf = path.join(sdir, "receipts.jsonl");
    if (fs.existsSync(rf) && !flags.force) fail("ALREADY_INITIALIZED", `State exists in ${sdir}; pass --force.`);
    if (fs.existsSync(rf)) fs.unlinkSync(rf);
    const { spec } = await loadSpecModule(sp);
    const { topo, nodes, skillPaths } = validateSpec(spec, cat);
    const state: State = {
      epoch_id: 1, goal: spec.goal, run_status: "ACTIVE", seq: 0,
      spec_path: sp, spec_sha256: sha256File(sp), kernel_sha256: sha256File(SELF_PATH),
      catalog_root: cat, skill_paths: skillPaths, root_budget_limit: spec.root_budget,
      budget: { transitions_remaining: spec.root_budget.max_transitions, replans_remaining: spec.root_budget.max_replans },
      topo_order: topo, nodes: Object.fromEntries(topo.map((id) => [id, newRuntime(nodes[id])])), artifacts: {},
    };
    saveState(sdir, state);
    logReceipt(sdir, state, "INIT");
    emit({ status: "INITIALIZED", epoch_id: 1, spec_sha256: state.spec_sha256, topo_order: topo, budget: state.budget });
  }

  if (cmd === "next") {
    const { state, hooks } = await loadVerified(sdir);
    const out = evalStatus(state, hooks);
    saveState(sdir, state);
    emit(out);
  }

  if (cmd === "start") {
    const { state, hooks } = await loadVerified(sdir);
    const nid = reqStr(flags, "node");
    const host = reqStr(flags, "host");
    const tier = reqStr(flags, "tier") as CapabilityTier;
    if (!VALID_TIERS.has(tier)) fail("INVALID_TIER", `Invalid tier: ${tier}`);
    evalStatus(state, hooks);
    if (state.run_status !== "ACTIVE" || !state.nodes[nid]) fail("INVALID_START", `run_status=${state.run_status}, node=${nid}`);
    const n = state.nodes[nid];
    if (isSatisfied(n, state.artifacts) || n.execution_axis === "running") fail("INVALID_STATE", `Node ${nid} already satisfied/skipped or running.`);
    const unmet = n.spec.depends_on.filter((d) => !isSatisfied(state.nodes[d], state.artifacts));
    if (unmet.length > 0) fail("UNMET_DEPENDENCIES", `Unmet dependencies for ${nid}: ${unmet.join(", ")}`);
    if (n.attempts >= n.spec.max_attempts || state.budget.transitions_remaining <= 0) fail("BUDGET_EXHAUSTED", `Node ${nid} or root budget exhausted.`);

    const prev = n.execution_axis;
    state.seq += 1;
    state.budget.transitions_remaining -= 1;
    n.attempts += 1;
    n.execution_axis = "running";
    n.active_token = state.seq;
    n.active_host = host;
    n.active_tier = tier;
    n.recorded_input_hashes = Object.fromEntries(
      n.spec.input_artifacts.filter((a) => state.artifacts[a]).map((a) => [a, state.artifacts[a].content_sha256]),
    );
    saveState(sdir, state);
    logReceipt(sdir, state, "START", { node_id: nid, actor_host: host, actor_tier: tier, from_state: prev, to_state: "running", attempt: n.attempts });
    emit({ status: "STARTED", node_id: nid, fencing_token: state.seq, attempt: n.attempts, budget: state.budget });
  }

  if (cmd === "advance") {
    const { state, hooks } = await loadVerified(sdir);
    const nid = reqStr(flags, "node");
    const token = Number(reqStr(flags, "token"));
    const outcome = (typeof flags.outcome === "string" ? flags.outcome : "produced") as AdvanceOutcome;
    const provenance = (typeof flags.provenance === "string" ? flags.provenance : "internal_verified") as ProvenanceTier;
    const isoHonored = flags["isolation-honored"] === "true";
    if (!VALID_PROV.has(provenance) || !["produced", "disputed", "replan"].includes(outcome)) fail("INVALID_ADVANCE", "Invalid provenance or outcome.");
    if (state.run_status !== "ACTIVE" || !state.nodes[nid]) fail("INVALID_ADVANCE", `run_status=${state.run_status}, node=${nid}`);
    const n = state.nodes[nid];
    if (n.execution_axis !== "running") fail("NOT_RUNNING", `Node ${nid} is not running.`);
    if (n.active_token !== token) fail("STALE_FENCING_TOKEN", `Token mismatch for ${nid}.`, { expected_token: n.active_token, provided_token: token });

    const ap = path.resolve(reqStr(flags, "artifact"));
    const ep = typeof flags.evidence === "string" ? path.resolve(flags.evidence) : null;
    if (!fs.existsSync(ap) || !fs.statSync(ap).isFile() || (ep && (!fs.existsSync(ep) || !fs.statSync(ep).isFile()))) {
      fail("ARTIFACT_NOT_FOUND", `Missing artifact (${ap}) or evidence (${ep}).`);
    }
    const ah = sha256File(ap);
    const eh = ep ? [sha256File(ep)] : [];
    const aid = n.spec.output_artifact;
    const changed = Boolean(state.artifacts[aid] && state.artifacts[aid].content_sha256 !== ah);
    state.artifacts[aid] = {
      artifact_id: aid, path: ap, content_sha256: ah, produced_by_node: nid,
      produced_in_epoch: state.epoch_id, provenance_tier: provenance, evidence_refs: eh,
    };
    let staled = changed ? cascadeStale(state.nodes, nid) : [];
    const flagsOut: string[] = [];
    let checkRes: Record<string, unknown> | null = null;
    let loopAct: string | null = null;
    n.active_token = null;

    if (outcome === "replan") {
      n.execution_axis = "produced";
      n.standing_axis = "disputed";
      state.run_status = "REPLANNING";
    } else if (outcome === "disputed") {
      n.execution_axis = "produced";
      n.standing_axis = "disputed";
      n.commit_axis = "staged";
      const rt = n.spec.revise_target;
      if (rt) {
        const tgt = state.nodes[rt];
        if (tgt.attempts >= tgt.spec.max_attempts || state.budget.transitions_remaining <= 0) {
          state.run_status = "HALTED_BUDGET";
          state.halt_reason = `Loop cap hit on ${rt}.`;
          loopAct = "halted_loop_cap";
        } else {
          tgt.execution_axis = "pending";
          tgt.standing_axis = "stale";
          tgt.commit_axis = "none";
          tgt.active_token = null;
          tgt.revision_feedback_artifact = aid;
          staled = [...new Set([...staled, ...cascadeStale(state.nodes, rt)])].sort();
          loopAct = `reset_revise_target:${rt}`;
        }
      }
    } else {
      const verifyFn = hooks.verify[nid];
      let ranDet = false;
      let detOk = true;
      if (verifyFn) {
        ranDet = true;
        const res = await verifyFn({
          artifactPath: ap, content: fs.readFileSync(ap, "utf8"), artifactSha256: ah,
          evidencePath: ep, evidenceContent: ep ? fs.readFileSync(ep, "utf8") : null,
        });
        detOk = res.ok;
        checkRes = { kind: "inline_ts_verify", passed: res.ok, ...(res.ok ? { summary: res.summary ?? "" } : { reason: res.reason }) };
      }
      if (detOk && n.spec.verifier_cmd) {
        ranDet = true;
        const [bin, ...rest] = n.spec.verifier_cmd.map((x) => x.replaceAll("{artifact}", ap).replaceAll("{evidence}", ep ?? ""));
        const p = spawnSync(bin, rest, { encoding: "utf8" });
        detOk = p.status === 0;
        checkRes = { kind: "verifier_cmd", cmd: [bin, ...rest], returncode: p.status, passed: detOk, stderr_tail: (p.stderr ?? "").slice(-300) };
      }
      if (ranDet && !detOk) {
        n.execution_axis = "failed";
        n.standing_axis = "disputed";
        n.commit_axis = "none";
      } else {
        n.execution_axis = "produced";
        n.standing_axis = ranDet ? "deterministic_passed" : "self_reported";
        if (provenance === "untrusted_external") flagsOut.push("tainted_provenance");
        if (n.spec.isolation_mode === "fresh_context_required") {
          if (isoHonored && n.active_tier !== "tier0_chat_only" && provenance !== "untrusted_external") {
            n.standing_axis = "independently_verified";
          } else {
            flagsOut.push("isolation_degraded");
          }
        }
        if (n.spec.effect_class === "irreversible_gate" && STANDING_RANK[n.standing_axis] >= STANDING_RANK[n.spec.required_standing]) {
          n.commit_axis = "awaiting_owner_gate";
          state.run_status = "BLOCKED_GATE";
        } else {
          n.commit_axis = "staged";
        }
      }
    }

    const axes = { execution_axis: n.execution_axis, standing_axis: n.standing_axis, commit_axis: n.commit_axis };
    state.seq += 1;
    const nxt = evalStatus(state, hooks);
    saveState(sdir, state);
    const rec = logReceipt(sdir, state, "ADVANCE", {
      node_id: nid, fencing_token_used: token, actor_host: n.active_host, actor_tier: n.active_tier,
      outcome, artifact_id: aid, artifact_sha256: ah, evidence_hashes: eh,
      axes, checks_run: checkRes, degradation_flags: flagsOut, staled_downstream: staled, loop_action: loopAct,
    });
    emit({ receipt: rec, next: nxt });
  }

  if (cmd === "replan") {
    const { state } = await loadVerified(sdir);
    if (state.budget.replans_remaining <= 0) fail("REPLAN_BUDGET_EXHAUSTED", "No replans remaining.");
    const sp = path.resolve(reqStr(flags, "spec"));
    const rp = path.resolve(reqStr(flags, "reason"));
    if (!fs.existsSync(rp) || !fs.statSync(rp).isFile()) fail("PATH_NOT_FOUND", `Missing reason file: ${rp}`);
    const cat = path.resolve(typeof flags["catalog-root"] === "string" ? flags["catalog-root"] : state.catalog_root);
    const { spec: newSpec, hooks: newHooks } = await loadSpecModule(sp);
    const { topo, nodes: nodesMap, skillPaths } = validateSpec(newSpec, cat);
    const lim = state.root_budget_limit.max_node_attempts;
    for (const [nid, ns] of Object.entries(nodesMap)) {
      if (ns.max_attempts > lim) fail("BUDGET_ESCALATION", `Node ${nid} max_attempts exceeds epoch-1 limit (${lim}).`);
    }

    const newNodes: Record<string, RuntimeNode> = {};
    const cached: string[] = [];
    const eqKeys: (keyof StoredNodeSpec)[] = [
      "skill_ref", "output_artifact", "isolation_mode", "effect_class",
      "required_standing", "verifier_cmd", "verify_sha256", "when_sha256", "input_artifacts",
    ];
    for (const nid of topo) {
      const ns = nodesMap[nid];
      const rn = newRuntime(ns);
      const old = state.nodes[nid];
      const same = old && isSatisfied(old, state.artifacts)
        && old.execution_axis !== "skipped_branch"
        && eqKeys.every((k) => JSON.stringify(old.spec[k]) === JSON.stringify(ns[k]))
        && ns.depends_on.every((d) => cached.includes(d))
        && artifactIntact(state.artifacts[ns.output_artifact]);
      if (same) {
        rn.execution_axis = "skipped_cached";
        rn.standing_axis = old.standing_axis;
        rn.commit_axis = old.commit_axis;
        rn.attempts = old.attempts;
        rn.recorded_input_hashes = { ...old.recorded_input_hashes };
        cached.push(nid);
      } else if (old && old.spec.skill_ref === ns.skill_ref) {
        rn.attempts = old.attempts;
      }
      newNodes[nid] = rn;
    }

    state.epoch_id += 1;
    state.goal = newSpec.goal;
    state.spec_path = sp;
    state.spec_sha256 = sha256File(sp);
    state.catalog_root = cat;
    state.skill_paths = skillPaths;
    state.topo_order = topo;
    state.nodes = newNodes;
    state.run_status = "ACTIVE";
    state.seq += 1;
    state.budget.replans_remaining -= 1;
    state.budget.transitions_remaining = Math.min(state.budget.transitions_remaining, newSpec.root_budget.max_transitions);
    const nxt = evalStatus(state, newHooks);
    saveState(sdir, state);
    const rec = logReceipt(sdir, state, "REPLAN", { reason_sha256: sha256File(rp), cached_nodes: cached });
    emit({ receipt: rec, next: nxt });
  }

  if (cmd === "approve") {
    const { state, hooks } = await loadVerified(sdir);
    const nid = reqStr(flags, "node");
    const decision = reqStr(flags, "decision");
    const by = reqStr(flags, "by");
    if (decision !== "approve" && decision !== "reject") fail("USAGE", "--decision must be approve or reject");
    const n = state.nodes[nid];
    if (!n || n.commit_axis !== "awaiting_owner_gate") fail("NO_GATE_PENDING", `Node ${nid} is not awaiting_owner_gate.`);
    n.commit_axis = decision === "approve" ? "committed" : "rolled_back";
    state.run_status = decision === "approve" ? "ACTIVE" : "ABORTED";
    state.seq += 1;
    const nxt = evalStatus(state, hooks);
    saveState(sdir, state);
    const rec = logReceipt(sdir, state, "OWNER_GATE", { node_id: nid, decision, approved_by: by, note: typeof flags.note === "string" ? flags.note : "" });
    emit({ receipt: rec, next: nxt });
  }

  fail("USAGE", `Unknown subcommand: ${cmd}`);
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === SELF_PATH) {
  main().catch((err: unknown) => fail("INTERNAL_ERROR", err instanceof Error ? err.message : String(err)));
}
