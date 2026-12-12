# 賃貸2年コスト計算＆物件比較（Chrome拡張 / Manifest V3）

SUUMO・LIFULL HOME'S・アットホームの賃貸物件ページで、初期費用・2年間総額・実質月額（2年総額÷24）・㎡単価を自動計算し、保存した物件をポップアップで並べ替え比較・CSV/TSV出力します。100%ローカル動作、権限は `storage` のみ。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `npm test` | Vitest（計算・パース・CSV/TSV・抽出・ストレージ/ライセンス・パネル・ポップアップ） |
| `npm run build` | 型チェック → `dist/` 生成 → `scripts/verify-dist.mjs` で MV3 検証 |
| `npm run zip` | ビルド後 `release/chintai-compare-ext-v1.0.0.zip` を生成（manifest.json はZIP直下） |
| `npm run screenshots` | ヘッドレスChromeで `store/*.png`（24bit RGB）を再生成 |
| `npm run verify:png` | ストア画像が 24bit RGB・規定寸法かを検証 |
| `npm run icons` | `public/icons/icon{16,48,128}.png` を再生成 |

## 構成

- `src/lib/` — `cost.ts`（費用計算）, `parseRental.ts`（日本語表記パース）, `export.ts`（CSV/TSV）, `compare.ts`（並び替え・最安判定）, `storage.ts`, `license.ts`（`DEV_FULL_ACCESS = true`）
- `src/extractors/` — SUUMO / HOME'S / アットホーム抽出（サイト別セレクタ → th/td・dt/dd ラベル → 「ラベル: 値」テキスト → og:title の順にフォールバック）
- `src/content/` — Shadow DOM の折りたたみ式フローティングパネル
- `src/popup/` — 比較リスト・CSV/TSV・デフォルト設定
- `docs/privacy-policy.html`, `store/listing.md`, `store/*.png` — ストア申請一式

## 読み込み方（開発時）

`npm run build` 後、`chrome://extensions` → デベロッパーモード → 「パッケージ化されていない拡張機能を読み込む」で `dist/` を選択。
