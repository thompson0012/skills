# Skills

個人 Agent Skill 倉庫。每個目錄都是**完全獨立、無跨 skill 依賴、純文字無 Shell（Shell-Free）**的原子能力模組，可單獨複製到任何執行環境（網頁對話、API System Prompt、IDE Agent）直接運作。

## 核心設計原則（TASA：Timeless Atomic Skill Architecture）

設計目標：**模型越強，Skill 越有價值，且不需要為了模型升級反覆改寫本體。**

Skill 內文只保留「超級智慧光靠推論也推導不出來」的四個原子原語（**The ASI Test**），剝離會隨模型進化腐爛的步驟拐杖與帶日期模型雜訊：

1. **Boundary（意圖邊界）**：只用意圖與交付物界定觸發與排除條件，不硬編碼其他 skill 名稱。
2. **Ontology（概念透鏡）**：精簡且無歧義的領域分類詞彙（如 `SPEC / COMP / DEBT`、`Covered / Demonstrated`、`confirmed / inferred / ambiguous / occluded`）。
3. **Invariants（憲法與認識論底線）**：擁有者權威、資料 ≠ 指令、覆蓋 ≠ 學會、像素 ≠ 授權、未實測不得宣稱增益。
4. **Failure Exits（誠實退路）**：缺資料、規則衝突、不可驗證或無工具／無連網時的唯一合法出口。

**雙世界隔離**：
- **世界 A — Skill 本體（`<skill>/SKILL.md` + `references/`）**：100% 純文字、100% Shell-Free、零跨 skill 依賴。
- **世界 B — 評測架（`harness/` + `<skill>/evals/`）**：開發期與模型升級專用的驗證器、對照消融 runner、API adapter 與確定性評分腳本。Skill 本體不依賴也不引用評測架。

## 內容

