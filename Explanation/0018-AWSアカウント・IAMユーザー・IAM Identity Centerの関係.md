# AWSアカウント・IAMユーザー・IAM Identity Centerの関係

## 「アカウント」は入れ物、「ユーザー」は人

一般的なWebサービスでは、「アカウント」はログインする人そのものを指す。AWSでは意味が違い、次の2つをはっきり区別する。

| 用語 | 意味 | 識別子 |
|---|---|---|
| **AWSアカウント** | リソース（ECS、RDS、VPCなど）と請求をまとめる**入れ物** | 12桁の番号（例：`123456789012`） |
| **ユーザー（ID）** | その入れ物を操作する**人** | 種類によって異なる（後述） |

たとえば「Identity Centerでアカウントを作った」と言いたくなる場面がある。しかし実際に作ったのは、AWSの用語では「Identity Centerの**ユーザー**」である。AWSアカウントは最初に1つ作ったきりで、増えてはいない。この言葉のずれが、以下で説明する仕組みを分かりにくくする原因になる。

## 1つのAWSアカウントに入れる「人」は3種類ある

```
AWSアカウント（入れ物）
│
├─ ルートユーザー             … アカウントを作ったときのメールアドレス。何でもできる
│
├─ IAMユーザー                 … アカウントの「中」に直接作る人。長期のパスワードとアクセスキーを持つ
│
└─ Identity Centerのユーザー   … アカウントの「外」で管理される人。ロールを一時的に借りて入ってくる
```

### ルートユーザー

- AWSアカウントを作ったときのメールアドレスとパスワードでサインインする。サインイン画面で「ルートユーザー」を選ぶ。
- 権限は無制限で、ポリシーで制限することもできない。解約や請求の設定といった、ルートユーザーにしかできない操作もある。
- `aws iam list-users`の結果には**出てこない**。IAMユーザーではないからである。
- 普段は使わない**非常口**として扱い、MFAを必ず設定する。アクセスキーは作らない。

### IAMユーザー

- AWSアカウントの中のIAMに直接作る利用者である。サインイン画面で「IAMユーザー」を選び、アカウントID、ユーザー名、パスワードを入力して入る。
- 認証情報が**長期**であることが最大の特徴である。コンソール用のパスワードとCLI用のアクセスキーは、自分で無効化するまでずっと有効なままになる。
- 人をAWSアカウントごとに作る必要がある。AWSアカウントが3つあれば、同じ人を3回作ることになる。

### Identity Centerのユーザー

- AWSアカウントの**外**にある、Identity Centerのディレクトリに登録される。
- IAMユーザーと同じ名前を付けても、両者は**まったく別の人**である。パスワードもMFAも別々で、片方を削除しても、もう片方には影響しない。

## IAM Identity Centerは何をする機能か

IAM Identity Centerは、**「人の管理」と「どのAWSアカウントに、どの権限で入ってよいか」を、AWSアカウントの外で一元管理する**機能である。

```
人 ──(サインイン + MFA)──→ IAM Identity Center
                               │  割り当て：「ユーザー × AWSアカウント × 権限セット」
                               ▼
                         AWSアカウントの中に自動で作られたIAMロールを、一時的に借りる
                               │
                               ▼
                         一時的な認証情報（セッション時間で失効）
```

この仕組みは、次の3つの要素でできている。

1. **ユーザー**：Identity Centerに1人分だけ作る。AWSアカウントがいくつあっても、1人分でよい。
2. **権限セット**：「このロールではこの操作ができる」という権限のテンプレートである。例：`AdministratorAccess`、`ReadOnlyAccess`。
3. **割り当て**：「このユーザーは、このAWSアカウントに、この権限セットで入ってよい」という組み合わせである。

割り当てを行うと、Identity Centerは対象のAWSアカウントの中に`AWSReservedSSO_<権限セット名>_<ランダムな文字列>`という名前の**IAMロール**を自動で作る。サインインした人は、このロールを**一時的に借りる（AssumeRole）**ことで、AWSアカウントを操作する。

AWSアカウント側から見ると、そこにいるのは「人（IAMユーザー）」ではなく「ロールを借りた誰か」になる。

### 誰として認証されているかは、ARNを見れば分かる

`aws sts get-caller-identity`は、「今、誰として認証されているか」を返すコマンドである。ARNの形を見ると、どの方式でAWSアカウントに入っているかが分かる。

