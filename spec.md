# `hangeul-playground` 시스템 기준 명세서 (`spec.md`)

> **[최우선 기준 문서 / 수정 금지 원칙]**
> - 이 파일(`spec.md`)은 `hangeul-playground` 프로젝트의 **가장 중요한 기준 명세(Single Source of Truth)**입니다.
> - 향후 이 프로젝트를 수정·확장·리팩터링할 때는 **반드시 이 문서를 먼저 참조**하여 기존 아키텍처, 학습 단계 계약, UI/UX 원칙, 배포 정책을 준수해야 합니다.
> - **사용자의 명시적인 수정 요청이 없는 한, 이 파일(`spec.md`)은 절대로 수정하지 않습니다.**

---

## 1. 프로젝트 개요 및 기술 스택

- **프로젝트명:** `hangeul-playground` (한글 놀이터 — 유아용 한글 자모 결합 및 크레파스 색칠 학습 웹 앱)
- **핵심 용도:**
  - 자음·모음 타일을 터치해 한글 음절을 실시간으로 조합하고 한국어 발음(TTS + 효과음)을 들으며 학습
  - 조합된 글자 내부에만 칠해지는 크레파스 캔버스(자음/모음 틴트 가이드, 획 중심부 코어 기반 완료 판정, 덜 칠한 획 반짝임 힌트, 폭죽 축하 효과, 대표 낱말 축하 카드 및 다음 글자 자동 이동) 제공
  - 완성한 글자를 모아보고 바로 이동할 수 있는 글자 도감(`StickerBookModal`) 제공
  - 보호자 전용 설정 모달에서 3단계 학습 난이도 전환, 자음 읽기 방식(`이름`/`소리`), 효과음 켜기/끄기 및 소리 진단 제공
- **기술 스택:**
  - React 19, TypeScript 7, Vite 8, Oxlint (`npm run lint`)
  - UI 아이콘: `lucide-react`, 축하 효과: `canvas-confetti`
  - E2E·계약 테스트: `@playwright/test` (`npm run typecheck:e2e`, `npm run test:e2e`)
- **브라우저 호환 타깃 (`vite.config.ts`):**
  - `base: '/hangeul-playground/'` (GitHub Pages 서브패스 배포 필수)
  - `build.target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14']` (구형 아이패드/태블릿 호환 유지)
- **저장소 및 배포:** `git@github.com:ktchae83/hangeul-playground.git` (`main` 푸시 시 GitHub Actions로 `spec-guard` → 린트 → E2E 타입체크 → E2E 테스트 → 빌드 → GitHub Pages 자동 배포)

---

## 2. 디렉터리 및 모듈 구조

```text
hangeul-playground/
├── spec.md                              # [최우선 기준 명세] 임의 수정 금지
├── GEMINI.md                            # 로컬 운영·배포 가이드 (Git 제외)
├── package.json / vite.config.ts        # 패키지·빌드·개발용 TTS 미들웨어 설정
├── playwright.config.ts                 # Playwright E2E 테스트 설정
├── tsconfig.e2e.json                    # E2E 테스트 전용 TypeScript 설정
├── .githooks/commit-msg                 # 로컬 spec.md 무단 수정 차단 훅
├── scripts/spec-guard.sh                # CI spec.md 무단 수정 차단 스크립트
├── .github/workflows/deploy.yml         # CI/CD (spec-guard → oxlint → typecheck:e2e → Playwright E2E → build → Pages)
├── src/
│   ├── App.tsx                          # 메인 보드, 자모 선택, 학습 단계·도감·발음/효과음 상태 관리
│   ├── data/
│   │   ├── hangeul.ts                   # 자음 14자, 모음 10자, 3단계 학습 구성, 크레파스 6종, 유니코드 조합 함수
│   │   └── words.ts                     # 유아 친숙 대표 낱말 및 이모지 매핑 (1단계 20글자 전체 포함)
│   ├── components/
│   │   ├── CombineStage.tsx             # 자음 + 모음 = 완성 글자 시각 합체 바 및 소리 재생
│   │   ├── ColoringCanvas.tsx           # 440px 논리 캔버스, 글자 마스크 클리핑, 획 코어 완료 판정, 힌트·축하 카드
│   │   ├── ParentSettingsModal.tsx      # 어른 설정 모달 (학습 단계, 자음 읽기 방식, 효과음, 소리 테스트)
│   │   └── StickerBookModal.tsx         # 글자 도감 모달 (단계별 완성 진행률, 스티커 목록, 글자 바로 이동)
│   └── utils/sound.ts                   # 효과음(Web Audio) 및 한국어 TTS 재생/진단 유틸리티
└── e2e/
    ├── hangeul.spec.ts                  # 핵심 사용자 시나리오 E2E 테스트
    └── spec-contract.spec.ts            # spec.md 불변 계약 교차 검증 테스트
```

---

## 3. 핵심 도메인 불변 계약

