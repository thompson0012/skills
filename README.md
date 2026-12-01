# Skills

個人 skill 與筆記的集中地。每個目錄一件事，不互相混合。

## 內容

| 路徑 | 類型 | 說明 |
|---|---|---|
| [deep-image-inspection/](deep-image-inspection/) | skill | 多模態圖像徹底檢查的原則式指南：密集 UI 截圖、圖表／儀表板、過小或失真的文字、表格、技術圖、多物件計數、視覺差異比對、遮蔽場景與高風險視覺核對。清楚、單一目標、低風險的視覺問題不升級為多輪流程。 |
| [knowledge-navigator/](knowledge-navigator/) | skill | 目標導向的學習指南：核心術語、系統定位、因果關係與常見坑。呈現格式與學習證據分離，區分 `Covered` 與學習者實際展現的 `Demonstrated`，不將教學覆蓋率冒充掌握度。 |
| [prompt-auditor/](prompt-auditor/) | skill | 審核既有 Prompt、Skill 或 SOP 的規則語義、契約保留與模型換代（`SPEC／COMP／STALE／DEBT／DUP／CONFLICT`）。未知來源的程序規則可經消融評估、狀態追蹤及單點回滾退役，而非永久保留或憑空刪除。 |
| [prompt-translator/](prompt-translator/) | skill | 從模糊或口語需求產出可直接使用的全新 Prompt、System Prompt、Agent 指令模板與 Sub-agent 委派簡報；以成果與權限合約為核心，並按環境採用變數槽、prefix caching 與風險閘門。 |
| [skill-architect/](skill-architect/) | skill | 設計、編譯、壓縮與評測 Agent Skills（`SKILL.md`、`references/`、`scripts/`、`evals/`）的 Meta-Skill：採漸進揭露、`SPEC` 優先、確定性腳本卸載與雙軸評測迭代，並區分結構有效性及行為驗證。 |

## 路由分工

每個任務只有一個 primary；需要時可諮詢另一方，不重複劫持：

- **prompt-translator**：沒有既有草稿，主交付物是新 Prompt、System Prompt 或委派簡報。
- **prompt-auditor**：既有 Prompt、SOP 或 SKILL 的規則級語義審計、契約保留與模型升級。
- **skill-architect**：整體 L1/L2/L3、trigger/eval/scripts 拓樸、跨 Skill 架構及對應評測設計。
- **混合需求**：按主交付物選 primary；「規則退役」通常歸 `prompt-auditor`，「目錄／路由／評測重建」通常歸 `skill-architect`。

## Skill 結構

```
<skill-name>/
├── SKILL.md              # 入口：frontmatter（name、description）+ 工作流程
├── references/           # 選配：需要時才讀的詳細資料，按需漸進載入
├── scripts/              # 選配：確定性驗證、解析或計算腳本
└── evals/                # 選配：回歸與雙軸測試集（evals.json 或 trigger-evals.json / task-evals.json）
```

目前 `deep-image-inspection`、`prompt-auditor`、`prompt-translator`、`skill-architect` 具備 `references/`；`scripts/` 目前僅 `skill-architect` 具備；五個 skill 均已具備統一格式的 `evals/trigger-evals.json` 與 `evals/task-evals.json`。

`SKILL.md` 的 `description` 決定何時觸發，所以要寫出使用者會講的話，而不是功能列表。細節放 `references/`，避免主檔膨脹。

## 慣例

- 一個目錄一個職責。有兩種不相容的輸入介面（例如「從需求產出」與「審核既有成品」）就分成兩個，不要用「模式」硬塞。
- 文件夾需要 3 處以上「這種情況除外」，表示抽屜錯了，應該拆。
- 低頻、一次性的事寫成可複製的短指令，不要固化成 skill。
- 筆記與 skill 分開放，不混。

## 驗證與發佈狀態

結構驗證使用 Python 標準庫；`python` 應指向可用的 Python 3 interpreter：

```sh
python -B skill-architect/scripts/validate_skill.py <skill-dir> --tier standard
```

Validator 的 `[STRUCTURE PASS]` 只表示 `structural_ok: true`。它**不**表示已取得 release readiness；沒有相應行為結果時，應保留 `release_ready: null`、`evaluation_status: unexecuted_draft` 或同等誠實狀態，不得只憑 frontmatter、行數或 eval 檔案存在宣稱品質提升。

Evals 的 `critical_assertions` 與 `critical_failures` 是可觀察的評分契約，不應只獎勵字詞或流程複述。行為評測須有完整 fixture，並在**同模型、同工具態**下比較 paired no-skill／skill-enabled，記錄成功、關鍵退化、幻覺、過度升級、token／延遲及不確定結果。規模按風險調整；少數案例不得包裝成普遍統計保證。

目前 eval JSON 中的 `evaluation_status: unexecuted_draft` 指**本倉庫未提供對應的可重現行為執行結果**，不是對任何外部測試歷史的否定。`deep-image-inspection` 的小型合成 PNG 素材只支持窄域回歸，也不能取代真實圖片評測。

確定性回歸測試：

```sh
python -B -m unittest discover -s tests -p "test_*.py"
```

影像素材的 PNG、SHA-256、manifest 與 eval binding 檢查（此工具額外需要 Pillow）：

```sh
python -B deep-image-inspection/evals/generate_assets.py --check
```

## 版控

```
git log --oneline
```

`.DS_Store` 已由 `.gitignore` 排除。
