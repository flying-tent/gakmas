# Copilot への指示(gakmas)

学マス(学園アイドルマスター)の非公式ツール集。GitHub Pages で公開する静的サイトと、GitHub Actions で動く Node スクリプトでできている。

- 仕様・データの形・設定のしかたは `README.md` が正。作業の前に関係する節を読むこと
- 開発の進め方、ハマりどころ、決定の経緯、外部サービスの設定は `docs/development-notes.md` にまとめてある

## 構成

- ページ:`index.html`(トップ)・`mv.html`(MV再生回数ダッシュボード。いちばん大きい)・`ikusei.html`・`score-memo.html`・`privacy.html`(プライバシーポリシー)・`terms.html`(利用規約)。どれもビルドなしの1ファイル完結(HTML・CSS・JS を同じファイルに書く)
- `analytics.js`:GA4 の読み込みと `gaTrack()`。各ページの `<head>` で async なしで読む
- `scripts/*.mjs`:Actions で動く Node 20 のスクリプト。**外部パッケージは使わない**(`package.json` もない)。`node:` の標準モジュールと `fetch` だけで書く
- `data/`:Actions が毎時コミットする記録。手で編集しない
- `.github/workflows/`:`update.yml`(記録と公開)・`post-x.yml`(X 投稿)・`weekly-report.yml`(週次レポート)・`setup-ga.yml`(GA4 の初期設定)

## 守ること

- 変更は必ずブランチを切って PR にする。`main` に直接 push しない
- 振る舞いや設定を変えたら、同じ PR で `README.md` の該当箇所も直す
- コメント・README・コミットメッセージ・PR は日本語で、やさしい言い回しで書く(既存の文体に合わせる)
- ワークフローの `uses:` はコミット SHA で固定し、`# vX.Y.Z` のコメントを付ける(Dependabot が更新する)
- ワークフローの権限は先頭で `permissions: {}` にし、ジョブごとに必要なものだけ渡す
- `data/` に書き込むワークフローは、push がぶつかったら `git pull --rebase origin main` して積み直す(既存のループに合わせる)
- スクリプトには `--dry-run`(お試し実行)を用意し、ワークフローの `dry_run` 入力から渡す
- アイドルを足すときは `scripts/songs.mjs`(`IDOL_NAMES`・`ROMAJI`)と `mv.html`(`IDOLS`・`ROMAJI`)の両方を直す
- `mv.html` は常にダークモード(色は `:root`)。画面幅の境目は 900px の1つだけ
- 計測するイベントを変えたら `privacy.html` と `scripts/setup-ga.mjs` の `CUSTOM_DIMENSIONS` も直す。広告用の機能は使わない
- `privacy.html`・`terms.html` は YouTube API Services の審査の条件を満たすためのもの。日本語版と英語版(`#en`)の両方を同じ内容に保つ。YouTube 利用規約・Google プライバシーポリシー・Google のセキュリティ設定ページへのリンクと連絡先は消さない

## 確かめ方

- `mv.html?demo`:ダミー値で表示(GA にも送らない)。スマホ幅(390px)と PC 幅(1200px)の両方で見る
- `python3 -m http.server` で手元に立てて開く(`data/data.json` を fetch するので file: では動かない)
- `node scripts/build-site.mjs`:API を使わずに `data/data.json` を作り直す
- `node scripts/post-x.mjs --dry-run [YYYY-MM-DD]`:投稿文をログに出し、画像を `x-images/` に作る
- `node scripts/ranking-image.mjs sample.png`:ランキング画像の見た目の確認
- `node scripts/weekly-report.mjs --dry-run --sample`:週次レポートの形の確認
- PR では CI が走らない(ワークフローは schedule / workflow_dispatch / main への push だけ)。確かめた内容は PR の本文に書く