### 3.1 학습 단계 및 영속 상태 (`LEARNING_STAGES`, `src/data/hangeul.ts`, `src/App.tsx`)
- 총 **3단계** (`LearningStageId = 1 | 2 | 3`)를 유지한다.
  - **1단계 (`1단계 · 처음 시작`):** 자음 **5개** (`ㄱ ㄴ ㄷ ㄹ ㅁ`), 모음 **4개** (`ㅏ ㅓ ㅗ ㅜ`)
  - **2단계 (`2단계 · 기본 글자`):** 자음 **10개** (`ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅅ ㅇ ㅈ ㅎ`), 모음 **6개** (`ㅏ ㅓ ㅗ ㅜ ㅡ ㅣ`)
  - **3단계 (`3단계 · 모든 자모`):** 자음 **14개** (`CONSONANTS` 전체), 모음 **10개** (`VOWELS` 전체)
- 현재 선택된 학습 단계는 `localStorage` 키 `hangeul-playground:stage`에 영속 저장하며, 유효하지 않은 값이나 저장 불가 환경에서는 1단계로 안전하게 폴백한다.
- 추가 사용자 상태도 `localStorage`에 영속 저장하며, 파손·저장 불가 환경에서 안전 기본값으로 폴백한다.
  - 완성 글자 도감: `hangeul-playground:completed` (유효한 1글자 문자열 배열, 기본 `[]`)
  - 자음 읽기 방식: `hangeul-playground:consonant-mode` (`'name'` | `'phonetic'`, 기본 `'name'`)
  - 효과음 설정: `hangeul-playground:sfx` (`'true'` | `'false'`, 기본 `true`)
- 단계 하향 전환 시 현재 선택된 자음/모음이 새 단계에 포함되지 않으면 해당 단계의 첫 번째 자음/모음으로 자동 복귀하고 완료 상태를 초기화한다.

### 3.2 한글 조합, 대표 낱말 및 크레파스 팔레트 (`src/data/hangeul.ts`, `src/data/words.ts`)
- `combineHangul(choIndex, jungIndex)`는 유니코드 한글 음절 공식 `0xAC00 + (choIndex * 21 + jungIndex) * 28`을 따른다.
- 크레파스 팔레트(`CRAYON_COLORS`)는 **6종**(빨강, 노랑, 초록, 파랑, 보라, 무지개)을 유지하며 텍스트 라벨 없이 원형 스와치(`aria-label` 필수)로 표시한다.
- 대표 낱말 사전(`SYLLABLE_WORDS`)은 1단계 전체 음절(20글자)을 빠짐없이 포함해야 하며, 등록된 모든 대표 낱말은 해당 음절로 시작해야 한다.

### 3.3 캔버스 색칠, 힌트 및 완료 판정 (`src/components/ColoringCanvas.tsx`)
- 논리 캔버스 크기는 `440 x 440` (`CANVAS_SIZE = 440`, DPR 상한 `2`)을 유지한다.
- 크레파스 스트로크는 글자 마스크(`destination-in`)로 클리핑되어 글자 영역 밖으로 번지지 않아야 한다.
- 완료 판정은 획 중심부(코어) 채움률(`CORE_COMPLETE_THRESHOLD = 80%`)과 모든 획 구간 체크포인트 셀 통과를 동시에 만족해야 하며, 완료 전 진행률 표시는 최대 `99%`로 제한한다.
- 진행률이 `HINT_PROGRESS_THRESHOLD = 65%` 이상이고 미완료 상태에서 `HINT_IDLE_DELAY_MS = 2200`ms 동안 입력이 없으면 가장 덜 칠한 획 셀 위치에 반짝임 힌트를 표시한다.
- 색칠 완료 시 대표 낱말 축하 카드(`.completion-banner`)와 미완료 다음 글자 이동(`다음 글자`)을 제공한다.
- `지우기` / `다시 칠하기` 버튼은 캔버스를 즉시 초기화하고 진행률과 완료 상태를 리셋한다.

### 3.4 터치·접근성 원칙
- 유아의 짧은 터치/미세 드래그에도 즉시 반응하도록 자모 타일·크레파스·합체 블록은 `pointerdown`에서 우선 처리하고, 키보드/스크린리더 접근성을 위해 `click` 폴백과 `aria-pressed` / `aria-label`을 유지한다.
- 보호자 설정 모달(`ParentSettingsModal`)과 글자 도감 모달(`StickerBookModal`)은 모두 `role="dialog"`, `aria-modal="true"`, `Escape` 키 및 배경 클릭 닫기를 지원한다.

---

## 4. 품질 게이트 및 배포 절차

1. **명세 가드:** `scripts/spec-guard.sh` (`[spec-approved]` 없는 `spec.md` 수정 차단)
2. **린트:** `npm run lint` (`oxlint`) 통과
3. **E2E 타입 체크:** `npm run typecheck:e2e` (`tsc -p tsconfig.e2e.json`) 통과
4. **E2E 및 스펙 계약 테스트:** `npm run test:e2e` (`playwright test`) 전체 통과
5. **타입 체크 및 프로덕션 빌드:** `npm run build` (`tsc -b && vite build`) 통과
6. **배포:** `main` 브랜치 푸시 시 `.github/workflows/deploy.yml`이 위 게이트를 모두 통과한 경우에만 GitHub Pages로 배포한다.
