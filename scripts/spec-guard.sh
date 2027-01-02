#!/usr/bin/env bash
# spec.md 및 CI·가드 파이프라인 변경 가드 (CI용)
# 사용법: scripts/spec-guard.sh <base-sha> [head-sha]
# base..head 범위에서:
# - 기존 spec.md 수정·삭제·이름변경·타입변경(MDRT) 커밋은 [spec-approved] 표식 필수 (최초 추가 허용)
# - .github/workflows/* 변경(ACMRDT) 및 가드 스크립트 수정·삭제·이름변경·타입변경(MDRT) 커밋은 [ci-approved] 표식 필수
# - 머지 커밋(evil merge) 및 범위 전체 diff(BASE..HEAD) 교차 검증 포함, SHA-1/SHA-256 저장소 모두 지원
set -euo pipefail

BASE="${1:-}"
HEAD="${2:-HEAD}"

if [ -z "${BASE}" ] || [[ "${BASE}" =~ ^0+$ ]] || ! git cat-file -e "${BASE}^{commit}" 2>/dev/null; then
  BASE="$(git rev-parse --verify --quiet "${HEAD}~1" || true)"
fi

if [ -z "${BASE}" ]; then
  echo "[spec-guard] 비교 기준 커밋이 없어 검사를 건너뜁니다."
  exit 0
fi

merge_touches_existing_path() {
  local commit="$1"
  shift
  # --cc --raw: 모든 부모와 다른 파일만 출력. 상태 문자열이 전부 'A'가 아니면(기존 파일 수정/삭제/타입변경) 탐지.
  git diff-tree --cc --raw --no-commit-id -r --no-renames "${commit}" -- "$@" \
    | awk -F'\t' '{ n = split($1, a, " "); status = a[n]; if (status !~ /^A+$/) print $2 }'
}

merge_touches_any_path() {
  local commit="$1"
  shift
  git diff-tree --cc --raw --no-commit-id -r --no-renames "${commit}" -- "$@" \
    | awk -F'\t' 'NF >= 2 { print $2 }'
}

violations=0
approved_spec_commits=0
approved_ci_commits=0

while IFS= read -r commit; do
  [ -z "${commit}" ] && continue
  msg="$(git log -1 --format=%B "${commit}")"
  short_title="$(git log -1 --format='%h %s' "${commit}")"

  read -r -a rev_parts <<< "$(git rev-list --parents -n 1 "${commit}")"
  is_merge=0
  if [ "${#rev_parts[@]}" -gt 2 ]; then
    is_merge=1
  fi

  spec_changed=0
  ci_changed=0

  if [ "${is_merge}" -eq 0 ]; then
    if git diff-tree --no-commit-id --name-only -r --no-renames --diff-filter=MDRT "${commit}" -- spec.md | grep -qx "spec.md"; then
      spec_changed=1
    fi
    if git diff-tree --no-commit-id --name-only -r --no-renames --diff-filter=ACMRDT "${commit}" -- .github/workflows | grep -Eq '^\.github/workflows/'; then
      ci_changed=1
    fi
    if git diff-tree --no-commit-id --name-only -r --no-renames --diff-filter=MDRT "${commit}" -- scripts/spec-guard.sh .githooks/commit-msg | grep -Eq '^(scripts/spec-guard\.sh|\.githooks/commit-msg)$'; then
      ci_changed=1
    fi
  else
    if merge_touches_existing_path "${commit}" spec.md | grep -qx "spec.md"; then
      spec_changed=1
    fi
    if merge_touches_any_path "${commit}" .github/workflows | grep -Eq '^\.github/workflows/'; then
      ci_changed=1
    fi
    if merge_touches_existing_path "${commit}" scripts/spec-guard.sh .githooks/commit-msg | grep -Eq '^(scripts/spec-guard\.sh|\.githooks/commit-msg)$'; then
      ci_changed=1
    fi
  fi

  if [ "${spec_changed}" -eq 1 ]; then
    if printf '%s\n' "${msg}" | grep -qF "[spec-approved]"; then
      echo "[spec-guard] 승인된 spec.md 변경: ${short_title}"
      approved_spec_commits=1
    else
      echo "[spec-guard] ERROR: 승인 표식([spec-approved]) 없는 spec.md 변경: ${short_title}" >&2
      violations=1
    fi
  fi

  if [ "${ci_changed}" -eq 1 ]; then
    if printf '%s\n' "${msg}" | grep -qF "[ci-approved]"; then
      echo "[spec-guard] 승인된 CI·가드 파이프라인 변경: ${short_title}"
      approved_ci_commits=1
    else
      echo "[spec-guard] ERROR: 승인 표식([ci-approved]) 없는 CI 워크플로우·가드 변경: ${short_title}" >&2
      violations=1
    fi
  fi
done < <(git rev-list "${BASE}..${HEAD}")

# 범위 전체 diff 교차 검증 (과거 부모 버전 선택으로 되돌리는 머지 등 우회 차단)
if git diff --no-renames --name-only --diff-filter=MDRT "${BASE}" "${HEAD}" -- spec.md | grep -qx "spec.md"; then
  if [ "${approved_spec_commits}" -eq 0 ]; then
    echo "[spec-guard] ERROR: ${BASE:0:7}..$(git rev-parse --short "${HEAD}") 범위에 spec.md 변경이 있으나 승인 표식([spec-approved]) 커밋이 없습니다." >&2
    violations=1
  fi
fi

range_ci_changed=0
if git diff --no-renames --name-only --diff-filter=ACMRDT "${BASE}" "${HEAD}" -- .github/workflows | grep -Eq '^\.github/workflows/'; then
  range_ci_changed=1
fi
if git diff --no-renames --name-only --diff-filter=MDRT "${BASE}" "${HEAD}" -- scripts/spec-guard.sh .githooks/commit-msg | grep -Eq '^(scripts/spec-guard\.sh|\.githooks/commit-msg)$'; then
  range_ci_changed=1
fi
if [ "${range_ci_changed}" -eq 1 ] && [ "${approved_ci_commits}" -eq 0 ]; then
  echo "[spec-guard] ERROR: ${BASE:0:7}..$(git rev-parse --short "${HEAD}") 범위에 CI·가드 변경이 있으나 승인 표식([ci-approved]) 커밋이 없습니다." >&2
  violations=1
fi

if [ "${violations}" -ne 0 ]; then
  echo "[spec-guard] 승인 없는 보호 파일 변경이 감지되었습니다 (spec.md -> [spec-approved], CI/가드 -> [ci-approved])." >&2
  exit 1
fi

echo "[spec-guard] OK (${BASE:0:7}..$(git rev-parse --short "${HEAD}"))"