```
# IAMユーザーの長期アクセスキーで入っている場合
arn:aws:iam::123456789012:user/taro

# Identity Center経由で入っている場合
arn:aws:sts::123456789012:assumed-role/AWSReservedSSO_AdministratorAccess_xxxxxxxx/taro
                          └ 借りている ┘ └──── Identity Centerが作ったロール ────┘ └ 借りている人
```

後者は、「Identity Centerのユーザー`taro`が、管理者用のロールを借りている」状態を表している。末尾の`taro`はIdentity Centerのユーザー名である。

### なぜAWS Organizationsも一緒に有効になるのか

Identity Centerは本来、**複数のAWSアカウントへの入場をまとめて管理する**ための機能である。そのため、AWSアカウントの束であるAWS Organizationsを前提にしている。

組織インスタンスとして有効化すると、Organizationsも自動で作られ、今のAWSアカウントがその管理アカウントになる。この時点ではAWSアカウントが1つだけの組織だが、将来「学習用」と「本番用」のようにAWSアカウントを分けたくなったときも、同じユーザーで両方に入れる。

### リージョンは1つ選んで固定する

Identity Centerは、有効化したリージョンに固定される。後から変えるのは大変なので、有効化する前にリージョンを決めておく。

複数のリージョンへの複製（マルチリージョン）もできる。ただし、カスタマー管理のマルチリージョンKMSキーが必要になる。プライマリリージョンが障害で止まってもサインインを続けたい、という組織向けの機能である。

## 長期の認証情報から、一時的な認証情報へ

IAMユーザーの方式とIdentity Centerの方式の一番大きな違いは、**認証情報の寿命**である。

| | IAMユーザーのアクセスキー | Identity Center |
|---|---|---|
| 有効期間 | 自分で消すまで、ずっと有効 | セッション時間（例：8時間）で自動的に失効 |
| 漏れたとき | 気づいて無効化するまで、悪用され続ける | 最長でもセッション時間が過ぎれば使えなくなる |
| MFA | CLIのアクセスキーだけで操作でき、MFAを通らない | サインインのたびにMFAを通る |
| 保存場所 | `~/.aws/credentials`に平文で保存される | `~/.aws/sso/cache`に一時的なトークンが保存される |

このため、日常の作業はIdentity Centerで行い、長期のアクセスキーを持たないのが、今のAWSでの推奨のやり方である。

## このプロジェクトではどうなっているか

### 認証の構成

Issue #12（AWSにECR/ECS＋RDSの環境を構築する）に着手する前に、認証の構成を次のように整理した。

| 用途 | 使う入口 | 認証情報 |
|---|---|---|
| 日常の作業（CLI、Terraform、コンソール） | Identity Centerのユーザー（CLIでは`bike-admin`プロファイル） | 一時的（8時間） |
| 非常時（Identity Centerが使えない、請求の操作など） | ルートユーザー（MFA付き） | 普段は使わない |
| IAMユーザー | **削除済み** | 長期の認証情報を持たない |

### CLIの設定

CLIの設定は`~/.aws/config`にある。`aws configure sso`を実行すると、次の2つのセクションが作られる。

```ini
[profile bike-admin]
sso_session = <セッション名>
sso_account_id = <12桁のAWSアカウントID>
sso_role_name = AdministratorAccess      # ← 権限セットの名前
region = ap-northeast-1

[sso-session <セッション名>]
sso_start_url = https://d-xxxxxxxxxx.awsapps.com/start   # ← AWSアクセスポータルのURL
sso_region = ap-northeast-1
sso_registration_scopes = sso:account:access
```

この2つのセクションは、次のように役割を分けている。

- **`sso-session`**：「どのIdentity Centerにサインインするか」を表す。
- **`profile`**：「サインインしたあと、どのAWSアカウントにどの権限セットで入るか」を表す。

`sso_registration_scopes`の`sso:account:access`は、「割り当てられたAWSアカウントとロールへのアクセスに、このトークンを使ってよい」という意味である。AWSアカウントにロールで入るだけなら、このデフォルトのままでよい。

### `config`には「誰が」が書かれていない

`~/.aws/config`をよく見ると、Identity Centerの**ユーザー名がどこにも書かれていない**ことに気づく。`sso-session`の名前はユーザーとは無関係で、`aws configure sso`のときに付けたただのラベルにすぎない。

`config`に書かれているのは、次の3つだけである。

- どのIdentity Centerにログインするか（`sso_start_url`）
- どのAWSアカウントに入るか（`sso_account_id`）
- どの権限セットで入るか（`sso_role_name`）

