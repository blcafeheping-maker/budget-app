# 記帳本

個人用的 Android 記帳 app。

## 功能
- 手動記帳，自訂分類與品項
- 掃描紙本電子發票的 QR code，自動帶入日期、金額、品項
- 匯入財政部電子發票平台下載的載具消費明細 CSV，自動去除重複並依商店分類
- 消費分析：分類比例、近 6 個月支出、最常消費的商店
- 備份與還原

## 取得 APK
每次推送到 `main`，GitHub Actions 會自動編譯：
- **Releases** 頁面：下載最新的 `budget-app.apk`
- 或 **Actions** 頁面 → 最新一次執行 → Artifacts

## 簽章金鑰
在 repo 的 Settings → Secrets and variables → Actions 加入：
- `KEYSTORE_BASE64`：金鑰檔的 base64 內容
- `KEYSTORE_PASSWORD`：金鑰密碼

沒有設定時會編出測試版 APK，每次簽章都不同，更新時必須先移除舊版（資料會清空，請先備份）。
