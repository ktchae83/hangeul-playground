# 한글 놀이터 (`hangeul-playground`)

유아용 한글 자모 결합 및 크레파스 색칠 학습 웹 앱입니다.  
프로젝트의 아키텍처·도메인 불변 계약·품질 게이트는 [`spec.md`](./spec.md)를 단일 기준 명세(SSOT)로 따릅니다.

## 주요 기능
- **실시간 자모 합체 & 한국어 발음:** 자음·모음 타일을 터치하면 음절이 즉시 조합되고 발음(TTS)과 효과음이 재생됩니다.
- **크레파스 색칠 캔버스:** 글자 내부에만 칠해지는 마스크 클리핑, 자음/모음 틴트 가이드, 획 중심부 코어 기반 완료 판정, 덜 칠한 획 반짝임 힌트, 완료 시 대표 낱말 축하 카드 및 다음 글자 이동을 제공합니다.
- **글자 도감:** 단계별 완성 진행률과 스티커를 확인하고 원하는 글자로 바로 이동할 수 있습니다.
- **어른 설정:** 3단계 학습 난이도 전환, 자음 읽기 방식(`이름` / `소리`), 효과음 켜기/끄기, 소리 진단을 제공합니다.

## 로컬 실행
```bash
npm install
npm run dev
```

## 검증 및 빌드
```bash
npm run lint
npm run typecheck:e2e
npm run test:e2e
npm run build
```

## 배포
`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 `spec-guard` → 린트 → E2E 타입체크 → Playwright E2E → 빌드를 모두 통과한 뒤 GitHub Pages(`/hangeul-playground/`)로 자동 배포합니다.
