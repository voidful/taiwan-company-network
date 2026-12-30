# 臺灣公司關係網

從公司名或八位統一編號查董監事代表的法人，沿著登記紀錄追查一到兩層關係。

**A → B** 表示 B 的董監事名單中，至少有一筆「所代表法人」指向 A。A 的 `out` 和 B 的 `in` 會各列一次。這份資料無法證明持股、控制權、金額或完整投資組合。沒有連線也無法排除投資關係。

[相依套件](requirements.txt) · [原始碼](src)

## 離線試查

下載完整專案後，在專案目錄使用 Python 3.11 以上即可，不必安裝套件或重抓來源。第一次會從磁碟讀取整份快照，請預留約 2 GB 記憶體。

```sh
python3 lookup.py 83196705
python3 lookup.py 台積電
python3 lookup.py "台灣 科技" --limit 5 --json
```

- 2026-12-11 的來源檔中，`83196705` 對應凱堯投資股份有限公司，1 筆指向它，22 筆由它指向其他公司。可用對方的統編反查方向。
- `台積電` 與 `TSMC` 是特設的[簡稱](https://www.tsmc.com/chinese/aboutTSMC/company_profile)，優先對應[統編 22099131](https://findbiz.nat.gov.tw/fts/company/22099131)。相似名稱如台積電機有限公司另列。其他公司請用登記全名、其中一部分或統編。查詢時「臺」與「台」視為相同，空白分隔的詞都要符合，符號按原文比對。
- `--json` 輸出單一物件。查無資料時 `total` 為 0，`results` 為空陣列。每條關係的 `matchedBy` 為 `id`（來源附統編）或 `name`（只靠名稱，需人工核對）。`id: null` 表示本期沒有對應公司明細。

## 資料來源與範圍

[目前快照清單](public/data/snapshot.json) 記錄 10 個公司登記匯出檔的 HTTPS 網址、大小、SHA-256 和最後修改時間（UTC）。這是來源檔日期，個別公司最後變更日可能不同。需要查證時請再查[經濟部商工登記公示資料](https://findbiz.nat.gov.tw/)。

以來源檔最後修改日 2026-12-11 為例，處理 2,028,495 列，保留 891,603 家不同統編的公司。另有 10,480 個關係節點無明細。65,055 條不重複的有向關係裡，33,323 條只靠名稱。後續自動更新時請以清單中的 `counts` 為準。

| 資料檔（`public/data/`） | 收錄規則 |
| --- | --- |
| `company_details.json` | 有公司名稱、統編、代表人且公司狀況為核准設立。保留統編、資本總額、代表人與所在地。 |
| `registration_details.json` | 同樣條件，按新版登記現況補入。只保留統編、資本總額。兩種狀態同時存在時以登記現況為準。 |
| `graph.json` | 含兩份明細及關係中出現的其他法人。統編補足八位，同名公司以「名稱〔統編〕」區別。重複出現同一對關係時只計一次。 |
| `name_matches.json` | 以 B 為鍵，列出只靠名稱比對的 A。若有統編就優先使用，名稱異動仍可連回同一公司。只有名稱時可能同名誤配或缺漏。 |

只使用公司匯出檔，沒有把「商業登記」當成公司加入。未收錄已解散、缺代表人或缺有效公司鍵的公司明細。

## 在瀏覽器使用

使用 Node.js 22、npm 和 Python 3.11 以上。建議選用支援 `DecompressionStream` 的現代瀏覽器。

```sh
npm ci --legacy-peer-deps --ignore-scripts --no-audit --no-fund
PUBLIC_URL=/ npm start
```

開啟 <http://localhost:3000/>。點選一筆公司可見明細、圖和文字清單。實線代表來源有統編，虛線代表只靠名稱。選擇「追查方向」可看直接關係及第二層路徑。畫面每頁最多列出 12 條，可用鍵盤逐筆開啟。網址含查詢詞和公司鍵，分享前請確認內容。

首頁先載入 20 筆預覽。完整統編優先讀取分片，首次名稱查詢才在背景載入約 10 MB 的壓縮索引。網頁和索引使用同一來源，不會把搜尋字串送到第三方。

```sh
python3 -m unittest -v
CI=true npm test -- --runInBand
PUBLIC_URL=/ npm run build
python3 -m http.server 8000 --directory build --bind 127.0.0.1
```

建置與啟動前會用 `prepare_web.py` 從已提交的資料產生 `public/lookup/`。部署在子路徑時請將 `PUBLIC_URL` 設為該路徑，例如 `/taiwan-company-network/`。路由使用網址片段，重新整理公司連結不需要改伺服器規則。

## 更新快照

`python3 update.py --output preview` 下載 10 份壓縮來源到暫存目錄，逐行解析，檢查校驗碼、統編重複與檔案大小，完成後寫入 `preview/`。可用 `python3 lookup.py 83196705 --data preview` 檢查。直接執行 `python3 update.py` 會替換 `public/data/` 的快照，更新後須重新建置網頁。

GitHub Actions 在 master 更新、手動啟動和每月 1 日 UTC 07:00 時測試、重建資料，僅提交變動的五個快照檔。網站發佈另行處理。

原始介面以 [Argon Dashboard React](https://github.com/creativetimofficial/argon-dashboard-react) 為基礎，保留 [MIT 授權](LICENSE)。
