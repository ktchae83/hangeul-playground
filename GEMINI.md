# `hangeul-playground` 프로젝트 가이드

> **[최우선 기준 명세]** 이 프로젝트의 가장 중요한 기준 파일은 [`spec.md`](/home/ktchae83/hangeul-playground/spec.md)입니다.
> - 향후 코드 변경·기능 추가·리팩터링 시 **반드시 `spec.md`를 먼저 참조**하여 기존 학습 단계 계약·캔버스 동작·브라우저 호환성 기준을 준수하세요.
> - **사용자가 명시적으로 요청하지 않는 한 `spec.md`는 절대 수정하지 마세요.**

## 표준 개발·검증·배포 흐름
1. `npm run lint` (`oxlint`)
2. `npm run test:e2e` (Playwright E2E + `spec.md` 계약 테스트)
3. `npm run build` (`tsc -b && vite build`)
4. `git commit && git push origin main` (GitHub Actions 자동 검증 후 GitHub Pages 배포)