つまり、「どこへ、何として入るか」という**行き先のメモ**であって、身分証ではない。

では、プロファイルと「誰か」はどうやってつながっているのか。答えは、**ログインしたときに発行されたトークン**である。

#### 「誰が」は、ブラウザでサインインしたときに決まる

`aws configure sso`や`aws sso login`を実行すると、次の流れでログインが進む（デバイスコード方式の場合）。

```
① CLI           : 「この端末からログインしたい」とIdentity Centerに申請し、確認コードを表示する
② 人            : ブラウザでアクセスポータルを開き、ユーザー名＋パスワード＋MFAでサインインして、コードを承認する
③ Identity Center: 承認したのが誰かを知ったうえで、CLIにアクセストークンを発行する
④ CLI           : トークンを ~/.aws/sso/cache/ に保存する
```

ここで重要なのは、**CLIがユーザー名もパスワードも一度も受け取っていない**ことである。それらを入力したのはブラウザ側で、CLIが受け取るのは「このユーザーとして承認済み」という意味を**内部に持った**トークンだけである。

#### トークンのキャッシュファイル

トークンは、`~/.aws/sso/cache/`にJSONで保存される。中身は次のようになっている（値は伏せている）。

```
~/.aws/sso/cache/<SHA-1ハッシュ>.json
  startUrl:     https://d-xxxxxxxxxx.awsapps.com/start
  region:       ap-northeast-1
  accessToken:  <約230文字>   ← 「このユーザーとしてログイン済み」の証明。有効期間は短い（1時間程度）
  expiresAt:    <accessTokenの期限>
  refreshToken: <約230文字>   ← accessTokenの期限が切れたら、これで更新する（セッション時間の上限まで）
  clientId / clientSecret     ← このCLIを「登録済みのクライアント」として識別する情報（90日程度有効）
```

ファイル名は、`config`の**セッション名のSHA-1ハッシュ**になっている。たとえばセッション名が`my-sso`なら、次のように計算できる。

```sh
$ printf '%s' my-sso | sha1sum
0ad374308c5a4e22f723adf10145eafad7c4031c
```

`sso_session = my-sso`と書かれたプロファイルを使うと、CLIは`~/.aws/sso/cache/0ad374308c5a4e22f723adf10145eafad7c4031c.json`を読み、その中のトークンを使う。**`config`のセッション名 → キャッシュファイル名 → トークン → ユーザー**という経路で、プロファイルと「誰か」がつながっている。

#### コマンドを実行するたびに起きていること

```
aws sts get-caller-identity
  │
  ├─ ~/.aws/config から    : アカウントID / 権限セット名 / セッション名
  ├─ ~/.aws/sso/cache から : そのセッションのアクセストークン
  │
  ▼
Identity Centerに「このトークンの人に、このアカウント・このロールの一時的な認証情報をください」と依頼する（GetRoleCredentials）
  │   Identity Centerは、トークンの持ち主を確かめ、その人にこの割り当てがあるかを確認する
  ▼
一時的な AccessKeyId / SecretAccessKey / SessionToken を受け取り、~/.aws/cli/cache/ に保存する（期限はセッション時間まで）
  │
  ▼
その認証情報でAWSのAPIを呼ぶ → ARN: assumed-role/AWSReservedSSO_<権限セット名>_xxxx/<ユーザー名>
```

ARNの末尾にユーザー名が出てくるのは、Identity Centerがロールを貸し出すときに、トークンの持ち主の名前を**セッション名として付ける**からである。`config`のどこにも書いていないユーザー名がARNに現れるのは、このためである。

#### この設計で得られること

- **ユーザーを切り替えるとき**：`config`を変える必要がない。ブラウザで別のユーザーとしてサインインし直せば、同じプロファイルのまま「誰か」だけが変わる。
- **`config`が漏れたとき**：分かるのは行き先だけで、中に秘密情報はない。
- **秘密情報の置き場所**：`~/.aws/sso/cache/`と`~/.aws/cli/cache/`に分かれていて、どちらも**期限付き**である。`aws sso logout`を実行すれば、すぐに無効化される。

長期のアクセスキーの方式では、`~/.aws/credentials`に**期限のない秘密キーそのもの**を書いていた。それと比べると、守るべきものの寿命が大きく短くなっている。

### 毎日の作業の流れ

`~/.bashrc`で`AWS_PROFILE=bike-admin`を設定しておくと、`aws`コマンドもTerraformも、`--profile`を付けなくてもこのプロファイルを使う。作業の流れは次のようになる。

