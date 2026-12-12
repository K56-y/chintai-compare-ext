# Project: SUUMO・HOME'S・アットホーム 賃貸2年コスト比較＆内見メモ (Chrome Extension MV3)

## Goal
Build a fast, 100% local Chrome Extension (Manifest V3) for Japanese apartment hunters on SUUMO, LIFULL HOME'S, and at home.
Automatically calculates initial costs, 2-year total cost, and "true monthly rent" (実質月額 = 2年総額 ÷ 24), and lets users compare saved listings side-by-side and export to CSV/Sheets.
Zero backend servers, zero external tracking, Chrome Web Store submission-ready out of the box.

## Tech Stack
- Chrome Extension Manifest V3 (TypeScript)
- Build: Vite producing clean `dist/` + `scripts/verify-dist.mjs` + `scripts/package-zip.mjs` (`npm run zip`)
- Testing: Vitest (pure calculation, parsing, CSV/TSV export, extractors, happy-dom panel test)
- UI Isolation: Shadow DOM (`attachShadow({ mode: 'open' })`) with self-contained CSS so host site styles never leak.

## Core Features (MVP v1.0.0)
1. **Supported Sites (content_scripts matches ONLY, minimal permissions: `storage` only, NO `host_permissions`)**:
   - SUUMO (`https://suumo.jp/chintai/*`, `https://suumo.jp/jj/chintai/*`)
   - LIFULL HOME'S (`https://www.homes.co.jp/chintai/*`)
   - at home (`https://www.athome.co.jp/chintai/*`)
2. **Floating Cost Calculator Panel (Corner-docked, Collapsible to true-monthly pill)**:
   - Auto-extracts: property name, rent (家賃), management fee (管理費/共益費), deposit (敷金), key money (礼金), layout (間取り), area (専有面積 ㎡), walk minutes (駅徒歩), age (築年数), URL. Resilient multi-selector fallbacks + manual edit support.
   - **Auto Calculations**:
     - Monthly total (家賃＋管理費)
     - Initial cost estimate (敷金＋礼金＋仲介手数料[設定可: デフォルト家賃1.1ヶ月]＋保証会社初回[0.5ヶ月]＋火災保険・鍵交換目安[35,000円])
     - **2-Year Total Cost (2年間総額)** = 初期費用 ＋ (月額合計 × 24) ＋ 更新料目安(設定可: 0〜1ヶ月)
     - **True Monthly Rent (実質月額)** = 2年間総額 ÷ 24
     - Price per sqm (㎡単価 = 月額合計 ÷ 専有面積)
   - One-click save to `chrome.storage.local` with optional memo (日当たり・内見候補など).
3. **Extension Popup (Side-by-Side Comparison & Export)**:
   - Saved properties comparison list sortable by: 実質月額が安い順 / 初期費用が安い順 / 駅徒歩が近い順 / ㎡単価が安い順.
   - Highlights the cheapest property in the list.
   - One-click **Download CSV** (UTF-8 with BOM + formula-injection defense) and **Copy TSV** (for Google Sheets).
   - Default fee settings (brokerage fee months, guarantor fee ratio, insurance/key estimate, renewal fee months) + `src/lib/license.ts` stubbed for future Pro unlock (`DEV_FULL_ACCESS = true`, neutral UI label without "開発版").
4. **Store Submission Package (Ready for v1.0.0)**:
   - `release/chintai-compare-ext-v1.0.0.zip` (generated via `npm run zip`, `manifest.json` at root)
   - `docs/privacy-policy.html` (JA/EN, contact email `qdtns53@gmail.com`, zero external data transmission, disclaimer of no affiliation with Recruit/SUUMO, LIFULL, or At Home)
   - `store/listing.md` (title, summary, detailed description, category, single purpose, `storage` & content script justifications in JA & EN)
   - 24-bit RGB (no alpha) PNGs via headless Chrome using a generic mock page ("SAMPLE CHINTAI", no real site logos): `store/screenshot-1.png` (1280×800), `store/screenshot-2.png` (1280×800), `store/promo-small-440x280.png` (440×280).

## Verification Rules
- ALWAYS run `npm test`, `npm run build`, `npm run zip`, and verify 24-bit RGB headers on all 3 store PNGs and `unzip -t` on the ZIP with zero errors.