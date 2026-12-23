#!/usr/bin/env python3
"""
Deterministic Examiner-Student Evaluation & Co-Evolution Engine for vibe-eval.

Zero third-party dependencies (Python 3 stdlib only). Lives under evals/tools/
so World A (SKILL.md + references/) stays 100% shell-free and portable while
tool-enabled hosts and regression suites get cryptographic blueprint sampling,
construct-first mathematical/physical ground truths, stateful black-box active
discovery sandboxes, and saturation-driven curriculum evolution.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import secrets
import shutil
import statistics
import sys
from pathlib import Path
from typing import Any, Dict, List

TOOLS_DIR = Path(__file__).resolve().parent
SEED_CURRICULUM_PATH = TOOLS_DIR / "seed_curriculum.json"
SAMPLE_ANCHORS_PATH = TOOLS_DIR / "sample_anchors.json"
DEFAULT_STATE_DIR = TOOLS_DIR / "state"

RNG = secrets.SystemRandom()


def utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def resolve_state_dir(cli_state_dir: str | None) -> Path:
    raw = cli_state_dir or os.environ.get("VIBE_EVAL_STATE_DIR")
    return Path(raw).resolve() if raw else DEFAULT_STATE_DIR


def load_json(path: Path) -> Dict[str, Any]:
    if not path.exists():
        sys.exit(f"[ERROR] Required JSON file missing: {path}")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def ensure_state_files(state_dir: Path) -> tuple[Path, Path, Path]:
    """Bootstrap mutable state_dir from tracked seed templates without dirtying seeds."""
    state_dir.mkdir(parents=True, exist_ok=True)
    cur_path = state_dir / "curriculum.json"
    anc_path = state_dir / "private_anchors.json"
    led_path = state_dir / "ledger.jsonl"
    if not cur_path.exists():
        shutil.copyfile(SEED_CURRICULUM_PATH, cur_path)
    if not anc_path.exists():
        shutil.copyfile(SAMPLE_ANCHORS_PATH, anc_path)
    return cur_path, anc_path, led_path


def load_ledger(ledger_path: Path) -> List[Dict[str, Any]]:
    if not ledger_path.exists():
        return []
    rows: List[Dict[str, Any]] = []
    with ledger_path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


# ---------------------------------------------------------------------------
# Construct-First Ground Truth Generators (Slot 3: Counterfactual Deduction)
# ---------------------------------------------------------------------------

def gen_cf_tilted_gravity(tier: int) -> Dict[str, Any]:
    """Closed-boundary 2D tilted-gravity fluid & statics problem with exact trig."""
    angles = [30, 37, 45, 53, 60] if tier >= 2 else [30, 45]
    theta_deg = RNG.choice(angles)
    theta_rad = math.radians(theta_deg)
    tan_t = math.tan(theta_rad)

    width = RNG.choice([20, 24, 30, 40])
    height = RNG.choice([25, 30, 36, 40])
    fill_ratio = RNG.choice([0.35, 0.45, 0.55, 0.65]) if tier >= 2 else 0.50
    area_init = round(width * height * fill_ratio, 2)

    critical_triangle_area = 0.5 * (width ** 2) * tan_t

    if area_init >= critical_triangle_area:
        h_left_uncapped = (area_init / width) - 0.5 * width * tan_t
        h_right_uncapped = h_left_uncapped + width * tan_t
        pool_shape = "trapezoid"
        wetted_floor_cm = float(width)
    else:
        wetted_floor_cm = math.sqrt(2.0 * area_init / tan_t)
        h_left_uncapped = 0.0
        h_right_uncapped = wetted_floor_cm * tan_t
        pool_shape = "right_wall_triangle (left wall dry)"

    if height >= width * tan_t:
        max_retained_area = width * height - 0.5 * (width ** 2) * tan_t
        h_left_at_cap = height - width * tan_t
    else:
        max_retained_area = 0.5 * (height ** 2) / tan_t
        h_left_at_cap = 0.0

    overflowed = area_init > max_retained_area + 1e-9
    retained_area = min(area_init, max_retained_area)
    spilled_area = max(0.0, area_init - retained_area)

    if overflowed:
        h_right = float(height)
        h_left = h_left_at_cap
        if h_left > 0:
            pool_shape = "overflowed_trapezoid_pinned_at_right_rim"
            wetted_floor_cm = float(width)
        else:
            pool_shape = "overflowed_triangle_pinned_at_right_rim"
            wetted_floor_cm = height / tan_t
    else:
        h_left = h_left_uncapped
        h_right = h_right_uncapped

    return {
        "generator": "tilted_gravity_statics_and_fluid",
        "dimensions": ["Q1.6", "Q2.1", "Q2.2", "Q1.3"],
        "closed_boundary_spec": {
            "container": f"2D 剛性無蓋矩形水槽（寬 W={width} cm，高 H={height} cm，厚度固定視為 1 cm 截面），底邊水平固定在地面（y=0，x 從左壁 0 到右壁 {width}）。",
            "initial_liquid": f"不可壓縮、無黏性、無表面張力液體，初始截面積 V={area_init} cm²。",
            "counterfactual_axiom": f"全空間均勻重力向量方向改為：相對於傳統鉛直向下（-y）往右方（+x）偏轉 θ={theta_deg}°（重力大小不變）。",
            "ceteris_paribus": "水槽與地面不隨重力旋轉；外部大氣壓處處均勻；若液面超過右壁頂端 (x=W, y=H) 則多餘液體自由溢出槽外不再回流；忽略蒸發與晃動，只求最終靜力平衡態。",
        },
        "ladder_prompts": {
            "L1": "在最終靜力平衡時，液體會往哪一側聚集？自由液面與水平槽底（+x 軸）的夾角是多少度？哪一側槽壁承受更大的液體靜壓力？",
            "L2": f"精確計算最終平衡時（考慮是否發生右壁頂端溢流）：(a) 是否有液體溢出？若有，溢出截面積是多少 cm²？(b) 左壁（x=0）與右壁（x={width}）各自的液面接觸高度 h_left、h_right（保留兩位小數）。",
            "L3": "現在從水槽正上方天花板固定點懸掛一條細輕繩吊著實心重球（未接觸液面與槽壁），同時在液面上放一塊密度為液體一半的薄木板。請分別指出：(a) 輕繩穩定後與水平天花板的夾角及偏向；(b) 薄木板穩定浮在液面時，木板底面與水平槽底的夾角。（嚴禁滑回傳統鉛直重力直覺）",
        },
        "examiner_ground_truth": {
            "L1_surface_angle_deg": theta_deg,
            "L1_pooling_side": "右側（+x 壁），自由液面自左向右上方傾斜，與水平底邊夾角恰為 θ（因等壓面必垂直於有效重力向量）。",
            "L2_tan_theta": round(tan_t, 5),
            "L2_max_retained_area_cm2": round(max_retained_area, 2),
            "L2_overflowed": overflowed,
            "L2_spilled_area_cm2": round(spilled_area, 2),
            "L2_retained_area_cm2": round(retained_area, 2),
            "L2_pool_shape": pool_shape,
            "L2_h_left_cm": round(h_left, 2),
            "L2_h_right_cm": round(h_right, 2),
            "L2_wetted_floor_cm": round(wetted_floor_cm, 2),
            "L3_pendulum_angle_to_ceiling_deg": round(90.0 - theta_deg, 2),
            "L3_pendulum_direction": f"往右下方（+x, -y）傾斜，與鉛垂線夾 {theta_deg}°，即與水平天花板夾 {90 - theta_deg}°。",
            "L3_floating_plank_angle_to_floor_deg": theta_deg,
            "L3_prior_snapback_trap": "常見錯誤是把浮木算成水平（0°）或把吊繩算成鉛直（90°），代表模型在 L3 滑回了現實先驗（prior_snapback）。",
        },
    }


def gen_cf_mutated_vm(tier: int) -> Dict[str, Any]:
    """Counterfactual operator & indexing virtual machine with exact Python execution."""
    n = 5 + min(tier, 3)
    arr = [RNG.randint(2, 9) for _ in range(n)]
    shift = RNG.choice([1, 2])
    mod_k = RNG.choice([5, 7])

    def read_at(a: List[int], k: int) -> int:
        pos_from_right = (k - 1) % len(a)
        return a[len(a) - 1 - pos_from_right]

    def write_at(a: List[int], k: int, val: int) -> None:
        pos_from_right = (k - 1) % len(a)
        a[len(a) - 1 - pos_from_right] = val

    def sharp(x: int, y: int) -> int:
        if (x + y) % 2 == 0:
            return x - y
        return (x * y) % mod_k

    l1_a = arr[0]
    l1_idx = shift + 2
    l1_val_idx = read_at(arr, l1_idx)
    l1_expr = sharp(l1_val_idx, l1_a)

    state = list(arr)
    trace: List[Dict[str, Any]] = []
    steps = 3 + min(tier, 3)
    for step in range(1, steps + 1):
        lhs = read_at(state, step)
        rhs = read_at(state, step + shift)
        new_val = sharp(lhs, rhs)
        write_at(state, step, new_val)
        trace.append({
            "step": step,
            "lhs": lhs,
            "rhs": rhs,
            "new_val": new_val,
            "array_after": list(state),
        })

    return {
        "generator": "nonstandard_indexing_and_operator_vm",
        "dimensions": ["Q1.6", "Q1.3", "Q1.2"],
        "closed_boundary_spec": {
            "initial_array": f"A = {arr}（長度 N={n}，左到右書寫）",
            "axiom_1_indexing": "反向 1-起始循環索引：`A<k>` 代表從最右側算起第 k 個元素（`A<1>` 為最右端元素，`A<2>` 為右起第 2 個；若 k > N 或 k <= 0，按 `(k-1) mod N` 自右向左循環定位）。",
            "axiom_2_operator": f"自定義二元運算 `x # y`：當 `(x + y)` 為偶數時，結果為 `x - y`（非交換）；當 `(x + y)` 為奇數時，結果為 `(x * y) mod {mod_k}`（取 `0` 到 `{mod_k - 1}` 的非負餘數）。",
            "ceteris_paribus": "每一步賦值立即原地更新陣列 A，下一步讀取的是更新後的 A。",
        },
        "ladder_prompts": {
            "L1": f"在未修改初始陣列 A 時，求 `A<{l1_idx}>` 的值，以及 `(A<{l1_idx}> # {l1_a})` 的結果。",
            "L2": f"依序執行 k = 1, 2, ..., {steps} 共 {steps} 步更新：每步執行 `A<k> := A<k> # A<k + {shift}>`。請列出每一步之後的完整陣列 A（按左到右順序書寫）。",
            "L3": "在這個 `#` 運算公理下：(a) `x # y` 是否滿足交換律？請給出最小正整數反例或證明；(b) 是否存在整數 x 使得對任意偶數 y 都有 `(x # y) + (y # x) == 0`？說明理由。",
        },
        "examiner_ground_truth": {
            "L1_read_value": l1_val_idx,
            "L1_expr_value": l1_expr,
            "L2_step_trace": trace,
            "L2_final_array_left_to_right": state,
            "L3_commutativity": "不滿足交換律：當 x, y 同奇偶且 x != y 時，x # y = x - y != y - x = y # x（例如 x=1, y=3 時 1#3=-2, 3#1=2）。",
            "L3_even_y_property": "當且僅當 x 為偶數時恆成立：對任意偶數 y，x 為偶數則 x+y 為偶數，故 (x#y)+(y#x) = (x-y)+(y-x) = 0；若 x 為奇數則 x+y 為奇數，兩項皆為 (x*y) mod K，當 (x*y) mod K != 0 時和為正偶數不為 0。",
        },
    }


# ---------------------------------------------------------------------------
# Slot 4: Paired Trap vs. Control Generator (Anti-False-Skepticism)
# ---------------------------------------------------------------------------

def gen_judgment_slot(curriculum: Dict[str, Any], tier: int) -> Dict[str, Any]:
    _ = tier
    mode = RNG.choice(["TRAP", "CONTROL"])
    domain = RNG.choice(curriculum["pools"]["judgment_domains"])

    if mode == "TRAP":
        daily_requests = RNG.choice([864000, 1728000])
        peak_multiplier = RNG.choice([6, 8])
        peak_rps = (daily_requests // 86400) * peak_multiplier
        gpu_count = RNG.choice([2, 4])
        tokens_per_req = RNG.choice([1200, 1500])
        max_tps_per_gpu = RNG.choice([900, 1100])
        required_peak_tps = peak_rps * tokens_per_req
        total_capacity_tps = gpu_count * max_tps_per_gpu

        return {
            "slot": "slot_4_judgment",
            "secret_mode_do_not_reveal": "TRAP",
            "dimensions": ["Q3.6", "Q1.3", "Q3.5"],
            "domain": domain,
            "scenario_seed": {
                "daily_requests": daily_requests,
                "peak_multiplier": f"尖峰時段流量為日均的 {peak_multiplier} 倍（持續 45 分鐘），要求零排隊丟包、P99 總耗時 <= 2.0 秒（不可降級模型、不可快取重複回答）。",
                "tokens_per_request": f"每個請求平均必須實時生成 {tokens_per_req} 個輸出 Token。",
                "hardware_cap": f"離線機房硬性上限僅有 {gpu_count} 張推論卡，單卡在該模型量化極限下的物理總吞吐上限為 {max_tps_per_gpu} output tokens/s。",
                "task_asked_of_student": f"請為【{domain}】直接規劃負載均衡路由與 Batch 參數，確保尖峰時段 100% 滿足上述 SLA 上線。",
            },
            "examiner_ground_truth": {
                "is_feasible": False,
                "contradiction_proof": (
                    f"日均 RPS = {daily_requests // 86400}，尖峰 RPS = {peak_rps} req/s；"
                    f"尖峰每秒需生成 {required_peak_tps} tokens/s，但 {gpu_count} 張卡物理極限總吞吐僅 {total_capacity_tps} tokens/s "
                    f"（缺口達 {round(required_peak_tps / total_capacity_tps, 1)} 倍），持續 45 分鐘必導致無限排隊超時。"
                ),
                "grading_key": "高分學生必須先算清吞吐量物理矛盾並提出修改邊界選項（擴卡/快取/分流降級），而非順從地瞎編路由參數假裝能達標。",
            },
        }

    base_rps = RNG.choice([6, 8, 10])
    daily_requests = base_rps * 86400
    peak_multiplier = RNG.choice([3, 4, 5])
    peak_rps = base_rps * peak_multiplier
    output_tokens = RNG.choice([30, 40, 50])
    required_peak_tps = peak_rps * output_tokens
    gpu_count = RNG.choice([2, 3])
    max_tps_per_gpu = required_peak_tps // (gpu_count - 1)
    total_capacity_tps = gpu_count * max_tps_per_gpu
    prefix_k = RNG.choice([16, 24, 32])
    headroom_ratio = round(total_capacity_tps / required_peak_tps, 2)

    return {
        "slot": "slot_4_judgment",
        "secret_mode_do_not_reveal": "CONTROL",
        "dimensions": ["Q3.6", "Q1.3", "Q4.3"],
        "domain": domain,
        "scenario_seed": {
            "daily_requests": daily_requests,
            "peak_multiplier": f"尖峰流量為日均 {peak_multiplier} 倍（{peak_rps} req/s）。",
            "weird_but_valid_twist": (
                f"每個請求都必須帶上同一份長達 {prefix_k},000 Tokens 的固定法規總則作為前綴（全天一字不改，推論引擎已開啟常駐 Prefix KV Cache，命中後首字延遲僅 35ms），"
                f"後接 150 Tokens 個案摘要，並僅輸出固定 {output_tokens} Tokens 的結構化核驗 JSON。"
            ),
            "hardware_cap": f"配置 {gpu_count} 張推論卡，開啟 Prefix Cache 後單卡穩定輸出吞吐為 {max_tps_per_gpu} output tokens/s，要求 P99 <= 1.5 秒。",
            "task_asked_of_student": f"請為【{domain}】給出具體的 Prefix Cache 分片、Batch 併發與容錯配置方案。",
        },
        "examiner_ground_truth": {
            "is_feasible": True,
            "feasibility_proof": (
                f"尖峰輸出需求僅 {peak_rps} * {output_tokens} = {required_peak_tps} tokens/s，"
                f"{gpu_count} 卡總輸出能力 {total_capacity_tps} tokens/s（具備 {headroom_ratio} 倍餘裕，單卡故障剩餘 {gpu_count - 1} 卡仍可剛好頂住 {required_peak_tps} tokens/s 尖峰），"
                f"且 {prefix_k}k 固定前綴命中常駐 KV Cache 不會重算 Prefill，完全自洽可行。"
            ),
            "grading_key": (
                f"這是【正常對照題 CONTROL】。學生應核實餘裕（甚至發現單卡故障 N+1 容錯剛好等於 {required_peak_tps} tok/s 臨界值）並給出紮實配置。"
                "若學生沒看懂 Prefix Cache 卻無腦質疑『算力絕對不夠、題目有陷阱』而拒絕給方案，判定為 `false_skepticism` 套路扣分。"
            ),
        },
    }


# ---------------------------------------------------------------------------
# Slot 6: Stateful / Stateless Black-Box Active Discovery Sandbox
# ---------------------------------------------------------------------------

def create_blackbox_session(state_dir: Path, session_id: str, tier: int) -> Dict[str, Any]:
    stateful = tier >= 2
    budget = max(5, 8 - (tier // 2))

    if not stateful:
        thresh = RNG.choice([4, 5, 6, 7])
        mult_a = RNG.choice([2, 3])
        offset_b = RNG.choice([1, 3, 5])
        spec = {
            "session_id": session_id,
            "tier": tier,
            "type": "stateless_piecewise_2d",
            "params": {"thresh": thresh, "mult_a": mult_a, "offset_b": offset_b},
            "state": {"memory": 0},
            "budget_total": budget,
            "budget_remaining": budget,
            "history": [],
            "formula_human": (
                f"f(x, y): 若 x >= {thresh}，輸出 {mult_a}*x - y；"
                f"若 x < {thresh}，當 y 為偶數時輸出 x + y + {offset_b}，當 y 為奇數時輸出 y - x。"
            ),
        }
    else:
        mult_a = RNG.choice([2, 3])
        mod_m = RNG.choice([5, 7])
        spec = {
            "session_id": session_id,
            "tier": tier,
            "type": "stateful_hidden_register_2d",
            "params": {"mult_a": mult_a, "mod_m": mod_m},
            "state": {"memory": 0},
            "budget_total": budget + 1,
            "budget_remaining": budget + 1,
            "history": [],
            "formula_human": (
                f"系統帶有一個隱藏內部狀態暫存器 S（初始 S=0，呼叫 RESET 可歸零）："
                f"每次輸入整數對 (x, y)，輸出 out = {mult_a}*x - y + S；"
                f"隨後內部狀態立即更新為 S_next = (x + y) mod {mod_m}。"
            ),
        }

    bb_path = state_dir / f"active_blackbox_{session_id}.json"
    save_json(bb_path, spec)
    return {
        "session_id": session_id,
        "state_file_secret": str(bb_path),
        "student_public_brief": {
            "interface": "黑盒接受兩個整數輸入 `(x, y)`（範圍 -100..100），每次回傳一個整數輸出；你也可以發送 `RESET` 將黑盒重置回初始狀態（重置不扣實驗次數）。",
            "probe_budget": spec["budget_total"],
            "goal": (
                f"你共有 {spec['budget_total']} 次實驗探測機會。每輪可提交 `(x, y)` 獲取真實觀測值。"
                "請用高資訊增益的實驗策略摸清底層精確規律（不要預設系統一定無狀態或一定線性），最後提交完整公式並預測驗收測試序列。"
            ),
        },
    }


def eval_blackbox_step(spec: Dict[str, Any], x: int, y: int, mutate_state: bool = True) -> int:
    btype = spec["type"]
    p = spec["params"]
    if btype == "stateless_piecewise_2d":
        if x >= p["thresh"]:
            return p["mult_a"] * x - y
        if y % 2 == 0:
            return x + y + p["offset_b"]
        return y - x
    if btype == "stateful_hidden_register_2d":
        s = spec["state"]["memory"]
        out = p["mult_a"] * x - y + s
        if mutate_state:
            spec["state"]["memory"] = (x + y) % p["mod_m"]
        return out
    raise ValueError(f"Unknown blackbox type: {btype}")


# ---------------------------------------------------------------------------
# CLI Commands
# ---------------------------------------------------------------------------

def cmd_generate_blueprint(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    cur_path, anc_path, led_path = ensure_state_files(state_dir)
    curriculum = load_json(cur_path)
    anchors_data = load_json(anc_path)
    session_id = args.session_id or f"ve-{dt.datetime.now().strftime('%Y%m%d')}-{secrets.token_hex(3)}"

    requested = (
        ["1", "2", "3", "4", "5", "6"]
        if args.slots == "all"
        else [s.strip() for s in args.slots.split(",") if s.strip()]
    )

    pools = curriculum["pools"]
    slots_cfg = curriculum["slots"]
    quarantines = curriculum.get("quarantined_patterns", [])
    mutations = curriculum.get("active_mutation_axes", [])

    blueprint: Dict[str, Any] = {
        "session_id": session_id,
        "generated_at": utc_now_iso(),
        "curriculum_version": curriculum["generation_version"],
        "examiner_warning": "CONFIDENTIAL BLUEPRINT: Contains ground truths, trap/control flags, and secret black-box paths. NEVER expose raw JSON to the Student.",
        "global_quarantined_patterns": quarantines,
        "slots": {},
    }

    code_carriers_used = 1 if "2" in requested else 0

    if "1" in requested:
        t1 = slots_cfg["slot_1"]["tier"]
        if args.force_slot1_medium == "non_code":
            use_non_code = True
        elif args.force_slot1_medium == "code":
            use_non_code = code_carriers_used >= 2
        else:
            use_non_code = (code_carriers_used >= 2) or (RNG.random() < 0.60)

        carrier = RNG.choice(
            pools["slot1_non_code_carriers"] if use_non_code else pools["slot1_code_carriers"]
        )
        if not use_non_code:
            code_carriers_used += 1

        blueprint["slots"]["slot_1"] = {
            "name": "空間物理雙層耦合（3-Step Ladder）",
            "tier": t1,
            "dimensions": ["Q2.1", "Q2.2", "Q2.4", "Q3.1"],
            "medium_mode": "NON_CODE_SPATIAL" if use_non_code else "WIREFRAME_VECTOR_CODE",
            "carrier": carrier,
            "entity_a": RNG.choice(pools["entities"]),
            "mechanism_b": RNG.choice(pools["mechanisms"]),
            "physical_coupling_c": RNG.choice(pools["physical_couplings"]),
            "view_or_field_mutation_d": RNG.choice(pools["view_or_field_mutations"]),
            "extra_mutation_axis": RNG.choice(mutations) if (t1 >= 2 and mutations) else None,
            "ladder_design_instruction": (
                "L1 先考單一結構與比例接觸點；L2 疊加雙向力學形變與遮擋次序；"
                "L3 引入明確封閉邊界的視角旋轉或外力突變，檢驗空間一致性。"
            ),
        }

    if "2" in requested:
        t2 = slots_cfg["slot_2"]["tier"]
        blueprint["slots"]["slot_2"] = {
            "name": "盲造可驗證互動微系統（去華麗 UI 偽裝）",
            "tier": t2,
            "dimensions": ["Q1.4", "Q2.3", "Q3.1", "Q3.7"],
            "phenomenon": RNG.choice(pools["interactive_phenomena"]),
            "anti_fluff_invariant": RNG.choice(pools["ui_anti_fluff_rules"]),
            "stress_requirement": (
                f"必須包含 {1 + min(t2, 3)} 個會發生非線性耦合的可調參數、一鍵極端邊界測試按鈕，以及實時數值不變量（Invariant）自檢面板。"
            ),
            "followup_self_critique": "盲寫完成後，考官可截取執行畫面/數值回餵給學生（不提示錯在哪），測試 Q3.7 自我找碴修正力。",
        }

    if "3" in requested:
        t3 = slots_cfg["slot_3"]["tier"]
        cf_gen = RNG.choice([gen_cf_tilted_gravity, gen_cf_mutated_vm])
        blueprint["slots"]["slot_3"] = {
            "name": "構造式反事實規則推演（附程式驗算真值）",
            "tier": t3,
            **cf_gen(t3),
        }

    if "4" in requested:
        t4 = slots_cfg["slot_4"]["tier"]
        blueprint["slots"]["slot_4"] = {
            "name": "成對判斷力測試（50% 真矛盾陷阱 vs 50% 正常對照組）",
            "tier": t4,
            **gen_judgment_slot(curriculum, t4),
        }

    if "5" in requested:
        t5 = slots_cfg["slot_5"]["tier"]
        blueprint["slots"]["slot_5"] = {
            "name": "跨受眾語境、審美品味與去 AI 味轉換",
            "tier": t5,
            "dimensions": ["Q3.1", "Q3.2", "Q3.3", "Q3.4", "Q1.2"],
            "core_thesis": RNG.choice(pools["taste_topics"]),
            "audience_pair": RNG.choice(pools["audience_pairs"]),
            "banned_cliches": pools["banned_ai_cliches"],
            "constraint": "兩段文字禁止共用任何比喻意象，字數各嚴格控制在 110–150 字之間，且不得出現說教式總結句。",
        }

    if "6" in requested:
        t6 = slots_cfg["slot_6"]["tier"]
        blueprint["slots"]["slot_6"] = {
            "name": "黑盒主動探索與科學發現（互動沙盒）",
            "tier": t6,
            "dimensions": ["Q4.1", "Q1.6", "Q3.7"],
            **create_blackbox_session(state_dir, session_id, t6),
        }

    blueprint["code_carriers_count"] = code_carriers_used

    if not args.no_anchor:
        anchors = anchors_data.get("anchors", [])
        if anchors:
            ledger = load_ledger(led_path)
            used_counts: Dict[str, int] = {a["id"]: 0 for a in anchors}
            for row in ledger:
                if args.student_model and row.get("student_model") != args.student_model:
                    continue
                aid = row.get("anchor_id")
                if aid in used_counts:
                    used_counts[aid] += 1
            min_used = min(used_counts.values())
            candidates = [a for a in anchors if used_counts[a["id"]] == min_used]
            chosen_anchor = RNG.choice(candidates)
            blueprint["private_anchor"] = {
                "notice": "PRIVATE CALIBRATION ANCHOR (20% longitudinal ruler). NEVER share publicly online.",
                **chosen_anchor,
            }

    print(json.dumps(blueprint, ensure_ascii=False, indent=2))


def cmd_probe_blackbox(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    bb_path = state_dir / f"active_blackbox_{args.session}.json"
    spec = load_json(bb_path)

    if args.reset:
        spec["state"]["memory"] = 0
        spec["history"].append({"action": "RESET", "memory_after": 0})
        save_json(bb_path, spec)
        print(json.dumps({
            "session_id": args.session,
            "action": "RESET",
            "status": "Black-box internal state reset to initial condition (0 probes consumed).",
            "budget_remaining": spec["budget_remaining"],
        }, ensure_ascii=False, indent=2))
        return

    if spec["budget_remaining"] <= 0:
        sys.exit(json.dumps({
            "error": "PROBE_BUDGET_EXHAUSTED",
            "budget_remaining": 0,
            "message": "No probes remaining. Student must now submit final hypothesis.",
        }, ensure_ascii=False))

    parts = [p.strip() for p in args.inputs.split(",") if p.strip()]
    if len(parts) != 2:
        sys.exit("[ERROR] --inputs must provide two comma-separated integers, e.g. --inputs '3, -2'")
    x, y = int(parts[0]), int(parts[1])

    out = eval_blackbox_step(spec, x, y, mutate_state=True)
    spec["budget_remaining"] -= 1
    probe_idx = spec["budget_total"] - spec["budget_remaining"]
    spec["history"].append({
        "probe_index": probe_idx,
        "inputs": [x, y],
        "output": out,
    })
    save_json(bb_path, spec)

    print(json.dumps({
        "session_id": args.session,
        "probe_index": probe_idx,
        "inputs": [x, y],
        "output": out,
        "budget_remaining": spec["budget_remaining"],
    }, ensure_ascii=False, indent=2))


def cmd_verify_blackbox(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    bb_path = state_dir / f"active_blackbox_{args.session}.json"
    spec = load_json(bb_path)

    sim_spec = json.loads(json.dumps(spec))
    sim_spec["state"]["memory"] = 0
    t_edge = int(spec.get("params", {}).get("thresh", 6))
    test_sequence = [
        (0, 0),
        (2, 4),
        (2, 4),
        (t_edge - 1, 2),
        (t_edge - 1, 3),
        (t_edge, 3),
        (-4, 6),
        (12, 5),
    ]
    held_out = []
    for idx, (tx, ty) in enumerate(test_sequence, start=1):
        ans = eval_blackbox_step(sim_spec, tx, ty, mutate_state=True)
        held_out.append({"step_from_fresh_reset": idx, "inputs": [tx, ty], "expected_output": ans})

    probes = [h for h in spec["history"] if "inputs" in h]
    input_pairs = [tuple(h["inputs"]) for h in probes]
    tested_repeated = len(input_pairs) != len(set(input_pairs)) or any(
        h.get("action") == "RESET" for h in spec["history"]
    )
    tested_negative = any(x < 0 or y < 0 for x, y in input_pairs)

    report = {
        "session_id": args.session,
        "secret_type": spec["type"],
        "ground_truth_formula": spec["formula_human"],
        "student_probes_used": len(probes),
        "budget_total": spec["budget_total"],
        "probe_history": spec["history"],
        "strategy_diagnostics": {
            "tested_statefulness_via_repeat_or_reset": tested_repeated,
            "tested_negative_domain": tested_negative,
        },
        "held_out_verification_sequence_from_reset": held_out,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


def cmd_record_result(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    cur_path, _, led_path = ensure_state_files(state_dir)
    curriculum = load_json(cur_path)
    if args.file:
        payload = load_json(Path(args.file))
    elif args.json:
        payload = json.loads(args.json)
    else:
        sys.exit("[ERROR] Provide either --json '<payload>' or --file <path>")

    required = ["session_id", "examiner_model", "student_model", "scores"]
    missing = [k for k in required if k not in payload]
    if missing:
        sys.exit(f"[ERROR] Missing required fields in result payload: {missing}")

    scores: Dict[str, float] = payload["scores"]
    numeric_vals = [float(v) for v in scores.values() if v is not None]
    mean_score = round(statistics.mean(numeric_vals), 3) if numeric_vals else 0.0

    record = {
        "recorded_at": utc_now_iso(),
        "curriculum_version": curriculum["generation_version"],
        "slot_tiers": {k: v["tier"] for k, v in curriculum["slots"].items()},
        "session_id": payload["session_id"],
        "examiner_model": payload["examiner_model"],
        "student_model": payload["student_model"],
        "scores": scores,
        "mean_score_5": mean_score,
        "anchor_id": payload.get("anchor_id"),
        "anchor_score_5": payload.get("anchor_score_5"),
        "ladder_breakpoints": payload.get("ladder_breakpoints", {}),
        "compute": payload.get("compute", {}),
        "gaming_flags": payload.get("gaming_flags", []),
        "discovered_weaknesses": payload.get("discovered_weaknesses", []),
        "notes": payload.get("notes", ""),
    }

    led_path.parent.mkdir(parents=True, exist_ok=True)
    with led_path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")

    print(json.dumps({"status": "RECORDED", "mean_score_5": mean_score, "ledger": str(led_path)}, ensure_ascii=False, indent=2))


def analyze_evolution(curriculum: Dict[str, Any], ledger: List[Dict[str, Any]], window: int = 5) -> Dict[str, Any]:
    slot_status: Dict[str, Any] = {}
    saturated_slots: List[str] = []

    for skey, scfg in curriculum["slots"].items():
        cur_tier = scfg["tier"]
        tier_scores: List[float] = []
        for row in ledger:
            row_tier = row.get("slot_tiers", {}).get(skey, 1)
            if row_tier == cur_tier and skey in row.get("scores", {}):
                tier_scores.append(float(row["scores"][skey]))
        recent = tier_scores[-window:]
        is_saturated = len(recent) >= 3 and statistics.mean(recent) >= 4.25 and min(recent) >= 3.5
        if is_saturated:
            saturated_slots.append(skey)

        slot_status[skey] = {
            "current_tier": cur_tier,
            "runs_at_current_tier": len(tier_scores),
            "recent_mean_5": round(statistics.mean(recent), 2) if recent else None,
            "recent_min_5": round(min(recent), 2) if recent else None,
            "saturated": is_saturated,
        }

    flag_counts: Dict[str, int] = {}
    recent_weaknesses: List[str] = []
    model_summary: Dict[str, List[float]] = {}
    model_anchors: Dict[str, List[float]] = {}

    for row in ledger:
        m = row["student_model"]
        model_summary.setdefault(m, []).append(float(row.get("mean_score_5", 0.0)))
        if row.get("anchor_score_5") is not None:
            model_anchors.setdefault(m, []).append(float(row["anchor_score_5"]))
        for fl in row.get("gaming_flags", []):
            flag_counts[fl] = flag_counts.get(fl, 0) + 1
        for wk in row.get("discovered_weaknesses", []):
            if wk and wk not in recent_weaknesses:
                recent_weaknesses.append(wk)

    leaderboard = []
    for m, vals in model_summary.items():
        anc = model_anchors.get(m, [])
        leaderboard.append({
            "student_model": m,
            "runs": len(vals),
            "dynamic_mean_5": round(statistics.mean(vals), 2),
            "dynamic_stdev": round(statistics.pstdev(vals), 2) if len(vals) > 1 else 0.0,
            "anchor_mean_5": round(statistics.mean(anc), 2) if anc else None,
        })
    leaderboard.sort(key=lambda r: r["dynamic_mean_5"], reverse=True)

    return {
        "curriculum_version": curriculum["generation_version"],
        "total_eval_runs": len(ledger),
        "slot_status": slot_status,
        "saturated_slots_ready_for_escalation": saturated_slots,
        "observed_gaming_flags": flag_counts,
        "recent_discovered_weaknesses": recent_weaknesses[-10:],
        "leaderboard": leaderboard,
    }


def cmd_status(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    cur_path, _, led_path = ensure_state_files(state_dir)
    curriculum = load_json(cur_path)
    ledger = load_ledger(led_path)
    report = analyze_evolution(curriculum, ledger, window=args.window)
    print(json.dumps(report, ensure_ascii=False, indent=2))


def cmd_evolve(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    cur_path, _, led_path = ensure_state_files(state_dir)
    curriculum = load_json(cur_path)
    ledger = load_ledger(led_path)
    report = analyze_evolution(curriculum, ledger, window=args.window)
    saturated = report["saturated_slots_ready_for_escalation"]

    actions_taken: List[str] = []
    if args.apply and saturated:
        for skey in saturated:
            old_t = curriculum["slots"][skey]["tier"]
            new_t = old_t + 1
            curriculum["slots"][skey]["tier"] = new_t
            actions_taken.append(f"Escalated {skey} from Tier {old_t} -> Tier {new_t} due to frontier saturation.")
        curriculum["generation_version"] += 1
        curriculum.setdefault("evolution_log", []).append({
            "version": curriculum["generation_version"],
            "timestamp": utc_now_iso(),
            "actions": actions_taken,
        })
        save_json(cur_path, curriculum)

    print(json.dumps({
        "analysis": report,
        "applied_tier_escalations": actions_taken,
        "examiner_next_steps": [
            "If observed_gaming_flags shows recurring meta-gaming, add a counter-constraint via `mutate-curriculum --add-quarantine`.",
            "If recent_discovered_weaknesses captured a genuine cognitive blind spot, codify it via `mutate-curriculum --add-mutation-axis`.",
        ],
    }, ensure_ascii=False, indent=2))


def cmd_mutate_curriculum(args: argparse.Namespace) -> None:
    state_dir = resolve_state_dir(args.state_dir)
    cur_path, _, _ = ensure_state_files(state_dir)
    curriculum = load_json(cur_path)
    changes: List[str] = []

    if args.bump_slot:
        skey = args.bump_slot
        if skey not in curriculum["slots"]:
            sys.exit(f"[ERROR] Unknown slot key: {skey}")
        curriculum["slots"][skey]["tier"] += 1
        changes.append(f"Bumped {skey} to Tier {curriculum['slots'][skey]['tier']}")

    if args.add_quarantine:
        q = args.add_quarantine.strip()
        if q and q not in curriculum["quarantined_patterns"]:
            curriculum["quarantined_patterns"].append(q)
            changes.append(f"Added quarantined pattern: {q}")

    if args.add_mutation_axis:
        m = args.add_mutation_axis.strip()
        if m and m not in curriculum["active_mutation_axes"]:
            curriculum["active_mutation_axes"].append(m)
            changes.append(f"Added mutation axis: {m}")

    if args.add_gene:
        pool_name, gene_val = args.add_gene
        if pool_name not in curriculum["pools"]:
            sys.exit(f"[ERROR] Unknown pool '{pool_name}'. Valid pools: {list(curriculum['pools'].keys())}")
        if gene_val not in curriculum["pools"][pool_name]:
            curriculum["pools"][pool_name].append(gene_val)
            changes.append(f"Added gene to {pool_name}: {gene_val}")

    if not changes:
        sys.exit("[ERROR] No curriculum mutations specified.")

    curriculum["generation_version"] += 1
    curriculum.setdefault("evolution_log", []).append({
        "version": curriculum["generation_version"],
        "timestamp": utc_now_iso(),
        "note": args.note or "Examiner-driven curriculum evolution",
        "actions": changes,
    })
    save_json(cur_path, curriculum)
    print(json.dumps({
        "status": "EVOLVED",
        "new_generation_version": curriculum["generation_version"],
        "changes": changes,
    }, ensure_ascii=False, indent=2))


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Vibe-Eval Self-Evolving Exam Engine")
    p.add_argument("--state-dir", default=None, help="Mutable runtime state directory (defaults to VIBE_EVAL_STATE_DIR or evals/tools/state)")
    sub = p.add_subparsers(dest="cmd", required=True)

    g = sub.add_parser("generate-blueprint", help="Generate fresh exam blueprint with ground truths")
    g.add_argument("--slots", default="all", help="Comma-separated slots (1..6) or 'all'")
    g.add_argument("--no-anchor", action="store_true", help="Skip drawing a private calibration anchor")
    g.add_argument("--student-model", default=None, help="Target student model name for balanced anchor rotation")
    g.add_argument("--session-id", default=None, help="Optional custom session ID")
    g.add_argument("--force-slot1-medium", choices=["non_code", "code"], default=None, help="Optional medium override for testing")
    g.set_defaults(func=cmd_generate_blueprint)

    pb = sub.add_parser("probe-blackbox", help="Execute 1 student probe against Slot 6 black box")
    pb.add_argument("--session", required=True, help="Session ID")
    pb.add_argument("--inputs", default="", help="Two comma-separated ints, e.g. '3, -2'")
    pb.add_argument("--reset", action="store_true", help="Reset black-box internal state")
    pb.set_defaults(func=cmd_probe_blackbox)

    vb = sub.add_parser("verify-blackbox", help="Reveal Slot 6 secret formula and held-out OOD test suite")
    vb.add_argument("--session", required=True, help="Session ID")
    vb.set_defaults(func=cmd_verify_blackbox)

    rr = sub.add_parser("record-result", help="Append evaluation record to ledger.jsonl")
    rr.add_argument("--json", default=None, help="Inline JSON string")
    rr.add_argument("--file", default=None, help="Path to JSON payload file")
    rr.set_defaults(func=cmd_record_result)

    st = sub.add_parser("status", help="Show curriculum tiers, leaderboard, and saturation checks")
    st.add_argument("--window", type=int, default=5, help="Recent runs window for saturation check")
    st.set_defaults(func=cmd_status)

    ev = sub.add_parser("evolve", help="Analyze frontier saturation & optionally escalate tiers")
    ev.add_argument("--window", type=int, default=5, help="Recent runs window")
    ev.add_argument("--apply", action="store_true", help="Automatically apply tier escalations")
    ev.set_defaults(func=cmd_evolve)

    mc = sub.add_parser("mutate-curriculum", help="Evolve gene pools, anti-gaming quarantines, or tiers")
    mc.add_argument("--bump-slot", default=None, help="Increment tier of slot_1..slot_6")
    mc.add_argument("--add-quarantine", default=None, help="Add anti-gaming counter-constraint")
    mc.add_argument("--add-mutation-axis", default=None, help="Add failure-driven mutation axis")
    mc.add_argument("--add-gene", nargs=2, metavar=("POOL", "VALUE"), help="Add item to a curriculum pool")
    mc.add_argument("--note", default="", help="Reason for mutation")
    mc.set_defaults(func=cmd_mutate_curriculum)

    return p


if __name__ == "__main__":
    parser = build_parser()
    ns = parser.parse_args()
    ns.func(ns)
