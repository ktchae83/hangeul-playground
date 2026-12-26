#!/usr/bin/env bash
# spec.md 변경 가드 (CI용)
# 사용법: scripts/spec-guard.sh <base-sha> [head-sha]
# base..head 범위에서 기존 spec.md를 수정·삭제·이름변경한 커밋은
# 커밋 메시지에 [spec-approved] 표식이 있어야 통과한다. (최초 추가는 허용)
set -euo pipefail

BASE="${1:-}"
HEAD="${2:-HEAD}"
ZERO_SHA="0000000000000000000000000000000000000000"

if [ -z "${BASE}" ] || [ "${BASE}" = "${ZERO_SHA}" ] || ! git cat-file -e "${BASE}^{commit}" 2>/dev/null; then
  BASE="$(git rev-parse --verify --quiet "${HEAD}~1" || true)"
fi

if [ -z "${BASE}" ]; then
  echo "[spec-guard] 비교 기준 커밋이 없어 검사를 건너뜁니다."
  exit 0
fi

violations=0
for commit in $(git rev-list --no-merges "${BASE}..${HEAD}"); do
  if git diff-tree --no-commit-id --name-only -r -M --diff-filter=MDR "${commit}" -- spec.md | grep -qx "spec.md"; then
    if git log -1 --format=%B "${commit}" | grep -qF "[spec-approved]"; then
      echo "[spec-guard] 승인된 spec.md 변경: $(git log -1 --format='%h %s' "${commit}")"
    else
      echo "[spec-guard] ERROR: 승인 표식 없는 spec.md 변경: $(git log -1 --format='%h %s' "${commit}")" >&2
      violations=1
    fi
  fi
done

if [ "${violations}" -ne 0 ]; then
  echo "[spec-guard] spec.md는 사용자의 명시적 요청이 있을 때만 수정하며, 커밋 메시지에 [spec-approved]를 포함해야 합니다." >&2
  exit 1
fi

echo "[spec-guard] OK (${BASE:0:7}..$(git rev-parse --short "${HEAD}"))"
