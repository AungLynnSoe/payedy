# PayEdu デザイン変更用ブリーフ（Claude AI 向け）

このファイルは、Claude AI に PayEdu の画面デザインを変更してもらうための前提情報です。
デザイン変更を依頼するときは、このファイルと、変更したい画面の `.jsx` と `.css` を一緒に渡してください。

---

## 1. アプリ概要

- **名前:** PayEdu
- **目的:** 専門学校の学費支払い管理。学生が領収書をアップロードし、教員が確認・承認する。
- **利用者:**
  - **学生:** 自分の学費、毎月の支払い状況、残額を確認し、領収書をアップロードする。スマホでの利用が多い。
  - **教員（管理者）:** 支払いの承認・却下、コース管理、集計、Excel 出力を行う。主に PC で使う。
- **言語:** UI の文言は日本語（一部英語が混在）。

## 2. 技術的な前提（必ず守ること）

- Next.js 15（App Router）、React 18、JavaScript（TypeScript ではない）
- **スタイルは素の CSS:** Tailwind や UI ライブラリは使っていない。
  - 全体のスタイル: `globals.css`（デザイントークンは CSS 変数）
  - コンポーネント: `*.module.css`（CSS Modules。`styles.xxx` で参照）
  - 教員画面の一部: `page.css` などの通常 CSS（クラス名で参照）
- グラフは `recharts` を使用。
- 認証は NextAuth（Google ログイン）、データは API 経由で PostgreSQL から取得。

### 変更してよい範囲

- CSS ファイルは自由に変更してよい。
- JSX は見た目に必要な範囲だけ変更してよい（要素の並び、ラッパー要素、className、文言、アイコンの追加など）。
- **変えてはいけないもの:** `fetch` / API 呼び出し、state、`useEffect`、イベントハンドラの処理内容、props の受け渡し、計算ロジック。
- 新しいライブラリはできるだけ追加しない。追加する場合は理由を書くこと。
- CSS Modules のクラス名を変更する場合は、JSX と CSS の両方を揃えて変更すること。

### 出力してほしい形式

- 変更したファイルごとに、ファイルパス（例: `src/components/Header.module.css`）とファイル全体の内容を出す。
- 何を変えたかを箇条書きで短く添える。

## 3. 現在のデザイントークン（`globals.css` の `:root`）

| 用途 | 変数 | 値 |
|---|---|---|
| メインカラー | `--primary` / `--primary-dark` / `--primary-light` | `#2563EB` / `#1D4ED8` / `#EFF6FF` |
| フォーカスリング | `--primary-ring` | `rgba(37,99,235,0.18)` |
| 成功 | `--success` / `--success-light` | `#10B981` / `#ECFDF5` |
| 警告 | `--warning` / `--warning-light` | `#F59E0B` / `#FFFBEB` |
| エラー | `--error` / `--error-light` | `#EF4444` / `#FEF2F2` |
| 背景 | `--bg-page` / `--bg-card` / `--bg-subtle` | `#F8FAFC` / `#FFFFFF` / `#F1F5F9` |
| 文字 | `--text` / `--text-sub` / `--text-muted` | `#0F172A` / `#475569` / `#94A3B8` |
| 枠線 | `--border` / `--border-strong` | `#E2E8F0` / `#CBD5E1` |
| 角丸 | `--radius-sm` / `--radius` / `--radius-md` / `--radius-lg` | 6 / 8 / 12 / 16px |
| 影 | `--shadow-sm` 〜 `--shadow-lg` | slate 系の薄い影 |

- **フォント:** `"Inter", "Noto Sans JP", system-ui, sans-serif`
- **見出し:** h1 は 1.75rem / 700（640px 以下は 1.4rem）、h2 は 1.25rem / 700
- **全体の雰囲気:** 白いカードと薄いグレーの背景、青をアクセントにした、シンプルな管理画面風（Tailwind の slate / blue に近い配色）
- **注意:** 多くの CSS ファイルでは、変数を使わずに同じ色が直接書かれている（例: `#2563EB`、`#E2E8F0`）。配色を変える場合は、直接書かれた色も変数に置き換えると一括で変えやすくなる。
- `--shadow` は `:root` の中で2回定義されていて、後ろの `0 4px 12px rgba(0,0,0,0.06)` が有効になっている。

### ブレークポイント

`@media (max-width: …)` が 400 / 420 / 480 / 520 / 560 / 640 / 720 / 768 / 780 / 900px とばらばらに使われている。主に使われているのは 640px（スマホ）と 900px（タブレット）。整理する場合は 640 / 900 に揃えるのがおすすめ。

## 4. 画面一覧

