#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo '请用 root 运行。'; exit 1; fi
if [[ -x /usr/local/bin/intello-node ]] && /usr/local/bin/intello-node -e 'process.exit(Number(process.versions.node.split(".")[0])===24?0:1)'; then
    echo 'intellO Node.js 24 已安装。'; exit 0
fi
case "$(uname -m)" in x86_64) node_arch=x64;; aarch64) node_arch=arm64;; *) echo '暂不支持此服务器架构'; exit 1;; esac
node_stage=$(mktemp -d)
trap 'rm -rf "$node_stage"' EXIT
curl --connect-timeout 15 --max-time 300 --fail --silent --show-error https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt -o "$node_stage/SHASUMS256.txt"
node_filename=$(awk -v arch="$node_arch" '$2 ~ ("^node-v24\\.[0-9]+\\.[0-9]+-linux-" arch "\\.tar\\.xz$") {print $2;exit}' "$node_stage/SHASUMS256.txt")
[[ -n "$node_filename" ]] || { echo '未找到官方 Node.js 24 安装包'; exit 1; }
curl --connect-timeout 15 --max-time 900 --fail --silent --show-error "https://nodejs.org/dist/latest-v24.x/$node_filename" -o "$node_stage/$node_filename"
(cd "$node_stage" && sha256sum --check --ignore-missing SHASUMS256.txt)
install -d -m 755 /opt/intello-runtime
tar -xJf "$node_stage/$node_filename" -C /opt/intello-runtime
node_directory=${node_filename%.tar.xz}
ln -sfn "/opt/intello-runtime/$node_directory/bin/node" /usr/local/bin/intello-node
/usr/local/bin/intello-node --version
