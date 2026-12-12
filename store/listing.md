# Chrome Web Store 掲載情報 / Store Listing — v1.0.0

アップロードするファイル：`release/chintai-compare-ext-v1.0.0.zip`（`npm run zip` で生成、`manifest.json` はZIP直下）

---

## 基本情報 / Basics

| 項目 | 内容 |
| --- | --- |
| 拡張機能名 (JA) | 賃貸2年コスト計算＆物件比較｜SUUMO・HOME'S・アットホーム対応 |
| Name (EN) | Rental 2-Year Cost Calculator & Comparison for SUUMO, HOME'S, at home |
| カテゴリ / Category | 仕事効率化 / Productivity（Tools） |
| 言語 / Language | 日本語（Japanese） |
| バージョン / Version | 1.0.0 |
| プライバシーポリシーURL / Privacy policy URL | https://k56-y.github.io/chintai-compare-ext/privacy-policy.html |
| ソースコード / Source | https://github.com/K56-y/chintai-compare-ext |
| 連絡先 / Contact | qdtns53@gmail.com |

## 概要（132文字以内）/ Summary (≤ 132 chars)

**JA**
賃貸物件ページで初期費用・2年間総額・実質月額・㎡単価を自動計算。保存した物件を並べて比較し、CSV/TSVで出力。データは端末内のみに保存。

**EN**
Auto-calculates initial cost, 2-year total & true monthly rent on Japanese rental listings. Compare saved listings, export CSV/TSV.

## 詳細説明 / Detailed description

### JA

家賃だけを見て部屋を選んでいませんか？
敷金・礼金・仲介手数料・保証料・更新料まで含めると、「家賃が安い部屋」と「本当に安い部屋」は違うことがあります。

この拡張機能は、SUUMO・LIFULL HOME'S・アットホームの賃貸物件ページを開くだけで、画面右下のパネルに **2年間に実際にかかる総額** と **実質月額（2年総額÷24）** を自動で表示します。

■ 主な機能
・物件ページから家賃・管理費/共益費・敷金・礼金・間取り・専有面積・駅徒歩・築年数を自動取得（取得できない項目は手入力・修正可能。「8.5万」「1ヶ月」「なし」などの表記もそのまま入力できます）
・「その他費用」「ほか初期費用」「諸費用」「備考」から鍵交換・室内清掃・消毒・24時間サポート・町内会費などの隠れコストを自動抽出。月額の項目は×24ヶ月、一時金は初期費用に加算（鍵交換・火災保険が記載されていれば概算との二重計上を自動で回避）
・「更新料」が「なし」「-」なら0円、「1ヶ月」や金額の記載があればその値を採用。保証会社の「毎年更新料」「年間保証料」も2年総額に反映
・抽出した隠れコストはパネルで手修正・クリアでき、CSV/TSVにも出力
・「駐車場」欄から駐車場の月額を自動取得（「無料」「賃料込」は0円）。「駐車場を含める」にチェックしたときだけ月額合計・2年間総額・実質月額に加算（ポップアップの設定で常に含めることも可能）
・月額合計（家賃＋管理費）を計算
・初期費用の目安を計算：敷金＋礼金＋仲介手数料（初期値：家賃1.1ヶ月）＋保証会社初回保証料（初期値：月額合計の0.5ヶ月）＋火災保険・鍵交換の目安（初期値：35,000円）
・2年間総額 ＝ 初期費用 ＋（月額合計＋その他月額）×24 ＋ 更新料（物件記載額、記載なしは初期値：家賃1ヶ月・0〜1ヶ月で設定可）＋ 保証会社更新料
・実質月額 ＝ 2年間総額 ÷ 24
・㎡単価 ＝（家賃＋管理費）÷ 専有面積
・内見メモ（日当たり・騒音・内見候補など）を添えてワンクリック保存
・パネルは最小化すると「実質月額 ¥〇〇」の小さな表示に。物件ページの邪魔をしません

■ ポップアップで物件を比較
・保存した物件を「実質月額が安い順／初期費用が安い順／駅徒歩が近い順／㎡単価が安い順」で並べ替え
・いちばん実質月額が安い物件をハイライト
・CSVダウンロード（BOM付きUTF-8でExcelでも文字化けなし、数式インジェクション対策済み）
・TSVコピーでGoogleスプレッドシートにそのまま貼り付け
・仲介手数料・保証料・火災保険/鍵交換・更新料のデフォルト値を自分の条件に合わせて変更

■ プライバシー
・データはすべてお使いのブラウザ内（chrome.storage.local）にのみ保存
・外部サーバー・解析ツール・広告・トラッキングは一切なし
・必要な権限は「storage」のみ。対応サイトの賃貸ページ以外では動作しません

■ ご注意
・表示額は一般的な目安による概算です。実際の費用は物件・契約条件・不動産会社によって異なります。
・本拡張機能は個人が開発した非公式ツールであり、株式会社リクルート（SUUMO）、株式会社LIFULL（LIFULL HOME'S）、アットホーム株式会社とは一切関係ありません。各サービス名は各社の商標または登録商標です。

### EN

Rent alone doesn't tell you which apartment is actually cheaper. Once you add the deposit, key money, brokerage fee, guarantor fee and renewal fee, the "cheapest rent" and the "cheapest home" can be two different places.

Open any rental listing on SUUMO, LIFULL HOME'S or at home and this extension shows a small panel in the bottom-right corner with the **2-year total cost** and the **true monthly rent (2-year total ÷ 24)**.

