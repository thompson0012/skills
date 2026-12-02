# Skills

個人 skill 與筆記的集中地。每個目錄一件事，不互相混合。

設計目標：模型升級時 skill 變得更有用，而不是更礙事。所以 skill 主要提供模型自己推不出來的東西：業務契約、環境事實、工具腳本與可執行的檢查。工作方法則每換一次模型就重新量測，保留仍有貢獻的部分。

## 內容

| 路徑 | 說明 | 腳本 |
|---|---|---|
| [deep-image-inspection/](deep-image-inspection/) | 密集截圖、圖表、表格、技術圖、小字或失真文字、計數、視覺比對與高風險視覺核對。像素不等於授權；不猜缺失的數字。 | `scripts/image_tools.py`：`info`、`crop`、`grid`、`diff` |
| [knowledge-navigator/](knowledge-navigator/) | 目標導向的學習引導。分開記錄 `Covered`（已教）與 `Demonstrated`（學習者已展現），可用學習記錄跨 session 延續。 | `scripts/check_overview.py`：檢查固定 50% 總覽格式 |
| [prompt-auditor/](prompt-auditor/) | 逐條審核既有 Prompt、Skill 或 SOP，並做模型升級。以信心等級（靜態訊號／廠商文件／實際消融）判斷規則是否仍需要。 | 使用 skill-architect 的 `run_evals.py` |
| [prompt-translator/](prompt-translator/) | 從模糊需求寫出新的 Prompt、System Prompt、Agent 指令與 Sub-agent 委派簡報。目標模型是合約輸入，執行時查該廠商的最新指南。 | — |
| [skill-architect/](skill-architect/) | 設計、重構與評測 Agent Skill：L1/L2/L3 分層、觸發描述、檔案拓樸，以及在每個新模型上量測 skill 的貢獻。 | `validate_skill.py`、`run_evals.py`、`adapters/openai_chat.py` |

## 路由分工

這是各 skill 之間分工的唯一正本；各 skill 的 description 只寫自己的轉介。每個任務只有一個 primary，需要時諮詢另一方：

| 主交付物 | Primary | 常見諮詢對象 |
|---|---|---|
| 新的 Prompt、System Prompt 或委派簡報（沒有既有草稿） | prompt-translator | — |
| 既有 Prompt、SOP 或 SKILL 的逐條語義審計、規則退役、模型升級 | prompt-auditor | skill-architect（需要重排檔案或評測時） |
| Skill 的分層、觸發、evals、scripts 拓樸，跨 skill 架構，或在新模型上重跑評測 | skill-architect | prompt-auditor（決定哪些段落可退役時） |
| 學習與概念理解 | knowledge-navigator | prompt-translator（要寫教學用 prompt 時） |
| 需要仔細檢查的圖片 | deep-image-inspection | — |

## Skill 結構

```
<skill-name>/
├── SKILL.md              # 入口：frontmatter（name、description）+ 契約與決策
├── references/           # 需要時才讀的細節
├── scripts/              # 確定性的驗證、解析或計算
└── evals/
    ├── trigger-evals.json
    ├── task-evals.json
    ├── provenance.json   # 每個 `## ` 段落的分類：SPEC / DEFAULT / COMP
    └── runs/             # run_evals.py 產生的執行記錄
```

- **SPEC**：擁有者授權的契約或安全規則。只有擁有者能改；評測結果只能當作修改請求的依據。
- **DEFAULT**：工作方法。由量測結果決定去留。
- **COMP**：針對某個已知模型的補丁，必須寫明模型。來源不明就歸 DEFAULT。

Evals 與 provenance 的完整格式見 [eval-and-compression.md](skill-architect/references/eval-and-compression.md)。

## 慣例

- 一個目錄一個職責。有兩種不相容的輸入介面（例如「從需求產出」與「審核既有成品」）就分成兩個，不要用「模式」硬塞。
- 一個資料夾需要 3 處以上「這種情況除外」，表示分類錯了，應該拆。
- 低頻、一次性的事寫成可複製的短指令，不要固化成 skill。
- 筆記與 skill 分開放，不混。
- 寫目標，不寫例外清單。評測的 `critical_failures` 留在 evals 裡當考題，不要改寫成 SKILL.md 裡的「不要……」。
- 每個段落只放一種分類（SPEC 或 DEFAULT），這樣才能一次拿掉一段來量測。

## 驗證

需要 Python 3；影像工具與素材檢查另需 Pillow。

```sh
# 結構檢查（只代表檔案格式正確）
python -B skill-architect/scripts/validate_skill.py <skill-dir> --tier standard

# 確定性回歸測試
python -B -m unittest discover -s tests -p "test_*.py"

# 影像素材的 PNG、SHA-256、manifest 與 eval binding
python -B deep-image-inspection/evals/generate_assets.py --check
```

## 行為評測與模型升級

`run_evals.py` 對每個 task case 跑三種版本：不載入 skill（`none`）、完整 skill（`full`）、拿掉某一段的 skill（`minus:<段落>`），再用 judge 依 `critical_assertions` / `critical_failures` 評分，並把 trigger case 放進所有 skill 的 description 中做路由。

```sh
# 先看計畫與呼叫次數，不會呼叫模型
python -B skill-architect/scripts/run_evals.py prompt-auditor --dry-run

# 以 OpenAI 相容端點執行；金鑰只放環境變數
export EVAL_API_KEY=... EVAL_MODEL=<model-id>   # 可選 EVAL_BASE_URL
A="python skill-architect/scripts/adapters/openai_chat.py"
python -B skill-architect/scripts/run_evals.py prompt-auditor --adapter "$A" --judge "$A" --record-status
```

Adapter 是任何從 stdin 讀一個 JSON 請求、輸出 `{"text": ...}` 的指令，協定見 [eval-and-compression.md](skill-architect/references/eval-and-compression.md)。內附的 adapter 是單輪呼叫，不提供工具；需要用工具（例如 `image_tools.py`）的 case，請改用能執行腳本的 agent CLI 當 adapter。

執行記錄寫在 `<skill>/evals/runs/`，裡面有：

- `skill_effect`：完整 skill 比沒有 skill 多通過幾題，也就是這個 skill 在該模型上的價值。
- `section_contribution`：拿掉每一段後的差異，附上該段的分類。

換新模型時：

1. 用同一組 evals 重跑 `--variants none,full,sections`。
2. 沒有量測貢獻的 DEFAULT 段落成為退役候選，依 prompt-auditor 的生命週期狀態處理；SPEC 段落交給擁有者決定。
3. 一次只改一段，保留單點回滾；觀察到的退化加進 evals。
4. 某題 `skill_effect` 變小，表示模型已經追上；保留該題當回歸測試，另寫更難的題目。

## 目前狀態

所有 eval 檔都是 `evaluation_status: unexecuted_draft`：本倉庫還沒有任何模型執行記錄。這不代表外部沒有測試過。只有在 `evals/runs/` 有對應記錄時，`--record-status` 才會改成 `executed`。即使如此，validator 仍回報 `release_ready: null`，是否可發佈由擁有者看執行記錄決定。少量案例的結果只是下一步的線索，不是統計保證；`deep-image-inspection` 的合成 PNG 也不能取代真實圖片評測。

## 版控

```
git log --oneline
```

`.DS_Store`、`__pycache__/`、`tests/.tmp-*/` 已由 `.gitignore` 排除。
