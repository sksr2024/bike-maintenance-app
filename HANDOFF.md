# Handoff

次のセッションを始めるときに読む、前回セッションの引き継ぎメモ。長く残す内容は`CONTEXT.md`と`docs/adr/`に書く。ここには「何が終わっていて、次に何をするか」だけを書く。

## 前回のセッションでやったこと（2026-12-16）

### AWS構成（ECR/ECS＋RDS）の設計をgrillingで合意した（コードの変更なし）
- 決めた内容と理由は`docs/adr/0005-ephemeral-ecs-rds-learning-environment.md`にある（未コミット）
- 合意した主な内容
  - 環境の性格：学習用。Terraformでapplyして動作を確認し、終わったらdestroyする
  - 構成：1つのALBで、パスベースでbackend（Express）とfrontend（nginx）の2サービスに振り分ける
  - ネットワーク：ALBはpublic、ECSとRDSはprivate。NAT Gatewayは1つ
  - Terraform：stateはローカルに置き、gitignoreする。コードは`infra/`に置く
  - マイグレーション：backendと同じタスク定義で`run-task`を実行し、コマンドを`npx node-pg-migrate up`に上書きする
  - node-pg-migrate：dependenciesに移す。backendのDockerfileは2段構成にする
  - DB接続：`random_password`で生成し、`DATABASE_URL`をSecrets Managerに保存する。タスク定義の`secrets`で注入する
  - SSL：`?sslmode=verify-full&sslrootcert=/app/certs/global-bundle.pem`を使う。RDSのCAバンドルはDockerfileで`ADD`する
  - デプロイ：`scripts/up.sh`（初回。ECRを`-target`で先にapplyし、push、残りをapply、マイグレーション）と`scripts/deploy.sh`（更新）
  - イメージ：`:latest`と`:<git SHA>`の両方をpushする。タスク定義は`:latest`を指し、`update-service --force-new-deployment`で入れ替える
  - タスク数：backend、frontendとも1つ（ADR-0004の内蔵スケジューラが前提）。HTTPのみ。`TZ=Asia/Tokyo`
  - 既定値：ap-northeast-1、RDSはPG16・db.t4g.micro・Single-AZ・gp3 20GB。Fargateは0.25vCPU・512MB。ログの保持期間は7日
  - destroyに備えて、ECRは`force_delete`、RDSは`skip_final_snapshot`にする
- 発展課題：S3＋CloudFront、`/api`への集約、VPCエンドポイント、stateのS3移行＋GitHub Actions（OIDC）、イミュータブルなタグでのデプロイ、HTTPS（独自ドメイン＋ACM）、`today()`のタイムゾーンをコードで明示すること

## 次にやること

- **AWS構成の実装**：Issue #12（ready-for-agent）にスペックがある。4段階（Dockerfile → Terraformのネットワーク → Terraformのアプリ実行基盤 → スクリプトとスモークテスト）に分け、段階ごとにPRを出す
  - 前提は確認済み（2026-12-16）：Terraform 1.17.3（tfenv）、Docker Desktop（buildxあり）、AWS CLI v2
  - 着手できるのは#13（スモークテスト）と#14（コンテナイメージ化）。#15以降でAWSの課金が始まる
- **Issue #7「整備予定の登録とメール通知機能」**：まだ着手していない
  - 設計はissueの本文と、ADR-0003・ADR-0004にある
  - 範囲はバックエンドAPIと通知バッチのみ
- **frontendに自動テストがない**：ロジックが複雑になってきたら、テスト基盤を入れることを検討する

## 開発環境について（次回も同じ方針でよい）

- AWSの認証
  - IAM Identity CenterのSSOプロファイル`bike-admin`を使う。`~/.bashrc`で`AWS_PROFILE`を設定してある
  - 期限が切れたら、ユーザーが自分のターミナルで`aws sso login --use-device-code`を実行する。VSCodeのチャット欄で`!`を付けて打っても実行されない
  - IAMユーザーと長期のアクセスキーはすべて削除した。非常時はルートユーザー（MFAあり）を使う
  - AWS Budgets（`monthly-cost-guard`、月$10）で、実績80%と予測100%のときにメールで通知が届く
  - 仕組みは`Explanation/0018`を参照

- テストを実行する前とマイグレーションを実行する前に、`docker compose up -d`を実行する
  - テスト用DB（5433）はtmpfsなので、再起動すると空になる。`npm test`のglobalSetupがマイグレーションを再適用するので、問題ない
- `npx vitest`を直接実行すると、`DATABASE_URL`が未設定になって失敗する。必ず`npm test`（`dotenv -e .env.test`経由）で実行する
- backendに新しいルートを追加したら、`frontend/vite.config.ts`のproxyにも追加する
- このマシンのタイムゾーンはJSTになっている。`today()`はサーバーのローカルタイムゾーンを使うので、本番のタイムゾーン設定を確認しておく
- ブラウザでの確認
  - `chromium-cli`が入っていないので、Playwrightで確認する
  - キャッシュ済みのブラウザ（`~/.cache/ms-playwright/chromium_headless_shell-1243/...`）と、npmで入れたplaywrightのバージョンが合わない場合は、`executablePath`でキャッシュ済みのブラウザを指定する
  - 画面は「アカウントを作成する」→「サインアップして開始」の順に進む
- 開発用DBには、動作確認で作ったテスト用ユーザー（`types-<timestamp>@example.com`）と記録が残っている

## ローカルでの再開手順

```sh
docker compose up -d
cd backend && npm install && cp .env.example .env && npm run migrate -- up
cd ../frontend && npm install
```

詳しくは`README.md`を参照。