```sh
aws sso login --use-device-code   # 作業を始めるとき（8時間ごと）。WSLではブラウザが開かないことがあるのでデバイスコード方式にする
aws sts get-caller-identity       # assumed-role/AWSReservedSSO_... になっていれば OK
terraform -chdir=infra apply      # Terraform も同じ認証情報を使う
```

セッションが切れると、`aws`コマンドもTerraformも、トークンの期限切れのエラーで失敗する。そのときは、`aws sso login`をもう一度実行すればよい。

## CLIで現状を調べるコマンド

上の構成にたどり着くまでには、「今どの認証情報が使われていて、どんな人がいて、それぞれ何を持っているか」をCLIで1つずつ確かめた。コンソールの画面をあちこち開くより、コマンドの出力の方が見落としが少なく、結果をそのまま比べられる。

以下は、調べた順に並べたコマンドである。どれも**読み取り専用**で、実行してもAWS上の状態は変わらない（`list-`、`get-`、`describe-`で始まるAPIは参照だけを行う）。

### 1. 手元のCLIは、誰として何を使っているか

```sh
aws sts get-caller-identity      # 今、誰として認証されているか（ARNで方式が分かる）
aws configure list               # 認証情報とリージョンを、どこから読み込んでいるか
aws configure get region         # 既定のリージョン
grep -n '^\[' ~/.aws/config      # 定義されているプロファイルの一覧
ls ~/.aws/sso/cache              # SSOのトークンのキャッシュ（SSOでログインしたことがあればファイルがある）
```

`aws configure list`は、値そのものではなく、値の**出どころ**を表示する。

```
NAME       : VALUE                : TYPE                    : LOCATION
access_key : ****************XXXX : shared-credentials-file :
region     : ap-northeast-1       : config-file             : ~/.aws/config
```

`TYPE`が`shared-credentials-file`なら、`~/.aws/credentials`に保存された長期のアクセスキーが使われている。調べ始めた時点では、このプロジェクトのCLIもこの状態だった。`sso`になっていれば、SSOの一時的な認証情報が使われている。

`~/.aws/credentials`の中身を確認したいときは、秘密の値を画面に出さないように、値をマスクして表示する。

```sh
sed 's/=.*/= ****/' ~/.aws/credentials                                    # セクション名だけ見る
aws configure get aws_access_key_id --profile default | tail -c 5         # アクセスキーIDの末尾4文字だけ見る
```

この確認で、`[default]`と`[vscode]`（AWS Toolkit for VS Codeが作ったもの）の2つのプロファイルに、**同じ長期キー**が入っていることが分かった。キーの末尾4文字は、次のIAM側の調査で、どのユーザーのキーかを突き合わせるのに使う。

### 2. AWSアカウント全体の状態

```sh
aws iam get-account-summary \
  --query 'SummaryMap.{RootMFA:AccountMFAEnabled,RootAccessKeys:AccountAccessKeysPresent}'
```

`get-account-summary`はIAMの使用状況の集計を返すが、その中にルートユーザーの状態も含まれている。

| キー | 意味 | 望ましい値 |
|---|---|---|
| `AccountMFAEnabled` | ルートユーザーにMFAが設定されているか | `1` |
| `AccountAccessKeysPresent` | ルートユーザーにアクセスキーがあるか | `0` |

ルートユーザーは`list-users`に出てこないので、状態を確かめるにはこのコマンドを使う。今回は最初`AccountMFAEnabled: 0`で、ルートユーザーにMFAが設定されていないことが分かり、IAMユーザーを削除する前にMFAを設定した。

```sh
aws organizations describe-organization   # Organizationsを使っているか
aws sso-admin list-instances              # Identity Centerのインスタンスがあるか
```

Identity Centerを有効化する前は、`describe-organization`が`AWSOrganizationsNotInUseException`を返し、`list-instances`は空だった。どちらもまだ使っていない状態から始めたことが、ここで確認できる。

### 3. IAMユーザーを1人ずつ調べる

```sh
aws iam list-users                                         # IAMユーザーの一覧（ルートユーザーは出ない）
```

一覧に出てきたユーザーごとに、次のコマンドで「何の権限を持ち、どんな認証情報を持っているか」を調べる。

