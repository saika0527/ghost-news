# 鬼點子新聞（可獨立部署版）

從 Muse 裡的 n8n 系統獨立出來的公開新聞網站，可以部署到 Render / Railway 取得公開網址，再綁自己的網域、申請 AdSense 賺廣告費。

## 有什麼
- 首頁：頭條、快訊跑馬燈、新聞卡片、熱門排行、廣告版位
- 十個分類（政治/財經/科技/國際/社會/生活/娛樂/體育/健康/地方）、搜尋、文章頁（瀏覽/按讚計數、相關新聞、來源標示）
- SEO：sitemap.xml、robots.txt、RSS、Open Graph、NewsArticle 結構化資料
- AdSense 需要的頁面：關於我們、隱私權政策、聯絡我們、ads.txt（填環境變數自動產生）
- 自動推送 API：自動化流程每小時把新文章 POST 進來，自動去重（同一來源或同標題不會重複上站）
- 零外部套件，Node 22+ 直接跑

## 文章資料（重要，先看）
- 原本 36 篇其實是同 6 則新聞被每小時流程重複存了多次。打包時已去重，只留 6 篇不重複的，放在 `data/seed.json`。
- 封面照片原本存在 Muse 系統內部，無法帶出來；而且來源照片版權屬原媒體。公開版先用分類色塊封面，文章頁標示來源。確認授權後，可在推送 API 帶 `coverImageUrl` 顯示真照片。
- 之後每小時流程推送新文章時，API 會自動擋重複，不會再出現同一則存十幾次。

## 本機執行
```bash
cd deployable-ghost-news
npm start          # http://localhost:3000
```

## 部署到 Render（免費，手機可操作）
1. 把這個資料夾推到 GitHub repo（不要推 `.env`、`data/posts.json`）。
2. render.com 註冊 → New → Web Service → 選 repo（repo 裡有 render.yaml 會自動帶設定）。
3. Environment 填：`ADMIN_TOKEN`（長亂數）、`CONTACT_EMAIL`；部署後把 Render 給的網址填回 `SITE_URL`。
4. Deploy 完成，`https://xxx.onrender.com` 就是公開網址。免費版閒置約 15 分鐘休眠，第一次打開等 30–60 秒喚醒是正常的。

## 部署到 Railway
railway.app → New Project → Deploy from GitHub repo，Variables 填同上，Settings → Domains → Generate Domain。

## 資料保存（重要）
文章與瀏覽/按讚數存在 `data/posts.json`。免費主機沒有永久磁碟時，重新部署後新推送的文章可能消失（seed 的 6 篇還在）。要長期保存：加 Volume/Disk，把 `DATA_PATH` 指到磁碟路徑，例如 `/data/posts.json`。

## 自動推送新文章（給 n8n 流程用）
```bash
curl -X POST https://你的網址/api/posts \
  -H "Authorization: Bearer 你的ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"標題","body":"內文","category":"科技","sourceUrl":"https://原始來源"}'
```
重複的來源或標題會回 `{"duplicate":true}`，不會重複上站。`ADMIN_TOKEN` 只填在部署平台與流程的憑證裡，不要貼到聊天。

## 綁網域與 AdSense
1. 買網域後，在 Render/Railway 的 Custom Domain 加上網域，照指示在網域商加 DNS 紀錄，HTTPS 會自動開。
2. 文章量與原創度夠了再申請 AdSense（只有 6 篇、且多為轉載整理，通過機率低；先讓每小時流程累積不重複的文章）。
3. 通過後填 `ADSENSE_CLIENT`（ca-pub-…）與 `ADSENSE_PUBLISHER_ID`（pub-…），廣告版位與 ads.txt 自動啟用。
