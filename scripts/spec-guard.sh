#!/usr/bin/env bash
# spec.md 및 CI·가드 파이프라인 변경 가드 (CI용)
# 사용법: scripts/spec-guard.sh <base-sha> [head-sha]
# base..head 범위에서:
# - 기존 spec.md 수정·삭제·이름변경(MDR) 커밋은 [spec-approved] 표식 필수 (최초 추가 허용)
# - .github/workflows/* 변경(ACMRD) 및 가드 스크립트 수정·삭제·이름변경(MDR) 커밋은 [ci-approved] 표식 필수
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
  msg="$(git log -1 --format=%B "${commit}")"
  short_title="$(git log -1 --format='%h %s' "${commit}")"

  if git diff-tree --no-commit-id --name-only -r -M --diff-filter=MDR "${commit}" -- spec.md | grep -qx "spec.md"; then
    if printf '%s\n' "${msg}" | grep -qF "[spec-approved]"; then
      echo "[spec-guard] 승인된 spec.md 변경: ${short_title}"
    else
      echo "[spec-guard] ERROR: 승인 표식([spec-approved]) 없는 spec.md 변경: ${short_title}" >&2
      violations=1
    fi
  fi

  ci_changed=0
  if git diff-tree --no-commit-id --name-only -r -M --diff-filter=ACMRD "${commit}" -- .github/workflows | grep -Eq '^\.github/workflows/'; then
    ci_changed=1
  fi
  if git diff-tree --no-commit-id --name-only -r -M --diff-filter=MDR "${commit}" -- scripts/spec-guard.sh .githooks/commit-msg | grep -Eq '^(scripts/spec-guard\.sh|\.githooks/commit-msg)$'; then
    ci_changed=1
  fi

  if [ "${ci_changed}" -eq 1 ]; then
    if printf '%s\n' "${msg}" | grep -qF "[ci-approved]"; then
      echo "[spec-guard] 승인된 CI·가드 파이프라인 변경: ${short_title}"
    else
      echo "[spec-guard] ERROR: 승인 표식([ci-approved]) 없는 CI 워크플로우·가드 변경: ${short_title}" >&2
      violations=1
    fi
  fi
done

if [ "${violations}" -ne 0 ]; then
  echo "[spec-guard] 승인 없는 보호 파일 변경이 감지되었습니다 (spec.md -> [spec-approved], CI/가드 -> [ci-approved])." >&2
  exit 1
fi

echo "[spec-guard] OK (${BASE:0:7}..$(git rev-parse --short "${HEAD}"))"