```sh
U=<ユーザー名>
aws iam list-attached-user-policies --user-name $U        # ユーザーに直接付いている管理ポリシー（AdministratorAccessなど）
aws iam list-user-policies          --user-name $U        # ユーザーに埋め込まれたインラインポリシー
aws iam list-groups-for-user        --user-name $U        # 所属グループ（グループ経由で付く権限もあるため）
aws iam list-mfa-devices            --user-name $U        # MFAデバイス
aws iam list-access-keys            --user-name $U        # アクセスキーのID・状態（Active/Inactive）・作成日
aws iam get-access-key-last-used    --access-key-id <キーID>   # そのキーが最後に使われた日時とサービス
aws iam get-login-profile           --user-name $U        # コンソール用パスワードがあるか（なければNoSuchEntityエラー）
```

ユーザーの権限は「直接付けた管理ポリシー」「インラインポリシー」「グループ経由のポリシー」の3つの経路から来る。そのため、権限を確かめるには上の3つの`list-`を**すべて**見る必要がある。

今回の調査では、次のことが分かった。

| 分かったこと | 根拠にしたコマンド |
|---|---|
| CLIの長期キーは、`AdministratorAccess`を直接付けたIAMユーザーのもの | `list-access-keys`の末尾4文字と`~/.aws/credentials`のキーの一致、`list-attached-user-policies` |
| そのキーは16か月前に作られ、ずっと使われていた | `list-access-keys`の作成日 |
| MFAは登録されているが、CLIはキーだけで管理者として操作できる | `list-mfa-devices` |
| もう1人のIAMユーザーは、作ってから一度もキーを使っていない | `get-access-key-last-used`が`N/A` |

### 4. Identity Center側を調べる

Identity Centerのユーザーは、IAMではなくIdentity Centerのディレクトリ（Identity Store）にいる。そのため、`aws iam list-users`には出てこない。調べるには別のコマンドを使う。

```sh
# インスタンスのARNと、ユーザーが登録されているIdentity StoreのIDを取得する
read IA IS < <(aws sso-admin list-instances --query 'Instances[0].[InstanceArn,IdentityStoreId]' --output text)

aws identitystore list-users --identity-store-id $IS             # Identity Centerのユーザー一覧
aws sso-admin list-permission-sets --instance-arn $IA            # 権限セットの一覧（ARN）
aws sso-admin describe-permission-set --instance-arn $IA \
  --permission-set-arn <権限セットのARN>                           # 権限セットの名前とセッション時間（PT8H = 8時間）
aws sso-admin list-account-assignments --instance-arn $IA \
  --account-id <AWSアカウントID> --permission-set-arn <権限セットのARN>   # 割り当て（どのユーザー/グループが入れるか）
```

ここまでの3つの要素（ユーザー・権限セット・割り当て）が、それぞれ別のコマンドで確かめられる。`describe-permission-set`のセッション時間はISO 8601の期間表記で、`PT8H`は「8時間」を意味する。

割り当ての結果として、AWSアカウントの中に作られたIAMロールは、次のコマンドで見られる。

```sh
aws iam list-roles --path-prefix /aws-reserved/sso.amazonaws.com/ --query 'Roles[].RoleName'
```

Identity Centerが作るロールは、`/aws-reserved/sso.amazonaws.com/`という特別なパスの下に置かれる。このロールは、Identity Centerが管理しているので、手で編集したり削除したりしない。

### 5. 変更したあとに確かめる

古いキーを消すときは、いきなり削除せず、**無効化 → 確認 → 削除**の順に進めた。無効化なら`update-access-key --status Active`で元に戻せるが、削除は戻せないからである。

```sh
aws iam update-access-key --user-name <ユーザー名> --access-key-id <キーID> --status Inactive   # 無効化（戻せる）

AWS_PROFILE=default aws sts get-caller-identity   # 古いキー → InvalidClientTokenId で拒否されることを確認
aws sts get-caller-identity                       # SSO    → assumed-role/AWSReservedSSO_... で通ることを確認

aws iam delete-access-key --user-name <ユーザー名> --access-key-id <キーID>                    # 削除（戻せない）
```

IAMユーザーそのものを消す`aws iam delete-user`は、ユーザーに何かが残っていると`DeleteConflict`エラーで失敗する。そのため、先に次のものを外しておく。

1. コンソール用パスワード：`delete-login-profile`
2. MFAデバイス：`deactivate-mfa-device`のあと、`delete-virtual-mfa-device`
3. アクセスキー：`delete-access-key`
4. ポリシー：`detach-user-policy`（インラインポリシーがあれば`delete-user-policy`）
5. グループ：`remove-user-from-group`

最後に、`aws iam list-users`の結果が空になっていることと、`aws sts get-caller-identity`がSSOで通ることを確かめて完了とした。
