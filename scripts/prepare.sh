#!/bin/bash
set -Eeuo pipefail

COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"

cd "${COZE_WORKSPACE_PATH}"

echo "Installing dependencies..."
pnpm install --prefer-frozen-lockfile --prefer-offline --loglevel debug --reporter=append-only

# 检测关键包是否损坏（pnpm --prefer-offline 可能使用损坏的缓存）
if [ -d "node_modules" ] && [ ! -f "node_modules/next/dist/bin/next" ]; then
  echo "Detected corrupted 'next' package, forcing reinstall..."
  rm -rf node_modules .next
  pnpm install --force
fi
