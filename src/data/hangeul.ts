export interface ConsonantItem {
  char: string;
  name: string;
  phonetic: string;
  choIndex: number;
}

export type VowelPlacement = 'right' | 'bottom';

export interface VowelItem {
  char: string;
  phonetic: string;
  jungIndex: number;
  placement: VowelPlacement;
}

export interface BrushColor {
  id: string;
  label: string;
  hex: string;
  isRainbow?: boolean;
}

export type LearningStageId = 1 | 2 | 3;

export interface LearningStage {
  id: LearningStageId;
  title: string;
  subtitle: string;
  consonantChars: string[];
  vowelChars: string[];
}

// 유니코드 초성 인덱스: ㄱ(0), ㄴ(2), ㄷ(3), ㄹ(5), ㅁ(6), ㅂ(7), ㅅ(9), ㅇ(11), ㅈ(12), ㅊ(14), ㅋ(15), ㅌ(16), ㅍ(17), ㅎ(18)
export const CONSONANTS: ConsonantItem[] = [
  { char: 'ㄱ', name: '기역', phonetic: '그', choIndex: 0 },
  { char: 'ㄴ', name: '니은', phonetic: '느', choIndex: 2 },
  { char: 'ㄷ', name: '디귿', phonetic: '드', choIndex: 3 },
  { char: 'ㄹ', name: '리을', phonetic: '르', choIndex: 5 },
  { char: 'ㅁ', name: '미음', phonetic: '므', choIndex: 6 },
  { char: 'ㅂ', name: '비읍', phonetic: '브', choIndex: 7 },
  { char: 'ㅅ', name: '시옷', phonetic: '스', choIndex: 9 },
  { char: 'ㅇ', name: '이응', phonetic: '으', choIndex: 11 },
  { char: 'ㅈ', name: '지읒', phonetic: '즈', choIndex: 12 },
  { char: 'ㅊ', name: '치읓', phonetic: '츠', choIndex: 14 },
  { char: 'ㅋ', name: '키읔', phonetic: '크', choIndex: 15 },
  { char: 'ㅌ', name: '티읕', phonetic: '트', choIndex: 16 },
  { char: 'ㅍ', name: '피읖', phonetic: '프', choIndex: 17 },
  { char: 'ㅎ', name: '히읗', phonetic: '흐', choIndex: 18 },
];

// 유니코드 중성 인덱스: ㅏ(0), ㅑ(2), ㅓ(4), ㅕ(6), ㅗ(8), ㅛ(12), ㅜ(13), ㅠ(17), ㅡ(18), ㅣ(20)
export const VOWELS: VowelItem[] = [
  { char: 'ㅏ', phonetic: '아', jungIndex: 0, placement: 'right' },
  { char: 'ㅓ', phonetic: '어', jungIndex: 4, placement: 'right' },
  { char: 'ㅗ', phonetic: '오', jungIndex: 8, placement: 'bottom' },
  { char: 'ㅜ', phonetic: '우', jungIndex: 13, placement: 'bottom' },
  { char: 'ㅡ', phonetic: '으', jungIndex: 18, placement: 'bottom' },
  { char: 'ㅣ', phonetic: '이', jungIndex: 20, placement: 'right' },
  { char: 'ㅑ', phonetic: '야', jungIndex: 2, placement: 'right' },
  { char: 'ㅕ', phonetic: '여', jungIndex: 6, placement: 'right' },
  { char: 'ㅛ', phonetic: '요', jungIndex: 12, placement: 'bottom' },
  { char: 'ㅠ', phonetic: '유', jungIndex: 17, placement: 'bottom' },
];

export const LEARNING_STAGES: LearningStage[] = [
  {
    id: 1,
    title: '1단계 · 처음 시작',
    subtitle: '자음 5개 · 모음 4개',
    consonantChars: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ'],
    vowelChars: ['ㅏ', 'ㅓ', 'ㅗ', 'ㅜ'],
  },
  {
    id: 2,
    title: '2단계 · 기본 글자',
    subtitle: '자음 10개 · 모음 6개',
    consonantChars: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅎ'],
    vowelChars: ['ㅏ', 'ㅓ', 'ㅗ', 'ㅜ', 'ㅡ', 'ㅣ'],
  },
  {
    id: 3,
    title: '3단계 · 모든 자모',
    subtitle: '자음 14개 · 모음 10개',
    consonantChars: CONSONANTS.map((c) => c.char),
    vowelChars: VOWELS.map((v) => v.char),
  },
];

export function isLearningStageId(value: unknown): value is LearningStageId {
  return value === 1 || value === 2 || value === 3;
}

export function getStageLetters(stageId: LearningStageId): {
  stage: LearningStage;
  consonants: ConsonantItem[];
  vowels: VowelItem[];
} {
  const stage = LEARNING_STAGES.find((s) => s.id === stageId) ?? LEARNING_STAGES[0];
  const consonantSet = new Set(stage.consonantChars);
  const vowelSet = new Set(stage.vowelChars);
  return {
    stage,
    consonants: CONSONANTS.filter((c) => consonantSet.has(c.char)),
    vowels: VOWELS.filter((v) => vowelSet.has(v.char)),
  };
}

export const CRAYON_COLORS: BrushColor[] = [
  { id: 'red', label: '빨강', hex: '#FF595E' },
  { id: 'yellow', label: '노랑', hex: '#FFCA3A' },
  { id: 'green', label: '초록', hex: '#8AC926' },
  { id: 'blue', label: '파랑', hex: '#1982C4' },
  { id: 'purple', label: '보라', hex: '#8B5CF6' },
  { id: 'rainbow', label: '무지개', hex: '#FF595E', isRainbow: true },
];

export function combineHangul(choIndex: number, jungIndex: number): string {
  const code = 0xac00 + (choIndex * 21 + jungIndex) * 28;
  return String.fromCharCode(code);
}
