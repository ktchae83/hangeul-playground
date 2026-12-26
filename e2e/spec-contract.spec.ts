import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  CONSONANTS,
  CRAYON_COLORS,
  LEARNING_STAGES,
  VOWELS,
  combineHangul,
} from '../src/data/hangeul';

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
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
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

  test('학습 단계 저장 키와 한글 조합 공식이 spec.md와 일치한다', () => {
    const [, storageKey] = mustMatch(SPEC, /키 `([^`]+)`에 영속 저장/, '학습 단계 저장 키');
    expect(readText('src/App.tsx')).toContain(`const STAGE_STORAGE_KEY = '${storageKey}';`);

    mustMatch(SPEC, /`0xAC00 \+ \(choIndex \* 21 \+ jungIndex\) \* 28`/, '한글 조합 공식');
    for (const c of CONSONANTS) {
      for (const v of VOWELS) {
        const expected = String.fromCharCode(0xac00 + (c.choIndex * 21 + v.jungIndex) * 28);
        expect(combineHangul(c.choIndex, v.jungIndex)).toBe(expected);
      }
    }
  });

  test('크레파스 팔레트 종류·순서가 spec.md 3.2절과 일치한다', () => {
    const [, count, labels] = mustMatch(
      SPEC,
      /\(`CRAYON_COLORS`\)는 \*\*(\d+)종\*\*\(([^)]+)\)/,
      '크레파스 팔레트'
    );
    const specLabels = labels.split(',').map((s) => s.trim());
    expect(CRAYON_COLORS).toHaveLength(Number(count));
    expect(CRAYON_COLORS.map((c) => c.label)).toEqual(specLabels);
    expect(CRAYON_COLORS.filter((c) => c.isRainbow)).toHaveLength(1);
  });

  test('캔버스 크기·DPR 상한·완료 임계값·진행률 상한이 spec.md 3.3절과 일치한다', () => {
    const canvasSource = readText('src/components/ColoringCanvas.tsx');
    const [, canvasSize, maxDpr] = mustMatch(
      SPEC,
      /`CANVAS_SIZE = (\d+)`, DPR 상한 `(\d+)`/,
      '캔버스 크기 및 DPR 상한'
    );
    const [, threshold] = mustMatch(SPEC, /`CORE_COMPLETE_THRESHOLD = (\d+)%`/, '완료 임계값');
    const [, progressCap] = mustMatch(SPEC, /진행률 표시는 최대 `(\d+)%`/, '진행률 상한');

    expect(canvasSource).toContain(`const CANVAS_SIZE = ${canvasSize};`);
    expect(canvasSource).toContain(`const MAX_PIXEL_RATIO = ${maxDpr};`);
    expect(canvasSource).toContain(`const CORE_COMPLETE_THRESHOLD = ${threshold};`);
    expect(canvasSource).toContain(`Math.min(${progressCap},`);
  });

  test('vite.config.ts의 배포 base 경로와 브라우저 타깃이 spec.md 1절과 일치한다', () => {
    const viteConfig = readText('vite.config.ts');
    const [, base] = mustMatch(SPEC, /`base: '([^']+)'`/, '배포 base 경로');
    const [, targets] = mustMatch(SPEC, /`build\.target: \[([^\]]+)\]`/, '브라우저 타깃');

    expect(viteConfig).toContain(`base: '${base}'`);
    const viteTargets = mustMatch(viteConfig, /target: \[([^\]]+)\]/, 'vite target')[1];
    const normalize = (s: string) => s.split(',').map((t) => t.trim().replace(/'/g, ''));
    expect(normalize(viteTargets)).toEqual(normalize(targets));
    expect(backtickItems(SPEC)).toContain('npm run test:e2e');
  });
});