| URL | ファイル | 利用者 | 内容 |
|---|---|---|---|
| `/` | `src/app/page.js` + `page.module.css` | 全員 | ログイン画面。中央に `LoginForm`（Google ログイン）、左右に装飾イラスト `WalkingFigures` |
| `/auth/error` | `src/app/auth/error/page.jsx` | 全員 | ログイン失敗時のエラーメッセージ |
| `/student/dashboard` | `src/app/student/dashboard/page.jsx` + `page.module.css` | 学生 | 学生のメイン画面。タブは「概要」「毎月の支払い」「レシートをアップロード」「プロフィール」。学費・支払い済み・残額、進捗、領収書アップロード、リマインダー送信 |
| `/student/dashboard/[id]` | `src/app/student/dashboard/[id]/page.jsx` + `page.module.css` | 教員 | 個々の学生の詳細。支払いの承認・却下・取り消し、割引追加、年度移行 |
| `/teacher/dashboard` | `src/app/teacher/dashboard/page.jsx` + `page.css` | 教員 | 教員トップ。統計カード、承認待ちの支払い一覧（承認・却下）、Excel ダウンロード、最近のアクティビティ |
| `/teacher/dashboard/course` | `.../course/page.jsx` + `page.css` | 教員 | コース一覧、コースの追加（モーダル）と削除 |
| `/teacher/dashboard/course/[id]` | `.../course/[id]/page.jsx` + `detail.css` | 教員 | コースに在籍する学生の一覧 |
| `/teacher/dashboard/course/[id]/edit` | `.../edit/page.jsx` + `edit.css` | 教員 | コースの編集（学費、月額、月別テンプレート） |
| `/teacher/dashboard/payment` | `.../payment/page.jsx` + `page.css` | 教員 | 全支払いの一覧と、コース別・学年別・月別の集計（棒グラフ） |
| `/teacher/dashboard/payment/review` | `.../payment/review/page.jsx` + `review.css` | 教員 | 支払いの確認画面 |
| `/admin/users` | `src/app/admin/users/page.jsx` | 管理者 | ユーザー一覧、ロールとコースの変更 |
| `/admin/logs` | `src/app/admin/logs/page.jsx` | 管理者 | 操作ログ |

## 5. 共通コンポーネント（`src/components/`）

| コンポーネント | CSS | 役割 |
|---|---|---|
| `Header.jsx` | `Header.module.css` | 全画面共通のヘッダー。「P」の丸ロゴ、グラデーション文字の「PayEdu」、ログイン中のユーザー名、ログアウトボタン |
| `Footer.jsx` | `Footer.module.css` | 全画面共通のフッター |
| `LoginForm.jsx` | `LoginForm.module.css` | ログインのカード（Google ログインボタン） |
| `Logout.jsx` | `Logout.module.css` | ログアウトボタン |
| `WalkingFigures.jsx` | — | ログイン画面の装飾イラスト |
| `StatCard.jsx` | — | 数値を表示する統計カード |
| `ProgressDonut.jsx` | — | 支払い進捗のドーナツグラフ |
| `PaymentSchedule.jsx` | `PaymentSchedule.module.css` | 毎月の支払いスケジュール表 |
| `ReceiptList.jsx` | `ReceiptList.module.css` | 領収書の一覧 |
| `RecentActivity.jsx` | `RecentActivity.module.css` | 最近のアクティビティ |
| `ImageUpload.jsx`, `ReceiptBase64Upload.jsx` | — | 領収書画像のアップロード |

全体の構成: `layout.js` → `Providers`（`Header` を含む）→ 各ページ → `Footer`

## 6. 支払いステータス（画面に表示される値）

- `確認中`: 学生がアップロードして、教員の確認を待っている状態（警告色）
- `支払い済み` / `承認済み`: 教員が承認した状態（成功色）
- `却下`: 教員が却下した状態（エラー色）
- `未払い`: まだ支払っていない月

色を変えるときは、これらの状態が見分けられるようにすること。この文字列はロジックでも使われているので、表示用の文言を変える場合も値そのものは変えないこと。

## 7. デザインを依頼するときのテンプレート

```
このブリーフ（DESIGN_BRIEF_FOR_CLAUDE.md）のルールに従って、
次の画面のデザインを変更してください。

対象画面: （例: 学生ダッシュボード /student/dashboard）
やりたいこと: （例: もっと明るく親しみやすい雰囲気に。スマホで見やすく）
参考イメージ: （あれば画像やサイト名）
変えたくないこと: （例: タブの順番、メインカラーの青）

添付ファイル:
- src/app/student/dashboard/page.jsx
- src/app/student/dashboard/page.module.css
- （今の画面のスクリーンショット）
```
