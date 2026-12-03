# 📖 my-web-app 開発ガイド ＆ ビルドマニュアル

本プロジェクト（my-web-app）の開発環境構築、日々の開発コマンド、および本番用ビルド手順に関するマニュアルです。

---

## 📁 ディレクトリ構成

プロジェクトの主要な構成は以下の通りです。

my-web-app/
├── src/                  # 開発用ソースコードディレクトリ
│   ├── assets/
│   │   ├── css/          # SCSS / CSS ファイル
│   │   └── js/           # JavaScript ファイル
│   └── **/*.html         # HTML ファイル
├── dist/                 # ビルド出力用ディレクトリ（開発・ビルド時に自動生成）
├── build.js              # 本番ビルド用スクリプト
├── package.json          # 依存パッケージ・スクリプト定義
└── README.md             # 本ドキュメント

---

## 🛠 第1章：開発土台の構築 (初回のみ)

Mac環境にパッケージ管理ツールおよびNode.js環境を整備します。

### 1. Homebrewの導入
ターミナル（Zsh）を開き、以下を実行します。

/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

インストール完了後、画面の指示に従いパスを通します（username は自身のMacの環境名に書き換えてください）。

echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zshrc
source ~/.zshrc

### 2. miseの導入とNode.jsの設置
バージョン管理ツール mise を導入し、Node.js環境を確立します。

brew install mise
echo 'eval "$(mise activate zsh)"' >> ~/.zshrc
source ~/.zshrc

Node.jsの推奨安定版（LTS）をPC全体に有効化します。

mise use --global node@lts
node -v

---

## 📂 第2章：プロジェクトのセットアップ

配布されたプロジェクトフォルダ（my-web-app）をローカルに配置し、必要な依存ライブラリをセットアップします。

### 1. プロジェクトフォルダへの移動
ターミナルを開き、プロジェクトフォルダへ移動します。

cd /path/to/my-web-app

※ヒント: cd （末尾に半角スペース）と入力したあと、Finderからプロジェクトフォルダをターミナル上にドラッグ＆ドロップすると自動でパスが入ります。

### 2. 依存パッケージの一括インストール
package.json に記載された開発ツール（esbuild, sass, browser-sync等）をインストールします。

npm install

※ 完了後、フォルダ内に node_modules フォルダが生成されれば準備完了です。

---

## 🚀 第3章：日々の開発ワークフロー

### 1. ローカル開発サーバーの起動（ファイル監視）
開発作業を始める際は、以下のコマンドを実行します。

npm run dev

実行すると以下の処理が自動並列スタートします：

・dev:server  : dist フォルダを基点に BrowserSync サーバーが起動し、自動でブラウザが開きます。
・watch:css   : src/assets/css 内の Sass (.scss) を監視し、圧縮コンパイルして dist へ出力します。
・watch:js    : src/assets/js 内の JavaScript を esbuild で監視し、ミニファイ出力します。
・watch:html  : src 内の .html ファイル変更時に軽量化（コメント・不要スペース除去）して dist へ出力します。

※ホットリロード: src 内のファイルを編集して保存すると、ブラウザが自動的にリロードされて変更内容が即座に反映されます。

---

## 📦 第4章：本番用ビルド（手動納品データの生成）

納品用・テスト用に成果物（dist）を一括作成する場合は、独自ビルドスクリプトを実行します。

npm run build

画像などのアセットURLは相対パスで出力されるため、`dist`一式をドメイン直下以外のディレクトリに配置しても参照できます。

### build.js が自動で行う処理
1. 既存の dist フォルダを完全にクリア（削除）して再作成します。
2. Sassのパーシャルファイル（_header.scss など頭に _ がつくファイル）を自動検知してスキップします。
3. すべての HTML, JS, CSS を軽量化（ミニファイ）処理し、画像等のその他アセットもまとめて dist へコピー書き出しします。

---

## ❓ トラブルシューティング

Q1. npm run dev を実行してもブラウザでエラーになる・表示が崩れる
原因: 初回起動時に dist ディレクトリが正しく生成されていない可能性があります。
対処法: 一度 Ctrl + C で処理を止め、npm run build を実行して dist を生成してから、再度 npm run dev をお試しください。

Q2. 共有フォルダを上書きしたら npm コマンドが動かなくなった
原因: 他環境の node_modules や古いファイルが混ざって競合している可能性があります。
対処法: フォルダ内の node_modules フォルダを一度ゴミ箱に捨ててから、再度 npm install を実行してください。