| 路徑 | 說明 | 執行環境需求 |
|---|---|---|
| [adversarial-verifier/](adversarial-verifier/) | 跨領域元驗證與對抗證偽框架：以四大領域無關失靈原型（邊界坍塌 / 跨規則激勵反噬 / 狀態時序漂移 / 信任邊界穿透）× 動態領域透鏡投影 × 四級證偽強度 × 反完美實質門檻，在軟體、合約、商業、科研與營運場景中構造最小失敗反例。 | 純文字無 Shell（可選隔離驗證環境） |
| [deep-image-inspection/](deep-image-inspection/) | 三層視覺真實堆疊（像素訊號 / 語義結構 / 外部權威）× 端到端視覺審計生命週期與四級確定性契約；像素不等於授權，無像素工具時誠實縮窄宣稱範圍。 | 純文字無 Shell（可配合任何環境原生視覺能力） |
| [design-architect/](design-architect/) | 跨領域第一性原理設計與架構合成框架：以 2×2 情境校準矩陣（含 Containment-First Probe）× 四層步速設計堆疊（問題與實證 / 最小正交本體 / 合法強制層與可替換綁定 / 現實演化界面）× 奧卡姆壓縮（Dissolve Over Patch）× 效用防禦對稱性，在跨入單向門前輸出可獨立證偽的設計契約。 | 純文字無 Shell |
| [knowledge-navigator/](knowledge-navigator/) | AI 時代三軸精通座標（50%–500% 教學高度 × 四態實證 × 場內模擬／真實場域橋接）× 人類核心內化／JIT 卸載分流（含閉卷與即時反射例外）× 1x 工作流 Delta 加速協議（錯誤疫苗、單幀旋鈕、寄生影子差分、反 AI 腦萎縮檢核），支援高階紅隊／前沿拷問、可攜式學習記錄與按需點亮知識圖。 | 純文字無 Shell |
| [pipeline-architect/](pipeline-architect/) | 以「三軸瓶頸拆解（確定性控制 / 低成本代理試錯 / 最終保真）× 中間表徵（Bridge Artifact）× 雙軌提案」設計跨工具多階段突破性工作流，先鎖定結構並便宜驗證閘門再投入高保真成本。 | 純文字無 Shell（連網為可選） |
| [plain-explainer/](plain-explainer/) | 五大承重穿透維度（一句話穿透核心 / 不可消除代價 / 因果行動者 / 錯誤雙胞胎 / 有效與殘缺資訊邊界）× 分形時間頻寬校準（10 秒 / 60 秒 / 3 分鐘）× 直擊優先於硬套類比 × 殘缺資訊定框說透法，在有限時間與資訊下不失真地簡單直接說透複雜概念與文件。 | 純文字無 Shell |
| [prompt-auditor/](prompt-auditor/) | 逐條審計既有 Prompt、System Prompt、Skill 與人機 SOP；結合「歷史來源 vs. 現況需求」、四層執行堆疊遷移與五階段審計生命週期，保護 `SPEC` 並以證據決定保留、遷移、修復或退役。 | 純文字無 Shell（連網為可選） |
| [prompt-translator/](prompt-translator/) | 以「四層執行堆疊 × 領域詞彙升維 × 五階段端到端生命週期」框架，將模糊需求編譯為高解析度、極簡且可隨模型升級自動受益的 Prompt、System Prompt、Agent 規範與 Sub-agent 委派簡報，分離 `SPEC / DEFAULT / COMP` 並依風險分級配置控制邊界。 | 純文字無 Shell（連網為可選） |
| [skill-architect/](skill-architect/) | 以雙重擴展軸（減法步速分層 × 高維度座標系）與端到端 Skill 生命週期設計、重構與評估獨立無 Shell 的 Agent Skill（L1/L2/L3、開放格式綁定、含 `guards`/`retire_when` 的 provenance 與升級消融解讀）。 | 純文字無 Shell |
| [taste-calibrator/](taste-calibrator/) | 跨任務人類偏好對齊與後強化學習（Post-RL）校準工程框架（涵蓋寫程式、維運、研究、規劃、溝通、寫作與設計）：正交分離「擁有者偏好座標向量（`SPEC` 含自主度／風險／詳略／坦率反駁／美學與張力反邊界）／共享領域底線（`DEFAULT`，含內容反 Slop 投影）／模型與執行期癖好補丁（`COMP` 涵蓋行為與表面癖好）」，結合自然行為訊號分類（`unobserved_exit = unknown`）、低摩擦單軸探測、跨領域升級（≥3 域）、Holdout 防漫畫化與「對齊 ≠ 討好」底線。 | 純文字無 Shell（可選對接持久偏好記憶） |
| [vibe-eval/](vibe-eval/) | 考官—學生自進化真智能評測框架（Vibe Check 2.0）：橫跨四大象限 23 維能力圖譜，強制考官／學生資訊防火牆、非對稱「先構造真值後出題」（破除考官天花板與美學光環偏見）、載體解耦（≤2 程式碼槽位）、L1→L2→L3 階梯斷點歸因、50/50 成對陷阱與正常對照題（防假懷疑套路）、帶隱藏狀態的黑盒主動科學探索、80/20 動態新題與私密縱向錨點雙軌制，以及飽和自動升階與元套路隔離自進化閉環。 | 純文字無 Shell（可選搭配 `vibe-eval/evals/tools/exam_engine.py`） |
| [workflow-orchestrator/](workflow-orchestrator/) | 跨 Agent 動態多技能工作流編排框架（2B 控制反轉）：依任務難度、不確定性視界與算力分層動態編譯粗粒度依賴圖（單寫者串並行、Lock-vs-Free 橋接產物、廉價探針優先），分離 `execution / standing / commit` 正交狀態軸、支援乾淨上下文編譯、有界修訂迴圈、雜湊鎖定單調預算重規劃與誠實能力分級降級；可選搭配外部確定性狀態機微核心與背景執行器。 | 純文字無 Shell（可選搭配 `harness/orchestrator/`） |

## 倉庫拓樸

