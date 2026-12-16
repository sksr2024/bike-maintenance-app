# bike-maintenance-app

バイクの整備記録アプリ

## 構成

- `backend/`: Node.js + TypeScript（Express）。PostgreSQLに接続する。
- `frontend/`: React + TypeScript（Vite）。
- `docker-compose.yml`: 開発用・テスト用のPostgreSQLコンテナ。

## セットアップ

```sh
docker compose up -d          # 開発用DB(5432)・テスト用DB(5433)を起動
cd backend && npm install && cp .env.example .env
cd ../frontend && npm install
```

## 開発

```sh
cd backend && npm run migrate -- up  # 開発用DBにマイグレーションを適用
cd backend && npm run dev            # http://localhost:3000
cd frontend && npm run dev           # http://localhost:5173 (APIはbackendにプロキシ)
```

frontendからbackendへのAPI呼び出し（`/health`・`/auth`・`/maintenance-records`・`/maintenance-types`）は、`vite.config.ts`のdevサーバー用プロキシ経由。backendに新しいルートを追加したら、このプロキシ設定にも追記が必要。`npm run build`の本番ビルド成果物には疎通経路を含まないため、別途リバースプロキシ等の構成が必要。

### マイグレーション

マイグレーションツールは`node-pg-migrate`。新しいマイグレーションファイルはコマンドで生成し（ファイル名のタイムスタンプは自動で付く）、生成された`up`/`down`の中身を手で書く。ファイル名を手で付けると実行順序が崩れる恐れがあるため避ける。

```sh
cd backend
npm run migrate -- create <変更内容を表す名前>  # migrations/<タイムスタンプ>_<名前>.js を生成
npm run migrate -- up                          # 未適用のマイグレーションを開発用DBに適用
npm run migrate -- down                        # 直近1件を取り消す
```

適用済みのマイグレーションはDBの`pgmigrations`テーブルに記録される。テスト用DBへは`npm test`実行時に自動で適用されるため、手動での適用は不要。

## テスト

`backend`の統合テストは、テスト用PostgreSQL（`docker-compose.yml`の`postgres-test`、ポート5433）に対して実HTTPリクエストを発行する。テスト実行前にマイグレーションが自動適用される。

```sh
docker compose up -d postgres-test
cd backend && npm test
```