Features
- Auto-reads rent, management fee, deposit, key money, layout, floor area, walking minutes and building age from the listing (every field can be edited by hand; Japanese notation such as "8.5万", "1ヶ月", "なし" is understood).
- Hidden costs: parses "その他費用 / ほか初期費用 / 諸費用 / 備考" cells (key change, cleaning, disinfection, 24-hour support, neighbourhood fees…). Monthly items are added ×24, one-time items to the initial cost, and an itemized key change / insurance replaces the default estimate instead of being counted twice.
- Uses the listing's own renewal fee (¥0 when it says "なし"/"-") and the guarantor company's yearly renewal fee when stated. All hidden costs are editable in the panel and included in CSV/TSV.
- Parking: reads the monthly parking fee from the "駐車場" cell (¥0 for free / included in rent). It is added to the monthly total, 2-year total and true monthly rent only when "Include parking" is checked (can be set as the default in the popup).
- Monthly total (rent + management fee).
- Initial cost estimate: deposit + key money + brokerage fee (default 1.1 months of rent) + guarantor first-year fee (default 0.5 months of the monthly total) + fire insurance / key change (default ¥35,000).
- 2-year total = initial cost + (monthly total + other monthly fees) × 24 + renewal fee (as stated, else default 1 month) + guarantor yearly renewal.
- True monthly rent = 2-year total ÷ 24, and price per m².
- One-click save with a viewing memo. The panel collapses to a "true monthly ¥…" pill.
- Popup comparison sortable by true monthly rent, initial cost, walking minutes or price per m², with the cheapest listing highlighted.
- CSV download (UTF-8 with BOM for Excel, formula-injection safe) and TSV copy for Google Sheets.
- Adjustable default fees.

Privacy: all data stays in chrome.storage.local on your device. No servers, analytics, ads or tracking. The only permission is "storage", and the content script runs only on the rental pages of the three supported sites.

Unofficial tool. Not affiliated with, endorsed by or sponsored by Recruit Co., Ltd. (SUUMO), LIFULL Co., Ltd. (LIFULL HOME'S) or At Home Co., Ltd. Figures are estimates; always confirm actual costs with the agency.

---

## プライバシー関連の申告 / Privacy practices tab

### 単一用途 / Single purpose

**JA**
賃貸物件ページに表示された家賃・敷金・礼金などから、初期費用・2年間総額・実質月額を計算し、ユーザーが保存した物件を比較・出力するための拡張機能です。

**EN**
Calculate the initial cost, 2-year total cost and true monthly rent of the Japanese rental listing being viewed, and let the user compare and export the listings they saved.

### 権限の正当性 / Permission justification

**`storage`**

- JA：ユーザーが保存した物件（物件名・家賃などの数値・その他費用/更新料/保証会社更新料/駐車場代・計算結果・メモ・URL）と、初期費用のデフォルト設定・駐車場代を含めるかどうか・並び替え順・パネルの開閉状態を `chrome.storage.local` に保存し、ポップアップでの比較・CSV出力に使うためだけに使用します。データは端末外へ送信しません。
- EN: Used only to store, in `chrome.storage.local` on the user's device, the listings the user saves (name, rent and other figures incl. parking fee, calculated costs, memo, URL) plus default fee settings, the include-parking default, sort order and panel state, so they can be compared and exported in the popup. Nothing leaves the device.

**コンテンツスクリプト / Content script** (`https://suumo.jp/chintai/*`, `https://suumo.jp/jj/chintai/*`, `https://www.homes.co.jp/chintai/*`, `https://www.athome.co.jp/chintai/*`)

- JA：対応サイトの賃貸物件ページに表示された家賃・敷金・礼金・面積などを読み取り、同じページ上に計算パネル（Shadow DOM）を表示するために必要です。賃貸ページのURLだけに限定しており、`host_permissions` や全サイトへのアクセスは要求しません。読み取った内容はページ上の表示と、ユーザーが保存を押した場合の端末内保存にのみ使います。
- EN: Needed to read the rent, deposit, key money, floor area etc. shown on the rental listing pages of the supported sites and to render the calculator panel (in a Shadow DOM) on that same page. Matches are limited to the rental sections of those sites; no `host_permissions` or all-sites access is requested. What is read is only shown on the page and, when the user clicks Save, stored locally.

**リモートコード / Remote code**：使用していません / No. All code is bundled in the package.

### データ使用の申告 / Data usage disclosure

- 収集するユーザーデータ：なし（すべて端末内に保存され、開発者は受け取りません） / Collected user data: none (everything stays on the device; the developer receives nothing).
- 第三者への販売・譲渡：しない / Not sold or transferred to third parties.
- 拡張機能の単一用途と無関係な目的での使用：しない / Not used for purposes unrelated to the single purpose.
- 信用力の判定・貸付目的での使用：しない / Not used to determine creditworthiness or for lending.

---

## 画像アセット / Image assets

| ファイル | サイズ | 内容 |
| --- | --- | --- |
| `public/icons/icon128.png` | 128×128 | ストアアイコン |
| `store/screenshot-1.png` | 1280×800 (24-bit RGB) | 汎用モック物件ページ（SAMPLE CHINTAI）上の計算パネル |
| `store/screenshot-2.png` | 1280×800 (24-bit RGB) | ポップアップの比較リストとCSVプレビュー |
| `store/promo-small-440x280.png` | 440×280 (24-bit RGB) | 小プロモーションタイル |

画像は `npm run screenshots` でヘッドレスChromeから再生成でき、`npm run verify:png` で24bit RGB・寸法を検証できます。モックページは架空のデータのみを使用し、実在サイトのロゴは含みません。
