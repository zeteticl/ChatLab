# ChatLab 個人資料安全性檢查報告

> 檢查日期：2026-04-10  
> 檢查類型：Static code review（以程式碼與設定為主）  
> 檢查範圍：`electron/`、`src/`、`docs/README.zh-TW.md` 相關個資處理與展示路徑

## 一、檢查結論（摘要）

- 整體設計方向偏向 **local-first**，聊天資料主要儲存在本機資料夾，這對個資保護是正向基礎。
- 已具備部分安全控制（例如 API token 驗證、API key 加密、特定內容淨化）。
- 目前存在 **高風險 XSS 路徑**：聊天內容在多處以 `v-html` 渲染且未先做 HTML escape/sanitize，若資料來源含惡意字串，可能導致執行非預期腳本並暴露本機資料。
- 建議優先修正渲染層輸出安全，再補強 Electron 進程隔離與設定檔保護。

## 二、檢查範圍與方法

本次檢查聚焦「個資安全」相關四個面向：

1. **資料儲存安全**：本機資料路徑、設定檔與憑證儲存方式。  
2. **資料傳輸安全**：本機 API 對外暴露面與認證。  
3. **內容渲染安全**：聊天訊息與 AI 輸出在 UI 的渲染方式。  
4. **程序隔離與權限**：Electron `BrowserWindow` / `preload` 安全設定。

## 三、已確認的安全措施（正向項目）

### 1) 本機資料路徑與目錄安全檢查

- `electron/main/paths.ts` 針對自訂資料目錄有安全檢查：
  - 僅接受絕對路徑
  - 阻擋系統關鍵目錄
  - 避免遞迴複製與誤刪非 ChatLab 目錄
- 資料目錄預設在 `app.getPath('userData')` 下，符合本機儲存原則。

### 2) 本機 API 綁定本地位址 + Token 認證

- `electron/main/api/index.ts` API server 僅綁定 `127.0.0.1`。
- `electron/main/api/auth.ts` 使用 Bearer token 驗證請求。
- `electron/main/api/config.ts` token 透過隨機值生成（`crypto.randomBytes`）。

### 3) LLM API Key 加密儲存

- `electron/main/ai/llm/crypto.ts` 使用 AES-256-GCM。
- `electron/main/ai/llm/index.ts` 在寫入設定時會加密，讀取時解密，並處理舊資料遷移。

### 4) 部分 HTML 輸出已有淨化

- `src/utils/sanitizeSummary.ts` 對 changelog summary 做白名單淨化。
- `src/pages/home/components/ChangelogModal.vue` 已使用 `sanitizeSummary(...)`。

## 四、風險發現（個資安全視角）

### [高風險] 未淨化內容直接以 `v-html` 顯示

**風險等級：High**  
**影響面：聊天內容、資料來源摘要、可能含個資的訊息片段**

目前至少可確認以下路徑：

- `src/components/common/ChatRecord/MessageItem.vue`  
  - `v-html="highlightContent(message.content || '')"`
- `src/components/AIChat/chat/DataSourcePanel.vue`  
  - `v-html="highlightKeywords(msg.content)"`

這兩處邏輯是將原始文字做關鍵字標記後直接插入 HTML，若 `message.content` / `msg.content` 內含惡意 HTML 片段，存在 XSS 風險。  
對於個資產品而言，XSS 可能導致：

- 竊取畫面上可見對話內容
- 觸發非預期 IPC 呼叫（取決於其他防護）
- 放大本機資料被誤匯出或誤上傳風險

### [中風險] Electron sandbox 關閉

- 風險等級：Medium

- `electron/main/index.ts` 的 BrowserWindow 設定為 `sandbox: false`。
- 目前雖使用 preload 架構，但關閉 sandbox 會降低 renderer 被攻擊時的隔離強度。

### [中風險] 部分敏感設定檔為明文（非 API key）

- 風險等級：Medium

- `electron/main/api/config.ts` 的 `api-server.json` 內 token 為明文儲存（位於本機 settings 目錄）。
- 在本機被惡意程式讀取檔案的情境下，token 可能被重用。

> 補充：LLM API key 已加密，屬正向；但「本機 API token」仍可考慮同級保護。

### [低風險] 安全掃描自動化不足（本次環境限制）

- 風險等級：Low

- 依賴弱點掃描工具在目前環境未能完成：
  - `pnpm audit`：環境缺少 `pnpm`
  - `npm audit`：因無 `package-lock.json` 無法執行
- 建議在 CI 以專案實際包管理器固定執行安全掃描。

## 五、個資安全檢查清單（本次結果）

- [x] 本機資料儲存路徑與刪除流程有安全防呆  
- [x] 本機 API 僅綁定 localhost 並有 Bearer 驗證  
- [x] LLM API key 已加密儲存  
- [ ] 聊天內容渲染全面避免 `v-html` 直出（目前未達成）  
- [ ] Electron sandbox / 進程隔離進一步強化（目前未達成）  
- [ ] CI 依賴弱點掃描固定化（目前未達成）  

## 六、建議修復優先順序

### P0（立即）

1. 修正 `MessageItem.vue` 與 `DataSourcePanel.vue` 的 `v-html` 風險：
   - 先將訊息內容做 HTML escape
   - 再進行 keyword highlight（僅插入可控 `<mark>`）
   - 或改成「分段渲染」避免 `v-html`

### P1（短期）

1. 評估將 `sandbox` 設為 `true` 並驗證 preload / IPC 相容性。  
2. 限縮 preload 暴露面（只暴露必要 API），避免 renderer 取得過寬能力。  
3. 將 API server token 納入同級加密保護（可沿用現有 crypto 模組模式）。  

### P2（中期）

1. 建立 CI 安全檢查流程（依賴弱點、基本 SAST、危險 API 使用掃描）。  
2. 加入「個資最小化」檢查：匯出、摘要、日誌是否包含可識別資訊。  

## 七、後續建議

若要把本報告落地為可持續流程，建議新增兩份文件：

- `docs/security-baseline.zh-TW.md`：定義最低安全基線（渲染、IPC、儲存、傳輸）。  
- `docs/security-checklist-release.zh-TW.md`：每次發版前的安全檢查項目。  

---

本報告為程式碼層檢查結果，不等同於滲透測試或第三方稽核結果。
