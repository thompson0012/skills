#!/usr/bin/env node
/** Frozen Micro-Kernel State Machine v1.2 (2B Control Inversion + Control Plane) — zero-dep Node 22.6+/26+ native TS. */
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

export type ExecutionAxis = "pending" | "ready" | "running" | "produced" | "failed" | "skipped_cached" | "skipped_branch";
export type StandingAxis = "none" | "stale" | "disputed" | "self_reported" | "deterministic_passed" | "independently_verified";
export type RequiredStanding = "self_reported" | "deterministic_passed" | "independently_verified";
export type CommitAxis = "none" | "staged" | "awaiting_owner_gate" | "committed" | "rolled_back";
export type IsolationMode = "none" | "fresh_context_required";
export type EffectClass = "reversible_local" | "irreversible_gate";
export type NodeRole = "worker" | "verifier_gate";
export type CapabilityTier = "tier2_subagent" | "tier1_single_shell" | "tier0_chat_only";
export type ProvenanceTier = "owner_directive" | "internal_verified" | "untrusted_external";
export type RunStatus = "ACTIVE" | "PAUSED" | "REPLANNING" | "BLOCKED_GATE" | "DONE" | "HALTED_BUDGET" | "ABORTED";
export type AdvanceOutcome = "produced" | "disputed" | "replan";

export interface InputArtifactView {
  readonly path: string;
  readonly contentSha256: string;
  readonly provenanceTier: ProvenanceTier;
  readonly content: string;
}

export interface VerifyContext {
  readonly artifactPath: string;
  readonly content: string;
  readonly artifactSha256: string;
  readonly evidencePath: string | null;
  readonly evidenceContent: string | null;
  readonly inputArtifacts: Readonly<Record<string, InputArtifactView>>;
}
export type VerifyResult = { ok: true; summary?: string } | { ok: false; reason: string };

export interface DeclarativeChecks {
  min_chars?: number;
  required_substrings?: string[];
  min_distinct_urls?: number;
  reject_url_hosts?: string[];
}

export interface RouteContext {
  readonly artifacts: Readonly<Record<string, Readonly<ArtifactRecord>>>;
  readonly standings: Readonly<Record<string, StandingAxis>>;
}

export interface NodeSpec {
  node_id: string;
  depends_on?: string[];
  skill_ref?: string | null;
  node_role?: NodeRole;
  input_artifacts?: string[];
  output_artifact: string;
  isolation_mode?: IsolationMode;
  effect_class?: EffectClass;
  required_standing?: RequiredStanding;
  declarative_checks?: DeclarativeChecks | null;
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
  skill_ref: string | null;
  skill_sha256: string | null;
  node_role: NodeRole;
  input_artifacts: string[];
  output_artifact: string;
  isolation_mode: IsolationMode;
  effect_class: EffectClass;
  required_standing: RequiredStanding;
  declarative_checks: DeclarativeChecks | null;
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
  lease_expires_at: string | null;
  active_host?: string;
  active_tier?: CapabilityTier;
  recorded_input_hashes: Record<string, string>;
  revision_feedback_artifact: string | null;
  last_failure_fingerprint: string | null;
}

interface SteeringNote {
  seq: number;
  timestamp: string;
  node_id: string | null;
  note: string;
}

export interface ArtifactRecord {
  artifact_id: string;
  path: string;
  content_sha256: string;
  produced_by_node: string;
  produced_in_epoch: number;
  provenance_tier: ProvenanceTier;
  audited_input_taint?: boolean;
  evidence_refs: string[];
  evidence_paths?: string[];
}

interface State {
  epoch_id: number;
  goal: string;
  run_status: RunStatus;
  halt_reason?: string;
  seq: number;
  allow_verifier_cmd: boolean;
  spec_path: string;
  spec_sha256: string;
  kernel_sha256: string;
  catalog_root: string;
  skill_paths: Record<string, string>;
  root_budget_limit: PlanSpec["root_budget"];
  budget: { transitions_remaining: number; replans_remaining: number };
  attempt_ledger: { by_node: Record<string, number>; by_output: Record<string, number> };
  topo_order: string[];
  nodes: Record<string, RuntimeNode>;
  artifacts: Record<string, ArtifactRecord>;
  steering_notes: SteeringNote[];
}

interface LoadedHooks {
  verify: Record<string, NonNullable<NodeSpec["verify"]>>;
  when: Record<string, NonNullable<NodeSpec["when"]>>;
}

const STANDING_RANK: Record<StandingAxis, number> = {
  none: 0, stale: 0, disputed: 0, self_reported: 1, deterministic_passed: 2, independently_verified: 3,
};
const PROVENANCE_RANK: Record<ProvenanceTier, number> = {
  owner_directive: 0, internal_verified: 1, untrusted_external: 2,
};
const VALID_REQ = new Set<string>(["self_reported", "deterministic_passed", "independently_verified"]);
const VALID_ISO = new Set<string>(["none", "fresh_context_required"]);
const VALID_EFF = new Set<string>(["reversible_local", "irreversible_gate"]);
const VALID_ROLES = new Set<string>(["worker", "verifier_gate"]);
const VALID_TIERS = new Set<string>(["tier2_subagent", "tier1_single_shell", "tier0_chat_only"]);
const VALID_PROV = new Set<string>(["owner_directive", "internal_verified", "untrusted_external"]);
const SAFE_NODE_BUILTINS = new Set<string>(["node:crypto", "node:path", "node:url"]);
const SELF_PATH = fs.realpathSync(fileURLToPath(import.meta.url));
const LOCK_STALE_MS = 30_000;
const LOCK_TIMEOUT_MS = 5_000;
const DEFAULT_LEASE_TTL_SEC = 1800;

const sha256Text = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");
const sha256File = (p: string): string => createHash("sha256").update(fs.readFileSync(p)).digest("hex");

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === "object") {
    Object.freeze(obj);
    for (const v of Object.values(obj as Record<string, unknown>)) deepFreeze(v);
  }
  return obj;
}

class CliExit extends Error {
  code: number;
  payload: unknown;
  constructor(code: number, payload: unknown) {
    super("CLI_EXIT");
    this.code = code;
    this.payload = payload;
  }
}

function emit(payload: unknown, code = 0): never {
  throw new CliExit(code, payload);
}

function fail(error: string, message: string, extra: Record<string, unknown> = {}): never {
  throw new CliExit(1, { error, message, ...extra });
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: any) {
    return err?.code === "EPERM";
  }
}

