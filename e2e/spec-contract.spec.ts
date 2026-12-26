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

const ROOT_DIR = path.resolve(process.cwd());

test.describe('spec.md 불변 계약 검증', () => {
  test('spec.md가 존재하고 수정 금지 원칙을 명시한다', () => {
    const specPath = path.join(ROOT_DIR, 'spec.md');
    expect(fs.existsSync(specPath)).toBe(true);
    const specText = fs.readFileSync(specPath, 'utf-8');
    expect(specText).toContain('Single Source of Truth');
    expect(specText).toContain('절대로 수정하지 않습니다');
  });

  test('학습 3단계 자음·모음 구성 및 크레파스 6종이 spec.md 계약과 일치한다', () => {
    expect(CONSONANTS).toHaveLength(14);
    expect(VOWELS).toHaveLength(10);
    expect(LEARNING_STAGES).toHaveLength(3);

    expect(LEARNING_STAGES[0].consonantChars).toHaveLength(5);
    expect(LEARNING_STAGES[0].vowelChars).toHaveLength(4);
    expect(LEARNING_STAGES[1].consonantChars).toHaveLength(10);
    expect(LEARNING_STAGES[1].vowelChars).toHaveLength(6);
    expect(LEARNING_STAGES[2].consonantChars).toHaveLength(14);
    expect(LEARNING_STAGES[2].vowelChars).toHaveLength(10);

    expect(CRAYON_COLORS).toHaveLength(6);
    expect(CRAYON_COLORS.some((c) => c.isRainbow)).toBe(true);
    expect(combineHangul(0, 0)).toBe('가');
    expect(combineHangul(18, 17)).toBe('휴');
  });

  test('vite.config.ts의 배포 base 경로와 구형 브라우저 타깃이 spec.md 계약과 일치한다', () => {
    const viteConfig = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf-8');
    expect(viteConfig).toContain("base: '/hangeul-playground/'");
    expect(viteConfig).toContain("'safari14'");
  });
});
