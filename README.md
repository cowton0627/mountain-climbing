# 爬山紀錄與研究

郊山、小百岳、百岳與海外高山的紀錄，之後做成公開網頁。

- `data/hikes.csv`：總表（一列一趟或一座山）
- `records/`：單趟詳細紀錄
- `gpx/`：只放自己錄、且檢查過可公開的 GPX
- `DECISIONS.md`：分類規則與理由

空白或「待填 / 待查」代表尚未確認。
- `data/baiyue.csv`：百岳清單、分級與完成狀態（整理自 `百岳資料.pdf`，PDF 不進版控）

## 本機預覽
在專案資料夾執行 `python3 -m http.server 8000`，瀏覽器開 <http://localhost:8000>。
直接雙擊 `index.html` 會讀不到資料。修改後若看到舊畫面，按 Cmd+Shift+R 強制重新整理。

## 網站結構
- 單頁式網站：`index.html` + `assets/app.js` + `assets/style.css`，Markdown 在瀏覽器端用 `assets/vendor/marked.min.js` 轉成網頁，不需要安裝或建置。
- `data/pages.json`：哪些行程連到哪份 Markdown，以及計畫、路線、紀錄清單。**新增一份 Markdown 後要在這裡登記**。
- `data/hikes.csv` 欄位內不要放半形逗號與引號。

## 已發布
網站：<https://cowton0627.github.io/mountain-climbing/>。更新流程：改檔 → 本機預覽確認 → commit → `git push`，約 1–2 分鐘生效。push 前先做下面第 3 點的隱私檢查。

## 發布到 GitHub Pages（首次設定）
1. 推到 GitHub（Pages 需公開 repo，私人 repo 需付費方案）。
2. Settings → Pages → Source 選 `main` 分支、`/ (root)`。
3. **發布前檢查**：`git grep` 搜尋電話、姓名、真實住址；確認 `plans/private/` 與 `百岳資料.pdf` 沒被追蹤；確認照片與 GPX 已取得同行者同意、已裁掉住家附近的起訖點。
4. Pages 一發布，整個 repo（含 git 歷史中出現過的檔案）都等於公開，所以未檢查前不要推送。