async function withStateLock<T>(sdir: string, fn: () => Promise<T> | T): Promise<T> {
  fs.mkdirSync(sdir, { recursive: true });
  const lockPath = path.join(sdir, ".lock");
  const nonce = randomBytes(8).toString("hex");
  const tmpLock = path.join(sdir, `.lock.tmp.${process.pid}.${nonce}`);
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let acquiredIno: number | null = null;

  fs.writeFileSync(tmpLock, JSON.stringify({ pid: process.pid, nonce, acquired_at: Date.now() }), "utf8");
  try {
    const tmpIno = fs.statSync(tmpLock).ino;
    while (acquiredIno === null) {
      try {
        // Atomic link publishes an already-populated file (never 0 bytes on disk)
        fs.linkSync(tmpLock, lockPath);
        acquiredIno = tmpIno;
      } catch (err: any) {
        if (err?.code !== "EEXIST") throw err;
        try {
          const st = fs.statSync(lockPath);
          let stale = Date.now() - st.mtimeMs > LOCK_STALE_MS;
          if (!stale && st.size > 0) {
            try {
              const meta = JSON.parse(fs.readFileSync(lockPath, "utf8"));
              stale = Date.now() - Number(meta.acquired_at ?? st.mtimeMs) > LOCK_STALE_MS || !isPidAlive(Number(meta.pid));
            } catch {
              stale = Date.now() - st.mtimeMs > 1000;
            }
          } else if (!stale && st.size === 0) {
            // 0-byte orphan from external/crashed writer: reclaim after grace period
            stale = Date.now() - st.mtimeMs > 1000;
          }
          if (stale) {
            // Atomic rename steals stale lock exclusively (only 1 contender wins; never unlinks a fresh live lock)
            const claimed = path.join(sdir, `.lock.stale.${process.pid}.${randomBytes(4).toString("hex")}`);
            try {
              fs.renameSync(lockPath, claimed);
              try { fs.unlinkSync(claimed); } catch {}
              continue;
            } catch { /* another contender won rename or lock rotated */ }
          }
        } catch { /* lock disappeared; retry */ }
        if (Date.now() >= deadline) fail("LOCK_TIMEOUT", `Could not acquire state lock at ${lockPath} within ${LOCK_TIMEOUT_MS}ms.`);
        await new Promise((r) => setTimeout(r, 15 + Math.floor(Math.random() * 20)));
      }
    }
  } finally {
    try { fs.unlinkSync(tmpLock); } catch {}
  }

  try {
    return await fn();
  } finally {
    // Ownership-verified unlock: only unlink if lockPath still points to our exact inode
    try {
      if (fs.statSync(lockPath).ino === acquiredIno) fs.unlinkSync(lockPath);
    } catch {}
  }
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

const GUARDED_PLAN_URLS = new Set<string>();
let importHookInstalled = false;
let blockedImportError: CliExit | null = null;

function ensurePlanImportHook(): void {
  if (importHookInstalled) return;
  importHookInstalled = true;
  process.on("unhandledRejection", (reason: unknown) => {
    if (reason instanceof CliExit || (reason as any)?.cause instanceof CliExit) return;
    throw reason;
  });
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      const parentClean = context.parentURL ? context.parentURL.split("?")[0] : "";
      if (parentClean && GUARDED_PLAN_URLS.has(parentClean)) {
        if (specifier.startsWith("node:")) {
          if (!SAFE_NODE_BUILTINS.has(specifier)) {
            blockedImportError = new CliExit(1, {
              error: "UNSAFE_PLAN_IMPORT",
              message: `Disallowed node:* built-in in plan .ts (allowed: ${[...SAFE_NODE_BUILTINS].join(", ")}): ${specifier}`,
            });
            throw blockedImportError;
          }
          return nextResolve(specifier, context);
        }
        const parentFile = fileURLToPath(parentClean);
        const rawPath = specifier.startsWith("file://")
          ? fileURLToPath(specifier)
          : path.resolve(path.dirname(parentFile), specifier);
        const resolved = fs.existsSync(rawPath) ? fs.realpathSync(rawPath) : rawPath;
        if (resolved !== SELF_PATH) {
          blockedImportError = new CliExit(1, {
            error: "UNSAFE_PLAN_IMPORT",
            message: `Plan .ts may only import sm.ts or safe node built-ins; rejected: ${specifier}`,
          });
          throw blockedImportError;
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

async function loadSpecModule(specPath: string): Promise<{ spec: PlanSpec; hooks: LoadedHooks }> {
  if (!fs.existsSync(specPath) || !fs.statSync(specPath).isFile()) fail("SPEC_NOT_FOUND", `Spec file not found: ${specPath}`);
  let raw: unknown;
  if (specPath.endsWith(".json")) {
    raw = JSON.parse(fs.readFileSync(specPath, "utf8"));
  } else if (specPath.endsWith(".ts") || specPath.endsWith(".mts")) {
    const realSpec = fs.realpathSync(specPath);
    const baseUrl = pathToFileURL(realSpec).href;
    ensurePlanImportHook();
    GUARDED_PLAN_URLS.add(baseUrl);
    blockedImportError = null;
    try {
      const mod = await import(`${baseUrl}?h=${sha256File(realSpec).slice(0, 12)}`);
      // Flush microtask queue so unawaited `void import(...)` attempts trip blockedImportError before init returns
      await new Promise((r) => setImmediate(r));
      if (blockedImportError) throw blockedImportError;
      raw = mod.default ?? mod.plan;
    } catch (err: unknown) {
      if (blockedImportError) throw blockedImportError;
      if (err instanceof CliExit) throw err;
      const cause = (err as any)?.cause;
      if (cause instanceof CliExit) throw cause;
      throw err;
    }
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

function resolveSkill(catalogRoot: string, ref: string): { skillPath: string; skillSha: string } {
  if (!ref || ref.includes("/") || ref.includes("\\") || ref.includes("..") || path.isAbsolute(ref)) {
    fail("INVALID_SKILL_REF", `Unsafe skill_ref: ${ref}`);
  }
  const root = path.resolve(catalogRoot);
  const md = path.resolve(root, ref, "SKILL.md");
  const rel = path.relative(root, md);
  if (rel.startsWith("..") || path.isAbsolute(rel)) fail("INVALID_SKILL_REF", `skill_ref escapes catalog: ${ref}`);
  if (!fs.existsSync(md) || !fs.statSync(md).isFile()) fail("SKILL_NOT_IN_CATALOG", `Skill '${ref}' missing at ${md}`);
  return { skillPath: md, skillSha: sha256File(md) };
}

function validateSpec(
  spec: PlanSpec,
  catalogRoot: string,
  allowVerifierCmd: boolean,
): { topo: string[]; nodes: Record<string, StoredNodeSpec>; skillPaths: Record<string, string> } {
  if (!spec || typeof spec.goal !== "string" || !spec.goal.trim()) fail("INVALID_SPEC", "Missing non-empty goal.");
  const rb = spec.root_budget;
  if (!rb || !Number.isInteger(rb.max_transitions) || rb.max_transitions < 1 || !Number.isInteger(rb.max_replans) || rb.max_replans < 0 || !Number.isInteger(rb.max_node_attempts) || rb.max_node_attempts < 1) {
    fail("INVALID_SPEC", "Invalid root_budget.");
  }
  if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) fail("INVALID_SPEC", "Missing non-empty nodes list.");

  const nodes: Record<string, StoredNodeSpec> = {};
  const skillPaths: Record<string, string> = {};
  const seenOutputs = new Set<string>();

  for (const raw of spec.nodes) {
    const nid = raw?.node_id;
    if (typeof nid !== "string" || !nid || nodes[nid]) fail("INVALID_SPEC", `Invalid/duplicate node_id: ${String(nid)}`);
    const iso = (raw.isolation_mode ?? "none") as IsolationMode;
    const eff = (raw.effect_class ?? "reversible_local") as EffectClass;
    const req = (raw.required_standing ?? "self_reported") as RequiredStanding;
    const role = (raw.node_role ?? (iso === "fresh_context_required" && req === "independently_verified" ? "verifier_gate" : "worker")) as NodeRole;
    const vcmd = raw.verifier_cmd ?? null;
    const dchecks = raw.declarative_checks ?? null;
    const hasVerifyFn = typeof raw.verify === "function";
    const ma = raw.max_attempts ?? 1;

    if (!VALID_ISO.has(iso) || !VALID_EFF.has(eff) || !VALID_REQ.has(req) || !VALID_ROLES.has(role)) {
      fail("INVALID_SPEC", `Node ${nid}: invalid enum.`);
    }
    if (role === "verifier_gate" && iso !== "fresh_context_required") {
      fail("INVALID_SPEC", `Node ${nid}: verifier_gate requires isolation_mode=fresh_context_required.`);
    }
    if (dchecks !== null) {
      const hasRule = (typeof dchecks.min_chars === "number" && dchecks.min_chars >= 1)
        || (Array.isArray(dchecks.required_substrings) && dchecks.required_substrings.length > 0)
        || (typeof dchecks.min_distinct_urls === "number" && dchecks.min_distinct_urls >= 1)
        || (Array.isArray(dchecks.reject_url_hosts) && dchecks.reject_url_hosts.length > 0);
      if (!hasRule) fail("INVALID_SPEC", `Node ${nid}: declarative_checks must define at least one active rule.`);
    }
    if (req === "deterministic_passed" && !vcmd && !hasVerifyFn && !dchecks) {
      fail("INVALID_SPEC", `Node ${nid}: deterministic_passed needs verify(), declarative_checks, or verifier_cmd.`);
    }
    if (req === "independently_verified" && (iso !== "fresh_context_required" || role !== "verifier_gate")) {
      fail("INVALID_SPEC", `Node ${nid}: independently_verified requires isolation_mode=fresh_context_required and node_role=verifier_gate.`);
    }
    if (vcmd !== null) {
      if (!allowVerifierCmd) fail("VERIFIER_CMD_DISABLED", `Node ${nid}: external verifier_cmd requires --allow-verifier-cmd on init (prefer declarative_checks or inline verify).`);
      if (!Array.isArray(vcmd) || vcmd.length === 0 || !vcmd.every((x) => typeof x === "string")) {
        fail("INVALID_SPEC", `Node ${nid}: verifier_cmd must be non-empty string[] or null.`);
      }
    }
    if (!Number.isInteger(ma) || ma < 1 || ma > rb.max_node_attempts || typeof raw.output_artifact !== "string" || !raw.output_artifact) {
      fail("INVALID_SPEC", `Node ${nid}: invalid max_attempts or output_artifact.`);
    }
    if (seenOutputs.has(raw.output_artifact)) {
      fail("DUPLICATE_OUTPUT_ARTIFACT", `Duplicate output_artifact '${raw.output_artifact}' declared on node ${nid}.`);
    }
    seenOutputs.add(raw.output_artifact);

    let skillRef: string | null = null;
    let skillSha: string | null = null;
    if (raw.skill_ref !== undefined && raw.skill_ref !== null) {
      if (typeof raw.skill_ref !== "string") fail("INVALID_SKILL_REF", `Node ${nid}: skill_ref must be string or null.`);
      const resolved = resolveSkill(catalogRoot, raw.skill_ref);
      skillRef = raw.skill_ref;
      skillSha = resolved.skillSha;
      skillPaths[skillRef] = resolved.skillPath;
    }

    nodes[nid] = {
      node_id: nid,
      depends_on: [...(raw.depends_on ?? [])],
      skill_ref: skillRef,
      skill_sha256: skillSha,
      node_role: role,
      input_artifacts: [...(raw.input_artifacts ?? [])],
      output_artifact: raw.output_artifact,
      isolation_mode: iso,
      effect_class: eff,
      required_standing: req,
      declarative_checks: dchecks,
      verifier_cmd: vcmd,
      verify_sha256: hasVerifyFn ? sha256Text(raw.verify!.toString()) : null,
      when_sha256: typeof raw.when === "function" ? sha256Text(raw.when.toString()) : null,
      max_attempts: ma,
      revise_target: raw.revise_target ?? null,
    };
  }

  const indeg: Record<string, number> = Object.fromEntries(Object.keys(nodes).map((k) => [k, 0]));
  const children: Record<string, string[]> = Object.fromEntries(Object.keys(nodes).map((k) => [k, []]));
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
  const desc: Record<string, Set<string>> = Object.fromEntries(topo.map((id) => [id, new Set<string>()]));
  for (const nid of topo) {
    for (const d of nodes[nid].depends_on) {
      anc[nid].add(d);
      for (const a of anc[d]) anc[nid].add(a);
    }
  }
  for (const nid of topo) {
    for (const a of anc[nid]) desc[a].add(nid);
  }
  for (const [nid, n] of Object.entries(nodes)) {
    if (n.revise_target !== null) {
      const rt = n.revise_target;
      if (!anc[nid].has(rt)) fail("INVALID_SPEC", `Node ${nid} revise_target '${rt}' must be an ancestor.`);
      if (nodes[rt].effect_class === "irreversible_gate") {
        fail("INVALID_SPEC", `Node ${nid} cannot set revise_target to irreversible_gate node '${rt}'.`);
      }
      // Forbid ANY transitive descendant of rt (including siblings) from being an irreversible_gate (M10)
      for (const d of desc[rt]) {
        if (nodes[d].effect_class === "irreversible_gate") {
          fail("INVALID_SPEC", `Node ${nid} revise_target '${rt}' has irreversible_gate descendant '${d}' that would be staled on revision.`);
        }
      }
    }
  }
  return { topo, nodes, skillPaths };
}

const newRuntime = (spec: StoredNodeSpec): RuntimeNode => ({
  spec, execution_axis: "pending", standing_axis: "none", commit_axis: "none",
  attempts: 0, active_token: null, lease_expires_at: null, recorded_input_hashes: {}, revision_feedback_artifact: null,
  last_failure_fingerprint: null,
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
    if (dn.spec.effect_class === "irreversible_gate" && dn.commit_axis === "committed") {
      fail("IRREVERSIBLE_CASCADE_BLOCKED", `Cannot stale already-committed irreversible_gate node '${cur}'.`);
    }
    if (dn.execution_axis !== "pending" || dn.standing_axis !== "none") {
      dn.execution_axis = "pending";
      dn.standing_axis = "stale";
      dn.commit_axis = "none";
      dn.active_token = null;
      dn.lease_expires_at = null;
      staled.push(cur);
    }
    q.push(...(children[cur] ?? []));
  }
  return staled;
}

function runDeclarativeChecks(checks: DeclarativeChecks, content: string): VerifyResult {
  if (checks.min_chars !== undefined && content.trim().length < checks.min_chars) {
    return { ok: false, reason: `Content too short (${content.trim().length} < ${checks.min_chars} chars)` };
  }
  if (checks.required_substrings) {
    const lower = content.toLowerCase();
    const missing = checks.required_substrings.filter((s) => !lower.includes(s.toLowerCase()));
    if (missing.length > 0) return { ok: false, reason: `Missing required substrings: ${missing.join(", ")}` };
  }
  if (checks.min_distinct_urls !== undefined || checks.reject_url_hosts) {
    const rawUrls = content.match(/https?:\/\/[^\s)>\]"']+/g) ?? [];
    const cleaned = rawUrls.map((u) => u.replace(/[.,;]+$/, ""));
    const rejected = new Set((checks.reject_url_hosts ?? []).map((h) => h.toLowerCase()));
    const forbiddenFound = new Set<string>();
    const valid = new Set<string>();
    for (const u of cleaned) {
      try {
        const host = new URL(u).hostname.toLowerCase();
        if (rejected.has(host)) {
          forbiddenFound.add(host);
        } else {
          valid.add(u);
        }
      } catch { /* ignore malformed */ }
    }
    if (forbiddenFound.size > 0) {
      return { ok: false, reason: `Rejected URL host(s) found: ${[...forbiddenFound].join(", ")}` };
    }
    if (checks.min_distinct_urls !== undefined && valid.size < checks.min_distinct_urls) {
      return { ok: false, reason: `Need >= ${checks.min_distinct_urls} accepted distinct URLs, found ${valid.size}` };
    }
  }
  return { ok: true, summary: `declarative_checks passed (${content.length} chars)` };
}

function buildVerifyContextFromArtifacts(
  artifacts: Record<string, ArtifactRecord>,
  inputIds: string[],
  ap: string,
  ah: string,
  ep: string | null,
): VerifyContext {
  const inputArtifacts: Record<string, InputArtifactView> = {};
  for (const aid of inputIds) {
    const rec = artifacts[aid];
    if (rec && fs.existsSync(rec.path)) {
      inputArtifacts[aid] = {
        path: rec.path,
        contentSha256: rec.content_sha256,
        provenanceTier: rec.provenance_tier,
        content: fs.readFileSync(rec.path, "utf8"),
      };
    }
  }
  return deepFreeze({
    artifactPath: ap,
    content: fs.readFileSync(ap, "utf8"),
    artifactSha256: ah,
    evidencePath: ep,
    evidenceContent: ep && fs.existsSync(ep) ? fs.readFileSync(ep, "utf8") : null,
    inputArtifacts,
  });
}

function evalStatus(state: State, hooks: LoadedHooks): Record<string, unknown> {
  const { nodes, artifacts } = state;
  if (state.run_status === "DONE") {
    for (const n of Object.values(nodes)) {
      if (n.execution_axis !== "skipped_branch" && !artifactIntact(artifacts[n.spec.output_artifact])) {
        fail("TAMPER_DETECTED", `Post-DONE artifact missing or corrupted on disk for node '${n.spec.node_id}'.`);
      }
    }
    return { run_status: "DONE", ready_nodes: [], budget: state.budget };
  }
  if (state.run_status === "PAUSED") {
    const now = Date.now();
    const running = state.topo_order
      .filter((id) => nodes[id].execution_axis === "running")
      .map((id) => ({
        node_id: id,
        active_host: nodes[id].active_host ?? null,
        attempt: nodes[id].attempts,
        lease_expires_at: nodes[id].lease_expires_at,
        expired: nodes[id].lease_expires_at ? now >= Date.parse(nodes[id].lease_expires_at) : false,
      }));
    return { run_status: "PAUSED", running_nodes: running, ready_nodes: [], budget: state.budget };
  }
  if (state.run_status === "HALTED_BUDGET" || state.run_status === "ABORTED" || state.run_status === "REPLANNING") {
    return { run_status: state.run_status, ...(state.halt_reason ? { halt_reason: state.halt_reason } : {}), ready_nodes: [], budget: state.budget };
  }
  const blocked = Object.keys(nodes).filter((id) => nodes[id].commit_axis === "awaiting_owner_gate");
  if (blocked.length > 0) {
    state.run_status = "BLOCKED_GATE";
    return {
      run_status: "BLOCKED_GATE",
      blocked_nodes: blocked.map((id) => ({
        node_id: id,
        artifact_id: nodes[id].spec.output_artifact,
        artifact_sha256: artifacts[nodes[id].spec.output_artifact]?.content_sha256 ?? null,
      })),
      ready_nodes: [],
      budget: state.budget,
    };
  }

  // Evaluate deterministic conditional branches (when) using frozen clones (zero mutation allowed)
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
    if (whenFn) {
      const frozenCtx: RouteContext = deepFreeze(structuredClone({ artifacts, standings }));
      if (!whenFn(frozenCtx)) n.execution_axis = "skipped_branch";
    }
  }

  if (Object.values(nodes).every((n) => isSatisfied(n, artifacts))) {
    state.run_status = "DONE";
    return { run_status: "DONE", ready_nodes: [], budget: state.budget };
  }

  const ready: unknown[] = [];
  const running: unknown[] = [];
  const exhausted: string[] = [];
  const now = Date.now();
  for (const nid of state.topo_order) {
    const n = nodes[nid];
    if (isSatisfied(n, artifacts)) continue;
    if (n.execution_axis === "running") {
      running.push({
        node_id: nid,
        active_host: n.active_host ?? null,
        attempt: n.attempts,
        lease_expires_at: n.lease_expires_at,
        expired: n.lease_expires_at ? now >= Date.parse(n.lease_expires_at) : false,
      });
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
    const applicableSteering = (state.steering_notes ?? []).filter((s) => s.node_id === null || s.node_id === nid);
    ready.push({
      node_id: nid,
      node_role: n.spec.node_role,
      skill_ref: n.spec.skill_ref,
      skill_path: n.spec.skill_ref ? state.skill_paths[n.spec.skill_ref] : null,
      output_artifact: n.spec.output_artifact,
      isolation_mode: n.spec.isolation_mode,
      effect_class: n.spec.effect_class,
      required_standing: n.spec.required_standing,
      attempts_used: n.attempts,
      max_attempts: n.spec.max_attempts,
      revision_feedback: n.revision_feedback_artifact ? (artifacts[n.revision_feedback_artifact] ?? null) : null,
      input_artifacts: resolvedInputs,
      steering_notes: applicableSteering,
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
  if (!cmd) fail("USAGE", "Subcommand required: init | next | start | advance | reclaim | pause | resume | steer | replan | approve | export-artifacts");
  const boolFlags = new Set(["force", "allow-verifier-cmd"]);
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const tok = rest[i];
    if (!tok.startsWith("--")) fail("USAGE", `Unexpected positional argument: ${tok}`);
    const key = tok.slice(2);
    if (boolFlags.has(key)) {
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
    const allowVcmd = Boolean(flags["allow-verifier-cmd"]);
    const seedPath = typeof flags["seed-artifacts"] === "string" ? path.resolve(flags["seed-artifacts"]) : null;
    if (!fs.existsSync(cat) || !fs.statSync(cat).isDirectory()) fail("CATALOG_NOT_FOUND", `Catalog not found: ${cat}`);
    if (seedPath && (!fs.existsSync(seedPath) || !fs.statSync(seedPath).isFile())) fail("PATH_NOT_FOUND", `Seed manifest not found: ${seedPath}`);
    // Validate BEFORE touching any existing state or receipts (M12)
    const { spec, hooks } = await loadSpecModule(sp);
    const { topo, nodes, skillPaths } = validateSpec(spec, cat, allowVcmd);

    const seedArtifacts: Record<string, ArtifactRecord> = {};
    const seedStandings: Record<string, StandingAxis> = {};
    if (seedPath) {
      const manifest = JSON.parse(fs.readFileSync(seedPath, "utf8"));
      for (const [aid, entry] of Object.entries<any>(manifest.artifacts ?? {})) {
        if (!entry?.path || !entry?.content_sha256 || !VALID_PROV.has(entry.provenance_tier)) continue;
        const ap = path.resolve(entry.path);
        if (!fs.existsSync(ap) || !fs.statSync(ap).isFile() || sha256File(ap) !== entry.content_sha256) continue;
        seedArtifacts[aid] = {
          artifact_id: aid, path: ap, content_sha256: entry.content_sha256,
          produced_by_node: "seeded", produced_in_epoch: 0,
          provenance_tier: entry.provenance_tier,
          ...(entry.audited_input_taint ? { audited_input_taint: true } : {}),
          evidence_refs: Array.isArray(entry.evidence_refs) ? entry.evidence_refs : [],
          evidence_paths: Array.isArray(entry.evidence_paths) ? entry.evidence_paths : [],
        };
        if (entry.standing_axis && entry.standing_axis in STANDING_RANK) {
          seedStandings[aid] = entry.standing_axis as StandingAxis;
        }
      }
    }

    const runtimeNodes: Record<string, RuntimeNode> = {};
    const activeArtifacts: Record<string, ArtifactRecord> = { ...seedArtifacts };
    const seededNodes: string[] = [];
    for (const nid of topo) {
      const ns = nodes[nid];
      const rn = newRuntime(ns);
      const seededArt = seedArtifacts[ns.output_artifact];
      const seededStanding = seedStandings[ns.output_artifact];
      let canSeed = Boolean(
        seededArt && seededStanding
        && ns.effect_class !== "irreversible_gate"
        && STANDING_RANK[seededStanding] >= STANDING_RANK[ns.required_standing]
        && ns.depends_on.every((d) => seededNodes.includes(d))
        && ns.input_artifacts.every((a) => Boolean(activeArtifacts[a])),
      );
      if (canSeed && ns.declarative_checks) {
        if (!runDeclarativeChecks(ns.declarative_checks, fs.readFileSync(seededArt.path, "utf8")).ok) canSeed = false;
      }
      if (canSeed && hooks.verify[nid]) {
        const res = await hooks.verify[nid](buildVerifyContextFromArtifacts(activeArtifacts, ns.input_artifacts, seededArt.path, seededArt.content_sha256, seededArt.evidence_paths?.[0] ?? null));
        if (!res.ok) canSeed = false;
      }
      if (canSeed) {
        rn.execution_axis = "skipped_cached";
        rn.standing_axis = seededStanding;
        rn.commit_axis = "staged";
        rn.recorded_input_hashes = Object.fromEntries(ns.input_artifacts.map((a) => [a, activeArtifacts[a].content_sha256]));
        seededNodes.push(nid);
      }
      runtimeNodes[nid] = rn;
    }

    await withStateLock(sdir, () => {
      const sf = path.join(sdir, "state.json");
      const rf = path.join(sdir, "receipts.jsonl");
      if ((fs.existsSync(sf) || fs.existsSync(rf)) && !flags.force) {
        fail("ALREADY_INITIALIZED", `State exists in ${sdir}; pass --force.`);
      }
      if (fs.existsSync(rf)) fs.unlinkSync(rf);
      const state: State = {
        epoch_id: 1, goal: spec.goal, run_status: "ACTIVE", seq: 0, allow_verifier_cmd: allowVcmd,
        spec_path: sp, spec_sha256: sha256File(sp), kernel_sha256: sha256File(SELF_PATH),
        catalog_root: cat, skill_paths: skillPaths, root_budget_limit: spec.root_budget,
        budget: { transitions_remaining: spec.root_budget.max_transitions, replans_remaining: spec.root_budget.max_replans },
        attempt_ledger: { by_node: {}, by_output: {} },
        topo_order: topo, nodes: runtimeNodes, artifacts: activeArtifacts, steering_notes: [],
      };
      saveState(sdir, state);
      logReceipt(sdir, state, "INIT", { seeded_nodes: seededNodes });
      emit({ status: "INITIALIZED", epoch_id: 1, spec_sha256: state.spec_sha256, topo_order: topo, seeded_nodes: seededNodes, budget: state.budget });
    });
  }

  if (cmd === "next") {
    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
      const res = evalStatus(state, hooks);
      saveState(sdir, state);
      return res;
    });
    emit(out);
  }

  if (cmd === "start") {
    const nid = reqStr(flags, "node");
    const host = reqStr(flags, "host");
    const tier = reqStr(flags, "tier") as CapabilityTier;
    const ttlSec = typeof flags["lease-ttl-sec"] === "string" ? Number(flags["lease-ttl-sec"]) : DEFAULT_LEASE_TTL_SEC;
    if (!VALID_TIERS.has(tier)) fail("INVALID_TIER", `Invalid tier: ${tier}`);
    if (!Number.isFinite(ttlSec) || ttlSec < 1) fail("USAGE", "Invalid --lease-ttl-sec.");

    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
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
      state.attempt_ledger.by_node[nid] = Math.max(state.attempt_ledger.by_node[nid] ?? 0, n.attempts);
      state.attempt_ledger.by_output[n.spec.output_artifact] = Math.max(state.attempt_ledger.by_output[n.spec.output_artifact] ?? 0, n.attempts);
      n.execution_axis = "running";
      n.active_token = state.seq;
      n.lease_expires_at = new Date(Date.now() + ttlSec * 1000).toISOString();
      n.active_host = host;
      n.active_tier = tier;
      n.recorded_input_hashes = Object.fromEntries(
        n.spec.input_artifacts.filter((a) => state.artifacts[a]).map((a) => [a, state.artifacts[a].content_sha256]),
      );
      saveState(sdir, state);
      logReceipt(sdir, state, "START", {
        node_id: nid, actor_host: host, actor_tier: tier, from_state: prev, to_state: "running",
        attempt: n.attempts, lease_expires_at: n.lease_expires_at,
      });
      return { status: "STARTED", node_id: nid, fencing_token: state.seq, attempt: n.attempts, lease_expires_at: n.lease_expires_at, budget: state.budget };
    });
    emit(out);
  }

  if (cmd === "pause") {
    const reason = typeof flags.reason === "string" ? flags.reason : "owner_pause";
    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
      if (state.run_status !== "ACTIVE") fail("INVALID_PAUSE", `Can only pause an ACTIVE run (current: ${state.run_status}).`);
      state.run_status = "PAUSED";
      state.seq += 1;
      const nxt = evalStatus(state, hooks);
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "PAUSE", { reason });
      return { receipt: rec, next: nxt };
    });
    emit(out);
  }

  if (cmd === "resume") {
    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
      if (state.run_status !== "PAUSED") fail("INVALID_RESUME", `Can only resume a PAUSED run (current: ${state.run_status}).`);
      state.run_status = "ACTIVE";
      state.seq += 1;
      const nxt = evalStatus(state, hooks);
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "RESUME");
      return { receipt: rec, next: nxt };
    });
    emit(out);
  }

  if (cmd === "steer") {
    const note = reqStr(flags, "note");
    const targetNode = typeof flags.node === "string" ? flags.node : null;
    const out = await withStateLock(sdir, async () => {
      const { state } = await loadVerified(sdir);
      if (state.run_status !== "ACTIVE" && state.run_status !== "PAUSED" && state.run_status !== "REPLANNING") {
        fail("STEER_FORBIDDEN_STATE", `Cannot steer run in terminal/gate state (${state.run_status}).`);
      }
      if (targetNode && !state.nodes[targetNode]) fail("UNKNOWN_NODE", `Unknown target node: ${targetNode}`);
      state.seq += 1;
      const entry: SteeringNote = { seq: state.seq, timestamp: new Date().toISOString(), node_id: targetNode, note };
      state.steering_notes = [...(state.steering_notes ?? []), entry];
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "STEER", { target_node: targetNode, note });
      return { receipt: rec, steering_count: state.steering_notes.length };
    });
    emit(out);
  }

  if (cmd === "export-artifacts") {
    const outPath = path.resolve(reqStr(flags, "out"));
    const res = await withStateLock(sdir, async () => {
      const { state } = await loadVerified(sdir);
      const exported: Record<string, unknown> = {};
      for (const n of Object.values(state.nodes)) {
        if (!isSatisfied(n, state.artifacts) || n.execution_axis === "skipped_branch") continue;
        if (STANDING_RANK[n.standing_axis] < STANDING_RANK.deterministic_passed) continue;
        const aid = n.spec.output_artifact;
        const art = state.artifacts[aid];
        if (art && artifactIntact(art)) {
          exported[aid] = {
            path: art.path, content_sha256: art.content_sha256,
            provenance_tier: art.provenance_tier, standing_axis: n.standing_axis,
            audited_input_taint: Boolean(art.audited_input_taint),
            evidence_refs: art.evidence_refs, evidence_paths: art.evidence_paths ?? [],
          };
        }
      }
      const manifest = { exported_from_goal: state.goal, exported_at: new Date().toISOString(), artifacts: exported };
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
      return { status: "EXPORTED", out: outPath, artifact_ids: Object.keys(exported) };
    });
    emit(res);
  }

  if (cmd === "reclaim") {
    const nid = reqStr(flags, "node");
    const reason = typeof flags.reason === "string" ? flags.reason : "";
    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
      const n = state.nodes[nid];
      if (!n || n.execution_axis !== "running") fail("NOT_RUNNING", `Node ${nid} is not currently running.`);
      const expired = n.lease_expires_at ? Date.now() >= Date.parse(n.lease_expires_at) : false;
      if (!expired && !reason) {
        fail("LEASE_ACTIVE", `Node ${nid} lease has not expired (${n.lease_expires_at}); pass --reason to explicitly reclaim a crashed lease.`);
      }
      const deadToken = n.active_token;
      n.active_token = null;
      n.lease_expires_at = null;
      n.execution_axis = "failed";
      n.standing_axis = "none";
      n.commit_axis = "none";
      state.seq += 1;
      const nxt = evalStatus(state, hooks);
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "RECLAIM", { node_id: nid, reclaimed_token: deadToken, expired, reason: reason || "lease_expired" });
      return { receipt: rec, next: nxt };
    });
    emit(out);
  }

  if (cmd === "advance") {
    const nid = reqStr(flags, "node");
    const token = Number(reqStr(flags, "token"));
    const outcome = (typeof flags.outcome === "string" ? flags.outcome : "produced") as AdvanceOutcome;
    const declaredProv = (typeof flags.provenance === "string" ? flags.provenance : "internal_verified") as ProvenanceTier;
    const isoHonored = flags["isolation-honored"] === "true";
    if (!VALID_PROV.has(declaredProv) || !["produced", "disputed", "replan"].includes(outcome)) fail("INVALID_ADVANCE", "Invalid provenance or outcome.");
    const ap = path.resolve(reqStr(flags, "artifact"));
    const ep = typeof flags.evidence === "string" ? path.resolve(flags.evidence) : null;
    if (!fs.existsSync(ap) || !fs.statSync(ap).isFile() || (ep && (!fs.existsSync(ep) || !fs.statSync(ep).isFile()))) {
      fail("ARTIFACT_NOT_FOUND", `Missing artifact (${ap}) or evidence (${ep}).`);
    }

    // Phase 1 (outside lock): pre-validate token and execute potentially slow deterministic checks (C2)
    const pre = await loadVerified(sdir);
    if ((pre.state.run_status !== "ACTIVE" && pre.state.run_status !== "PAUSED") || !pre.state.nodes[nid]) fail("INVALID_ADVANCE", `run_status=${pre.state.run_status}, node=${nid}`);
    const preNode = pre.state.nodes[nid];
    if (preNode.execution_axis !== "running") fail("NOT_RUNNING", `Node ${nid} is not running.`);
    if (preNode.active_token !== token) fail("STALE_FENCING_TOKEN", `Token mismatch for ${nid}.`, { expected_token: preNode.active_token, provided_token: token });

    const ah = sha256File(ap);
    const eh = ep ? [sha256File(ep)] : [];
    const artSize = fs.statSync(ap).size;
    let ranDet = false;
    let detOk = true;
    let checkRes: Record<string, unknown> | null = null;
    if (outcome === "produced") {
      if (preNode.spec.declarative_checks) {
        ranDet = true;
        const r = runDeclarativeChecks(preNode.spec.declarative_checks, fs.readFileSync(ap, "utf8"));
        detOk = r.ok;
        checkRes = { kind: "declarative_checks", passed: r.ok, ...(r.ok ? { summary: r.summary ?? "" } : { reason: r.reason }) };
      }
      if (detOk && pre.hooks.verify[nid]) {
        ranDet = true;
        const r = await pre.hooks.verify[nid](buildVerifyContextFromArtifacts(pre.state.artifacts, preNode.spec.input_artifacts, ap, ah, ep));
        detOk = r.ok;
        checkRes = { kind: "inline_ts_verify", passed: r.ok, ...(r.ok ? { summary: r.summary ?? "" } : { reason: r.reason }) };
      }
      if (detOk && preNode.spec.verifier_cmd) {
        ranDet = true;
        const [bin, ...rest] = preNode.spec.verifier_cmd.map((x) => x.replaceAll("{artifact}", ap).replaceAll("{evidence}", ep ?? ""));
        const p = spawnSync(bin, rest, { encoding: "utf8" });
        detOk = p.status === 0;
        checkRes = { kind: "verifier_cmd", cmd: [bin, ...rest], returncode: p.status, passed: detOk, stderr_tail: (p.stderr ?? "").slice(-300) };
      }
    }

    // Phase 2 (under exclusive state lock): re-verify CAS state & commit atomically (allow in-flight worker to finish cleanly while PAUSED)
    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
      if ((state.run_status !== "ACTIVE" && state.run_status !== "PAUSED") || !state.nodes[nid]) fail("INVALID_ADVANCE", `run_status=${state.run_status}, node=${nid}`);
      const n = state.nodes[nid];
      if (n.execution_axis !== "running") fail("NOT_RUNNING", `Node ${nid} is no longer running.`);
      if (n.active_token !== token) fail("STALE_FENCING_TOKEN", `Token changed while verifying ${nid}.`, { expected_token: n.active_token, provided_token: token });
      if (sha256File(ap) !== ah) fail("TAMPER_DETECTED", `Artifact ${ap} mutated on disk during verification.`);

      const aid = n.spec.output_artifact;
      const flagsOut: string[] = [];
      let loopAct: string | null = null;
      let staled: string[] = [];

      // C1: Compute inherited input taint vs verifier_gate trust boundary
      let worstInputProv: ProvenanceTier = "owner_directive";
      for (const inpId of n.spec.input_artifacts) {
        const p = state.artifacts[inpId]?.provenance_tier;
        if (p && PROVENANCE_RANK[p] > PROVENANCE_RANK[worstInputProv]) worstInputProv = p;
      }
      const hasUntrustedInput = worstInputProv === "untrusted_external";
      const isCleanVerifierGate = n.spec.node_role === "verifier_gate"
        && n.spec.isolation_mode === "fresh_context_required"
        && isoHonored
        && n.active_tier !== "tier0_chat_only"
        && declaredProv !== "untrusted_external";

      let effectiveProv: ProvenanceTier = declaredProv;
      if (n.spec.node_role === "worker" && PROVENANCE_RANK[worstInputProv] > PROVENANCE_RANK[effectiveProv]) {
        effectiveProv = worstInputProv;
        flagsOut.push("inherited_taint");
      } else if (n.spec.node_role === "verifier_gate") {
        if (isCleanVerifierGate) {
          effectiveProv = "internal_verified"; // Verifier gate outputs review verdict, never self-elevates to owner_directive
        } else if (PROVENANCE_RANK[worstInputProv] > PROVENANCE_RANK[effectiveProv]) {
          effectiveProv = worstInputProv;
          flagsOut.push("inherited_taint");
        }
      }

      n.active_token = null;
      n.lease_expires_at = null;
      let commitArtifact = true;

      if (outcome === "replan") {
        n.execution_axis = "produced";
        n.standing_axis = "disputed";
        state.run_status = "REPLANNING";
      } else if (outcome === "disputed") {
        n.execution_axis = "produced";
        n.standing_axis = "disputed";
        n.commit_axis = "staged";
      } else if (ranDet && !detOk) {
        // M11: Do NOT overwrite state.artifacts on failed deterministic check
        // v1.2: Semantic no-progress circuit breaker (identical failed artifact + reason twice -> halt immediately)
        commitArtifact = false;
        n.execution_axis = "failed";
        n.standing_axis = "disputed";
        n.commit_axis = "none";
        const failReason = String(checkRes?.reason ?? checkRes?.stderr_tail ?? checkRes?.returncode ?? "failed");
        const failFp = sha256Text(`${ah}|${failReason}`);
        if (n.last_failure_fingerprint === failFp) {
          flagsOut.push("no_progress_loop");
          state.run_status = "HALTED_BUDGET";
          state.halt_reason = `No-progress loop detected on '${nid}': identical failed artifact and reason repeated.`;
        }
        n.last_failure_fingerprint = failFp;
      } else {
        n.last_failure_fingerprint = null;
        n.execution_axis = "produced";
        n.standing_axis = ranDet ? "deterministic_passed" : "self_reported";
        if (effectiveProv === "untrusted_external") flagsOut.push("tainted_provenance");
        if (n.spec.node_role === "verifier_gate") {
          if (artSize === 0) {
            flagsOut.push("empty_artifact_blocked");
            commitArtifact = false;
          } else if (isCleanVerifierGate) {
            n.standing_axis = "independently_verified";
          } else {
            flagsOut.push("isolation_degraded");
            if (n.spec.required_standing === "independently_verified") commitArtifact = false;
          }
        }
        if (n.spec.effect_class === "irreversible_gate" && STANDING_RANK[n.standing_axis] >= STANDING_RANK[n.spec.required_standing]) {
          n.commit_axis = "awaiting_owner_gate";
          state.run_status = "BLOCKED_GATE";
        } else {
          n.commit_axis = "staged";
        }
      }

      // M14: Snapshot node's true transition axes BEFORE any downstream cascadeStale!
      const axes = { execution_axis: n.execution_axis, standing_axis: n.standing_axis, commit_axis: n.commit_axis };

      if (commitArtifact) {
        const prevArt = state.artifacts[aid];
        const changed = Boolean(prevArt && (prevArt.content_sha256 !== ah || prevArt.provenance_tier !== effectiveProv));
        state.artifacts[aid] = {
          artifact_id: aid, path: ap, content_sha256: ah, produced_by_node: nid,
          produced_in_epoch: state.epoch_id, provenance_tier: effectiveProv,
          ...(n.spec.node_role === "verifier_gate" && hasUntrustedInput ? { audited_input_taint: true } : {}),
          evidence_refs: eh,
          evidence_paths: ep ? [ep] : [],
        };
        if (changed) staled = cascadeStale(state.nodes, nid);
      }

      if (outcome === "disputed" && n.spec.revise_target) {
        const rt = n.spec.revise_target;
        const tgt = state.nodes[rt];
        // M10: Check ALL nodes on the rt -> nid re-execution path so multi-hop loops never burn dead-end runs
        const children: Record<string, string[]> = Object.fromEntries(Object.keys(state.nodes).map((k) => [k, []]));
        const parents: Record<string, string[]> = Object.fromEntries(Object.keys(state.nodes).map((k) => [k, []]));
        for (const [id, nd] of Object.entries(state.nodes)) {
          for (const d of nd.spec.depends_on) {
            children[d]?.push(id);
            parents[id]?.push(d);
          }
        }
        const fromRt = new Set<string>([rt]);
        const q1 = [rt];
        while (q1.length) {
          for (const ch of children[q1.shift()!] ?? []) if (!fromRt.has(ch)) { fromRt.add(ch); q1.push(ch); }
        }
        const toNid = new Set<string>([nid]);
        const q2 = [nid];
        while (q2.length) {
          for (const pr of parents[q2.shift()!] ?? []) if (!toNid.has(pr)) { toNid.add(pr); q2.push(pr); }
        }
        const pathNodes = [...fromRt].filter((id) => toNid.has(id));
        const canReverify = pathNodes.every((id) => state.nodes[id].attempts < state.nodes[id].spec.max_attempts)
          && state.budget.transitions_remaining >= pathNodes.length;
        if (!canReverify) {
          state.run_status = "HALTED_BUDGET";
          state.halt_reason = `Bounded revise loop halted: insufficient attempts/transitions to re-run path [${pathNodes.join(" -> ")}].`;
          loopAct = "halted_loop_cap";
        } else {
          tgt.execution_axis = "pending";
          tgt.standing_axis = "stale";
          tgt.commit_axis = "none";
          tgt.active_token = null;
          tgt.lease_expires_at = null;
          tgt.revision_feedback_artifact = aid;
          staled = [...new Set([...staled, ...cascadeStale(state.nodes, rt)])].sort();
          loopAct = `reset_revise_target:${rt}`;
        }
      }

      state.seq += 1;
      const nxt = evalStatus(state, hooks);
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "ADVANCE", {
        node_id: nid, fencing_token_used: token, actor_host: n.active_host, actor_tier: n.active_tier,
        outcome, artifact_id: aid, artifact_sha256: ah, artifact_committed: commitArtifact,
        effective_provenance: effectiveProv, evidence_hashes: eh,
        axes, checks_run: checkRes, degradation_flags: flagsOut, staled_downstream: staled, loop_action: loopAct,
      });
      return { receipt: rec, next: nxt };
    });
    emit(out);
  }

  if (cmd === "replan") {
    const sp = path.resolve(reqStr(flags, "spec"));
    const rp = path.resolve(reqStr(flags, "reason"));
    if (flags["catalog-root"]) fail("CATALOG_LOCKED", "replan cannot override Epoch-1 --catalog-root.");
    if (!fs.existsSync(rp) || !fs.statSync(rp).isFile()) fail("PATH_NOT_FOUND", `Missing reason file: ${rp}`);

    // Phase 1 (outside lock): load & validate new plan and run async cache re-verification against incremental Epoch-2 state (C2 + H6)
    const pre = await loadVerified(sdir);
    if (pre.state.run_status !== "ACTIVE" && pre.state.run_status !== "REPLANNING" && pre.state.run_status !== "PAUSED") {
      fail("REPLAN_FORBIDDEN_STATE", `replan is only permitted in ACTIVE, PAUSED, or REPLANNING (current: ${pre.state.run_status}).`);
    }
    const activeRunning = Object.keys(pre.state.nodes).filter((id) => pre.state.nodes[id].execution_axis === "running");
    if (activeRunning.length > 0) {
      fail("ACTIVE_LEASES_PENDING", `Cannot replan while nodes are running (${activeRunning.join(", ")}); advance or reclaim them first.`);
    }
    if (pre.state.budget.replans_remaining <= 0) fail("REPLAN_BUDGET_EXHAUSTED", "No replans remaining.");
    const { spec: newSpec, hooks: newHooks } = await loadSpecModule(sp);
    const { topo, nodes: nodesMap, skillPaths } = validateSpec(newSpec, pre.state.catalog_root, pre.state.allow_verifier_cmd);
    const lim = pre.state.root_budget_limit.max_node_attempts;
    for (const [nid, ns] of Object.entries(nodesMap)) {
      if (ns.max_attempts > lim) fail("BUDGET_ESCALATION", `Node ${nid} max_attempts exceeds epoch-1 limit (${lim}).`);
    }

    const eqKeys: (keyof StoredNodeSpec)[] = [
      "depends_on", "skill_ref", "skill_sha256", "node_role", "output_artifact", "isolation_mode",
      "effect_class", "required_standing", "declarative_checks", "verifier_cmd", "verify_sha256", "when_sha256", "input_artifacts",
    ];
    const nextNodes: Record<string, RuntimeNode> = {};
    const nextArtifacts: Record<string, ArtifactRecord> = {};
    const cached: string[] = [];

    for (const nid of topo) {
      const ns = nodesMap[nid];
      const rn = newRuntime(ns);
      const old = pre.state.nodes[nid];
      const oldArt = pre.state.artifacts[ns.output_artifact];
      const inputsAvailableInEpoch2 = ns.input_artifacts.every((aid) => Boolean(nextArtifacts[aid]));
      let canCache = Boolean(
        old && isSatisfied(old, pre.state.artifacts)
        && old.execution_axis !== "skipped_branch"
        && eqKeys.every((k) => JSON.stringify(old.spec[k]) === JSON.stringify(ns[k]))
        && ns.depends_on.every((d) => cached.includes(d))
        && inputsAvailableInEpoch2
        && artifactIntact(oldArt),
      );
      if (canCache && newHooks.when[nid]) {
        const nextStandings = Object.fromEntries(Object.entries(nextNodes).map(([k, v]) => [k, v.standing_axis])) as Record<string, StandingAxis>;
        if (!newHooks.when[nid](deepFreeze(structuredClone({ artifacts: nextArtifacts, standings: nextStandings })))) canCache = false;
      }
      if (canCache && newHooks.verify[nid] && oldArt) {
        const evPath = oldArt.evidence_paths?.[0] ?? null;
        if (evPath && (!fs.existsSync(evPath) || (oldArt.evidence_refs[0] && sha256File(evPath) !== oldArt.evidence_refs[0]))) {
          canCache = false;
        } else {
          const res = await newHooks.verify[nid](buildVerifyContextFromArtifacts(nextArtifacts, ns.input_artifacts, oldArt.path, oldArt.content_sha256, evPath));
          if (!res.ok) canCache = false;
        }
      }
      if (canCache && oldArt) {
        rn.execution_axis = "skipped_cached";
        rn.standing_axis = old.standing_axis;
        rn.commit_axis = old.commit_axis;
        rn.attempts = old.attempts;
        rn.recorded_input_hashes = { ...old.recorded_input_hashes };
        cached.push(nid);
        nextArtifacts[ns.output_artifact] = { ...oldArt };
      } else {
        rn.attempts = Math.max(
          pre.state.attempt_ledger.by_node[nid] ?? 0,
          pre.state.attempt_ledger.by_output[ns.output_artifact] ?? 0,
        );
      }
      nextNodes[nid] = rn;
    }

    // Phase 2 (under exclusive state lock): CAS seq check & atomic commit
    const out = await withStateLock(sdir, async () => {
      const { state } = await loadVerified(sdir);
      if (state.seq !== pre.state.seq) fail("STATE_CONFLICT", "State changed concurrently during replan; retry replan.");
      state.epoch_id += 1;
      state.goal = newSpec.goal;
      state.spec_path = sp;
      state.spec_sha256 = sha256File(sp);
      state.skill_paths = skillPaths;
      state.topo_order = topo;
      state.nodes = nextNodes;
      state.artifacts = nextArtifacts;
      state.run_status = "ACTIVE";
      state.seq += 1;
      state.budget.replans_remaining -= 1;
      state.budget.transitions_remaining = Math.min(state.budget.transitions_remaining, newSpec.root_budget.max_transitions);
      const nxt = evalStatus(state, newHooks);
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "REPLAN", { reason_sha256: sha256File(rp), cached_nodes: cached });
      return { receipt: rec, next: nxt };
    });
    emit(out);
  }

  if (cmd === "approve") {
    const nid = reqStr(flags, "node");
    const decision = reqStr(flags, "decision");
    const by = reqStr(flags, "by");
    const expectedSha = reqStr(flags, "artifact-sha256");
    if (decision !== "approve" && decision !== "reject") fail("USAGE", "--decision must be approve or reject");

    const out = await withStateLock(sdir, async () => {
      const { state, hooks } = await loadVerified(sdir);
      const n = state.nodes[nid];
      if (!n || n.commit_axis !== "awaiting_owner_gate") fail("NO_GATE_PENDING", `Node ${nid} is not awaiting_owner_gate.`);
      const art = state.artifacts[n.spec.output_artifact];
      // H5: Verify exact artifact hash & disk integrity BEFORE committing
      if (decision === "approve") {
        if (!art || art.content_sha256 !== expectedSha || !artifactIntact(art, expectedSha)) {
          fail("ARTIFACT_DRIFT", `Staged artifact for '${nid}' drifted or does not match --artifact-sha256.`, {
            expected: expectedSha, recorded: art?.content_sha256 ?? null,
          });
        }
        const inputsOk = Object.entries(n.recorded_input_hashes).every(([aid, h]) => artifactIntact(state.artifacts[aid], h));
        if (!inputsOk) fail("ARTIFACT_DRIFT", `One or more upstream input artifacts for '${nid}' drifted on disk before approval.`);
      }
      n.commit_axis = decision === "approve" ? "committed" : "rolled_back";
      state.run_status = decision === "approve" ? "ACTIVE" : "ABORTED";
      state.seq += 1;
      const nxt = evalStatus(state, hooks);
      saveState(sdir, state);
      const rec = logReceipt(sdir, state, "OWNER_GATE", {
        node_id: nid, decision, approved_by: by, artifact_sha256: art?.content_sha256 ?? null,
        note: typeof flags.note === "string" ? flags.note : "",
      });
      return { receipt: rec, next: nxt };
    });
    emit(out);
  }

  fail("USAGE", `Unknown subcommand: ${cmd}`);
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === SELF_PATH) {
  main().catch((err: unknown) => {
    if (err instanceof CliExit) {
      process.stdout.write(`${JSON.stringify(err.payload, null, 2)}\n`);
      process.exit(err.code);
    }
    process.stdout.write(`${JSON.stringify({ error: "INTERNAL_ERROR", message: err instanceof Error ? err.message : String(err) }, null, 2)}\n`);
    process.exit(1);
  });
}