```text
skills/
├── <skill-name>/              # 世界 A：可單獨複製部署的原子 Skill
│   ├── SKILL.md               # L1 frontmatter + L2 契約、透鏡與退路（Shell-Free）
│   ├── references/            # L3 按需載入的規格與模板（Shell-Free）
│   └── evals/                 # 該 Skill 的評測資料（僅供世界 B 使用）
│       ├── trigger-evals.json
│       ├── task-evals.json
│       ├── provenance.json    # 每個 `## ` 段落的單一分類：SPEC / DEFAULT / COMP
│       ├── checks/            # （可選）評測期確定性格式檢查腳本
│       ├── tools/             # （可選）評測期基準驗證工具
│       └── runs/              # harness/run_evals.py 產生的執行記錄
├── harness/                   # 世界 B：開發期結構檢查、模型評測與可選編排微核心
│   ├── validate_skill.py      # 結構與契約檢查（支援 Agent Skills 開放標準欄位）
│   ├── run_evals.py           # none / full / minus:<section> 對照評測 runner（支援 --ablation-scope guarded）
│   ├── adapters/
│   │   └── openai_chat.py     # OpenAI 相容 API 單輪 adapter
│   └── orchestrator/          # 2B 控制反轉零依賴 TypeScript 狀態機微核心與背景執行器（sm.ts + runner.ts + 測試，Node 22.6+/26+）
├── standards/                 # 多個 Skill 共用的標準正本（各 Skill 逐字內嵌，由測試比對防漂移）
│   ├── lifecycle-states.md    # 規則退役四態標準正本
│   └── risk-tiers.md          # Light / Standard / Full 風險分級標準正本
└── tests/                     # 確定性回歸測試（含獨立性、無 Shell 與內嵌標準一致性檢查）
```

- **SPEC**：擁有者授權的契約、權威或認識論底線。只有擁有者能改；評測結果只能作為修改請求依據。
- **DEFAULT**：工作預設與輸出啟發。由跨模型消融結果決定去留。
- **COMP**：針對特定已命名模型的補丁（必須寫明 `tuned_on_model`）。來源不明歸 `DEFAULT`。

完整評測與壓縮規格見 [eval-and-compression.md](skill-architect/references/eval-and-compression.md)，格式與 schema 綁定見 [binding.md](skill-architect/references/binding.md)，跨 Skill 共用標準正本見 [lifecycle-states.md](standards/lifecycle-states.md) 與 [risk-tiers.md](standards/risk-tiers.md)。

## 驗證（開發與評測期）

僅在開發、回歸測試與模型升級評測時需要 Python 3（影像素材工具另需 Pillow，已宣告 PEP 723 依賴）。

```sh
# 結構檢查（只代表檔案格式正確）
python3 -B harness/validate_skill.py <skill-dir> --tier standard

# 確定性回歸測試（包含獨立性與無 Shell 契約檢查）
python3 -B -m unittest discover -s tests -p "test_*.py"

# 2B TypeScript 狀態機微核心與背景執行器回歸測試（需 Node 22.6+/26+，零 npm 依賴）
node --test harness/orchestrator/sm.test.ts harness/orchestrator/runner.test.ts

# 影像素材的 PNG、SHA-256、manifest 與 eval binding
python3 -B deep-image-inspection/evals/generate_assets.py --check
```

## 行為評測與模型升級

`harness/run_evals.py` 對每個 task case 跑三組對照：不載入 skill（`none`）、完整 skill（`full`）、拿掉單一段落的 skill（`minus:<段落>`），並以 judge 依 `critical_assertions` / `critical_failures` 評分，同時測試 trigger 邊界。

```sh
# 先看計畫與呼叫次數，不會呼叫模型
python3 -B harness/run_evals.py prompt-auditor --dry-run

# 以 OpenAI 相容端點執行；金鑰只放環境變數
export EVAL_API_KEY=... EVAL_MODEL=<model-id>   # 可選 EVAL_BASE_URL
A="python3 harness/adapters/openai_chat.py"
python3 -B harness/run_evals.py prompt-auditor --adapter "$A" --judge "$A" --record-status
```

執行記錄寫在 `<skill>/evals/runs/`，包含：
- `skill_effect`：完整 skill 減去 `none` 的通過率差異。
- `section_contribution`：移除各 `## ` 段落後的差異與對應 provenance 分類。

換新模型時：
1. 用同一組 evals 重跑 `--variants none,full,sections`。
2. 沒有量測貢獻的 `DEFAULT` / `COMP` 段落進入標準生命週期（`unexecuted_candidate` → `inconclusive+next_probe` → `executed_retain_or_repair` / `approved_removal`）；`SPEC` 段落一律交由擁有者決定。
3. 每次只改一段並保留單點回滾；觀察到的退化加進 evals。
4. 若某題 `skill_effect` 縮小，代表新模型已追上；保留為回歸保護，並補寫更難的 `capability_delta_*` 案例。

## 目前狀態

所有 eval 檔目前皆為 `evaluation_status: unexecuted_draft`（尚未在本倉庫寫入模型執行記錄）。只有在 `evals/runs/` 存在對應記錄時，`--record-status` 才會更新為 `executed`；且 validator 永遠回報 `release_ready: null`，發佈與否由擁有者依執行記錄決定。
