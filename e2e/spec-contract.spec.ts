import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  CONSONANTS,
  CRAYON_COLORS,
  LEARNING_STAGES,
  VOWELS,
  combineHangul,
  getStageLetters,
} from '../src/data/hangeul';
import { SYLLABLE_WORDS } from '../src/data/words';

// 모든 기대값은 spec.md 본문에서 파싱하므로, spec.md와 구현 중 어느 쪽이 어긋나도 실패한다.
const ROOT_DIR = path.resolve(process.cwd());
const readText = (rel: string) => fs.readFileSync(path.join(ROOT_DIR, rel), 'utf-8');
const SPEC = readText('spec.md');

function mustMatch(text: string, pattern: RegExp, label: string): RegExpMatchArray {
  const match = text.match(pattern);
  if (!match) throw new Error(`spec.md에서 계약 항목을 찾지 못했습니다: ${label}`);
  return match;
}

function backtickItems(text: string): string[] {
  const withoutCodeFences = text.replace(/```[\s\S]*?```/g, '');
  return [...withoutCodeFences.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

test.describe('spec.md 불변 계약 검증', () => {
  test('spec.md가 존재하고 수정 금지 원칙을 명시한다', () => {
    expect(SPEC).toContain('Single Source of Truth');
    expect(SPEC).toContain('절대로 수정하지 않습니다');
  });

  test('학습 단계 구성(단계명·자모 개수·자모 목록)이 spec.md 3.1절과 일치한다', () => {
    const stagePattern =
      /\*\*(\d)단계 \(`([^`]+)`\):\*\* 자음 \*\*(\d+)개\*\* \(`([^`]+)`(?: 전체)?\), 모음 \*\*(\d+)개\*\* \(`([^`]+)`(?: 전체)?\)/g;
    const specStages = [...SPEC.matchAll(stagePattern)];
    expect(specStages.length).toBeGreaterThan(0);
    expect(LEARNING_STAGES).toHaveLength(specStages.length);

    const resolveChars = (raw: string): string[] => {
      if (raw === 'CONSONANTS') return CONSONANTS.map((c) => c.char);
      if (raw === 'VOWELS') return VOWELS.map((v) => v.char);
      return raw.split(' ');
    };

    for (const [, id, title, cCount, cRaw, vCount, vRaw] of specStages) {
      const stage = LEARNING_STAGES.find((s) => s.id === Number(id));
      expect(stage, `${id}단계 누락`).toBeDefined();
      expect(stage!.title).toBe(title);
      expect(stage!.consonantChars).toHaveLength(Number(cCount));
      expect(stage!.vowelChars).toHaveLength(Number(vCount));
      expect(stage!.consonantChars).toEqual(resolveChars(cRaw));
      expect(stage!.vowelChars).toEqual(resolveChars(vRaw));
    }
  });

  test('영속 저장 키 4종과 한글 조합 공식이 spec.md 3.1·3.2절과 일치한다', () => {
    const appSource = readText('src/App.tsx');
    const [, stageKey] = mustMatch(SPEC, /키 `([^`]+)`에 영속 저장/, '학습 단계 저장 키');
    const [, completedKey] = mustMatch(SPEC, /완성 글자 도감: `([^`]+)`/, '완성 글자 도감 저장 키');
    const [, consonantModeKey] = mustMatch(
      SPEC,
      /자음 읽기 방식: `([^`]+)`/,
      '자음 읽기 방식 저장 키'
    );
    const [, sfxKey] = mustMatch(SPEC, /효과음 설정: `([^`]+)`/, '효과음 설정 저장 키');

    expect(appSource).toContain(`const STAGE_STORAGE_KEY = '${stageKey}';`);
    expect(appSource).toContain(`const COMPLETED_STORAGE_KEY = '${completedKey}';`);
    expect(appSource).toContain(`const CONSONANT_MODE_STORAGE_KEY = '${consonantModeKey}';`);
    expect(appSource).toContain(`const SFX_STORAGE_KEY = '${sfxKey}';`);

    mustMatch(SPEC, /`0xAC00 \+ \(choIndex \* 21 \+ jungIndex\) \* 28`/, '한글 조합 공식');
    for (const c of CONSONANTS) {
      for (const v of VOWELS) {
        const expected = String.fromCharCode(0xac00 + (c.choIndex * 21 + v.jungIndex) * 28);
        expect(combineHangul(c.choIndex, v.jungIndex)).toBe(expected);
      }
    }
  });

  test('크레파스 팔레트 종류·순서와 대표 낱말 사전이 spec.md 3.2절과 일치한다', () => {
    const [, count, labels] = mustMatch(
      SPEC,
      /\(`CRAYON_COLORS`\)는 \*\*(\d+)종\*\*\(([^)]+)\)/,
      '크레파스 팔레트'
    );
    const specLabels = labels.split(',').map((s) => s.trim());
    expect(CRAYON_COLORS).toHaveLength(Number(count));
    expect(CRAYON_COLORS.map((c) => c.label)).toEqual(specLabels);
    expect(CRAYON_COLORS.filter((c) => c.isRainbow)).toHaveLength(1);

    const [, stage1WordCount] = mustMatch(
      SPEC,
      /1단계 전체 음절\((\d+)글자\)을 빠짐없이 포함/,
      '1단계 대표 낱말 범위'
    );
    const stage1 = getStageLetters(1);
    const stage1Syllables = stage1.consonants.flatMap((c) =>
      stage1.vowels.map((v) => combineHangul(c.choIndex, v.jungIndex))
    );
    expect(stage1Syllables).toHaveLength(Number(stage1WordCount));
    for (const syllable of stage1Syllables) {
      expect(SYLLABLE_WORDS[syllable], `1단계 대표 낱말 누락: ${syllable}`).toBeDefined();
    }

    for (const [syllable, entry] of Object.entries(SYLLABLE_WORDS)) {
      expect(entry.word.startsWith(syllable), `${syllable} 대표 낱말 불일치: ${entry.word}`).toBe(
        true
      );
      expect(entry.emoji.length).toBeGreaterThan(0);
    }
  });

  test('캔버스 크기·DPR 상한·완료 임계값·힌트 상수·마스크 클리핑이 spec.md 3.3절과 일치한다', () => {
    const canvasSource = readText('src/components/ColoringCanvas.tsx');
    const [, canvasSize, maxDpr] = mustMatch(
      SPEC,
      /`CANVAS_SIZE = (\d+)`, DPR 상한 `(\d+)`/,
      '캔버스 크기 및 DPR 상한'
    );
    const [, maskOp] = mustMatch(SPEC, /글자 마스크\(`([^`]+)`\)로 클리핑/, '글자 마스크 클리핑');
    const [, threshold] = mustMatch(SPEC, /`CORE_COMPLETE_THRESHOLD = (\d+)%`/, '완료 임계값');
    const [, progressCap] = mustMatch(SPEC, /진행률 표시는 최대 `(\d+)%`/, '진행률 상한');
    const [, hintThreshold] = mustMatch(
      SPEC,
      /`HINT_PROGRESS_THRESHOLD = (\d+)%`/,
      '힌트 진행률 임계값'
    );
    const [, hintDelayMs] = mustMatch(SPEC, /`HINT_IDLE_DELAY_MS = (\d+)`ms/, '힌트 유휴 대기시간');

    expect(canvasSource).toContain(`const CANVAS_SIZE = ${canvasSize};`);
    expect(canvasSource).toContain(`const MAX_PIXEL_RATIO = ${maxDpr};`);
    expect(canvasSource).toContain(`'${maskOp}'`);
    expect(canvasSource).toContain(`const CORE_COMPLETE_THRESHOLD = ${threshold};`);
    expect(canvasSource).toContain(`Math.min(${progressCap},`);
    expect(canvasSource).toContain(`const HINT_PROGRESS_THRESHOLD = ${hintThreshold};`);
    expect(canvasSource).toContain(`const HINT_IDLE_DELAY_MS = ${hintDelayMs};`);
  });

  test('모달 접근성 계약이 spec.md 3.4절과 일치한다', () => {
    mustMatch(SPEC, /`ParentSettingsModal`.*`StickerBookModal`/, '모달 접근성 대상');
    for (const rel of [
      'src/components/ParentSettingsModal.tsx',
      'src/components/StickerBookModal.tsx',
    ]) {
      const source = readText(rel);
      expect(source, `${rel} role="dialog" 누락`).toContain('role="dialog"');
      expect(source, `${rel} aria-modal="true" 누락`).toContain('aria-modal="true"');
      expect(source, `${rel} Escape 키 닫기 누락`).toContain("e.key === 'Escape'");
    }
  });

  test('vite.config.ts의 배포 설정과 개발 TTS 미들웨어 안전 가드가 유효하다', () => {
    const viteConfig = readText('vite.config.ts');
    const [, base] = mustMatch(SPEC, /`base: '([^']+)'`/, '배포 base 경로');
    const [, targets] = mustMatch(SPEC, /`build\.target: \[([^\]]+)\]`/, '브라우저 타깃');

    expect(viteConfig).toContain(`base: '${base}'`);
    const viteTargets = mustMatch(viteConfig, /target: \[([^\]]+)\]/, 'vite target')[1];
    const normalize = (s: string) => s.split(',').map((t) => t.trim().replace(/'/g, ''));
    expect(normalize(viteTargets)).toEqual(normalize(targets));

    // 개발용 TTS 미들웨어 안전 가드: GET/HEAD 제한, 옵션 종결자('--'), 캐시 디렉터리 0o700
    expect(viteConfig).toContain("req.method !== 'GET' && req.method !== 'HEAD'");
    expect(viteConfig).toContain("'--',");
    expect(viteConfig).toContain('mode: 0o700');
  });

  test('기술 스택(React·TS·Vite·Oxlint)이 spec.md 1절 및 package.json과 일치한다', () => {
    const pkg = JSON.parse(readText('package.json')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const [, reactMajor, tsMajor, viteMajor] = mustMatch(
      SPEC,
      /React (\d+), TypeScript (\d+), Vite (\d+), Oxlint/,
      '기술 스택 버전'
    );
    const majorOf = (range: string | undefined, name: string): string => {
      if (!range) throw new Error(`package.json에서 ${name} 의존성을 찾지 못했습니다.`);
      const m = range.match(/(\d+)/);
      if (!m) throw new Error(`${name} 버전 파싱 실패: ${range}`);
      return m[1];
    };

    expect(majorOf(pkg.dependencies.react, 'react')).toBe(reactMajor);
    expect(majorOf(pkg.devDependencies.typescript, 'typescript')).toBe(tsMajor);
    expect(majorOf(pkg.devDependencies.vite, 'vite')).toBe(viteMajor);
    expect(pkg.devDependencies.oxlint, 'oxlint devDependency 누락').toBeTruthy();
    expect(pkg.scripts.lint).toContain('oxlint');
  });

  test('품질 게이트 명령어와 핵심 모듈 구조가 spec.md 2·4절 및 CI와 일치한다', () => {
    const deployWorkflow = readText('.github/workflows/deploy.yml');
    const pkg = JSON.parse(readText('package.json')) as { scripts: Record<string, string> };
    const specCodes = backtickItems(SPEC);

    for (const cmd of [
      'scripts/spec-guard.sh',
      'npm run lint',
      'npm run typecheck:e2e',
      'npm run test:e2e',
      'npm run build',
    ]) {
      expect(specCodes, `spec.md 누락 게이트: ${cmd}`).toContain(cmd);
      expect(deployWorkflow, `deploy.yml 누락 게이트: ${cmd}`).toContain(cmd);
    }

    for (const scriptName of ['lint', 'typecheck:e2e', 'test:e2e', 'build']) {
      expect(pkg.scripts[scriptName], `package.json 누락 스크립트: ${scriptName}`).toBeTruthy();
    }

    for (const rel of [
      '.githooks/commit-msg',
      'scripts/spec-guard.sh',
      'tsconfig.e2e.json',
      'src/App.tsx',
      'src/data/hangeul.ts',
      'src/data/words.ts',
      'src/components/CombineStage.tsx',
      'src/components/ColoringCanvas.tsx',
      'src/components/ParentSettingsModal.tsx',
      'src/components/StickerBookModal.tsx',
      'src/utils/sound.ts',
      'e2e/hangeul.spec.ts',
      'e2e/spec-contract.spec.ts',
    ]) {
      expect(fs.existsSync(path.join(ROOT_DIR, rel)), `핵심 파일 누락: ${rel}`).toBe(true);
    }
  });
});
