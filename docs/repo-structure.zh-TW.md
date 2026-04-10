# ChatLab Repo 結構說明

本文整理 `ChatLab` 原始碼倉庫的主要目錄與責任邊界，方便快速理解專案如何分層。內容以目前倉庫結構為準，屬於導覽文件，不追求逐檔列舉。

## Top-Level 結構

```text
ChatLab/
├── .github/                  # CI / Release workflow
├── build/                    # electron-builder 相關打包資源
├── docs/                     # 多語系文件與格式/API 說明
├── electron/                 # Electron main / preload 程式碼
├── packages/                 # 內部共用分析與圖表模組
├── skills/                   # 專案內部自動化技能與生成腳本
├── src/                      # Vue 3 renderer（UI 主體）
├── tests/                    # E2E / smoke tests
├── AGENTS.md                 # Agent 協作規範入口
├── README.md                 # 專案主說明
├── electron-builder.yml      # 桌面應用打包設定
├── electron.vite.config.ts   # Electron + Vite 建置入口
├── eslint.config.mjs         # Lint 設定
├── package.json              # 單一 package 的依賴與 scripts
├── tsconfig.json             # TypeScript 專案設定與 alias
├── tsconfig.node.json        # Node / Electron 端 TS 設定
└── tsconfig.web.json         # Renderer 端 TS 設定
```

## 主要分層

### `src/`

Renderer 層，負責桌面應用畫面與互動體驗，核心內容包含：

- `pages/`：頁面級視圖，例如首頁、私聊、群聊、設定頁。
- `components/`：可重用 UI 與分析元件，包含 AI Chat、圖表、聊天記錄、共用 UI。
- `stores/`：Pinia 狀態管理。
- `routes/`：前端路由入口。
- `composables/`：Vue Composition API 邏輯封裝。
- `i18n/`：前端多語系資源。
- `assets/`：樣式、圖片與使用者協議等靜態內容。

### `electron/`

Electron 相關程式碼，分成主進程與 preload 兩部分：

- `main/`：應用控制核心，負責視窗生命週期、IPC、資料庫、AI 能力、匯入流程與背景工作。
- `preload/`：對 renderer 暴露受控 API，隔離 UI 與主進程權限邊界。

`electron/main/` 底下又可再分成幾個重要區域：

- `ipc/`：分域 IPC handler。
- `database/`：本機資料庫 schema、migration 與資料存取輔助。
- `parser/`：聊天匯出格式解析與標準化。
- `worker/`：背景工作與查詢計算，避免阻塞 UI。
- `ai/`：LLM、Agent、Tool Calling、RAG 與摘要能力。
- `api/`：本機 API server 與路由。
- `i18n/`、`network/`、`nlp/`：國際化、網路與自然語言相關基礎能力。

### `packages/`

放置內部共用模組，目前偏重聊天分析圖表與統計視圖，例如：

- `chart-ranking`
- `chart-cluster`
- `chart-message`
- `chart-interaction`

這些模組透過路徑 alias 被主應用引用，屬於 repo 內部共享程式碼，而不是獨立發佈的 npm package。

### `docs/`

專案文件區，包含：

- 多語系 `README`
- API 說明
- ChatLab 格式規範
- 版本變更相關資料

如果需要補充架構、開發導覽或 repo 說明，這個目錄是最自然的放置位置。

### `tests/`

測試目前以 E2E / smoke test 為主，用於驗證應用是否能正常啟動與進行基本流程。

### `skills/`

專案維護與內容生成相關的自動化技能，例如 changelog 生成、同步與 assistant 設定生成。

## 關鍵入口檔

- `package.json`：定義開發、建置、型別檢查與測試命令。
- `electron.vite.config.ts`：主進程、preload、renderer 的建置配置。
- `electron/main/index.ts`：Electron 主進程入口。
- `electron/preload/index.ts`：preload API 入口。
- `src/main.ts`：前端應用入口。
- `src/App.vue`：UI 根元件。

## 架構對應關係

從執行職責來看，整個 repo 可以粗分為三層：

1. **Renderer Layer**：`src/`，負責畫面與互動。
2. **Control / Service Layer**：`electron/main/`，負責桌面應用控制、資料流、AI 與系統能力。
3. **Shared Analysis Layer**：`packages/`，提供可重用的分析與圖表模組。

這個分層讓 UI、桌面能力與分析邏輯能維持相對清楚的責任邊界。

## 開發時常看的區域

- 想改 UI 或互動流程：優先看 `src/pages/`、`src/components/`、`src/stores/`
- 想改匯入、資料處理或查詢：優先看 `electron/main/parser/`、`electron/main/worker/`、`electron/main/database/`
- 想改 AI / Agent 能力：優先看 `electron/main/ai/`
- 想改 preload 或 renderer 與主進程橋接：優先看 `electron/preload/` 與 `electron/main/ipc/`
- 想補文件：優先看 `docs/`

## 補充說明

- 目前 repo 採單一 `package.json` 管理依賴，不是多 package workspace 架構。
- `packages/` 雖然名稱像 monorepo 子包，但在現況下更接近「內部共享模組」。
- 本文件聚焦在目錄責任與結構理解，詳細執行流程可搭配 `README.md` 中的 System Architecture 一起閱讀。
