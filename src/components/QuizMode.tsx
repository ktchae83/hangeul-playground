import React, { useEffect, useState, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Volume2, RefreshCw, Star } from 'lucide-react';
import { CONSONANTS, VOWELS, combineHangul } from '../data/hangeul';
import {
  cancelSpeech,
  playCelebration,
  playGentleTryAgain,
  speakKorean,
} from '../utils/sound';

interface QuizOption {
  syllable: string;
  consonantChar: string;
  vowelChar: string;
}

interface QuizModeProps {
  recentSyllables: string[];
  showExtendedVowels: boolean;
}

function generateQuestion(
  recentSyllables: string[],
  showExtendedVowels: boolean
): { options: QuizOption[]; target: QuizOption } {
  const activeVowels = showExtendedVowels ? VOWELS : VOWELS.filter((v) => v.core);
  const pool: QuizOption[] = [];

  for (const c of CONSONANTS) {
    for (const v of activeVowels) {
      pool.push({
        syllable: combineHangul(c.choIndex, v.jungIndex),
        consonantChar: c.char,
        vowelChar: v.char,
      });
    }
  }

  // 최근 만든 글자가 있으면 그중 하나를 우선 정답 후보로 선택
  const recentCandidates = pool.filter((item) => recentSyllables.includes(item.syllable));
  const target =
    recentCandidates.length > 0 && Math.random() < 0.7
      ? recentCandidates[Math.floor(Math.random() * recentCandidates.length)]
      : pool[Math.floor(Math.random() * pool.length)];

  const distractors: QuizOption[] = [];
  const used = new Set([target.syllable]);

  // 같은 자음 + 다른 모음 보기를 1개 포함해 조합 변별력 자연스럽게 연습
  const sameConsonant = pool.filter(
    (item) => item.consonantChar === target.consonantChar && !used.has(item.syllable)
  );
  if (sameConsonant.length > 0) {
    const pick = sameConsonant[Math.floor(Math.random() * sameConsonant.length)];
    distractors.push(pick);
    used.add(pick.syllable);
  }

  while (distractors.length < 2) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!used.has(pick.syllable)) {
      distractors.push(pick);
      used.add(pick.syllable);
    }
  }

  const options = [target, ...distractors].sort(() => Math.random() - 0.5);
  return { options, target };
}

export const QuizMode: React.FC<QuizModeProps> = ({
  recentSyllables,
  showExtendedVowels,
}) => {
  const [question, setQuestion] = useState(() =>
    generateQuestion(recentSyllables, showExtendedVowels)
  );
  const [wrongTapped, setWrongTapped] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [score, setScore] = useState(0);

  const askTargetSound = useCallback((targetSyllable: string) => {
    cancelSpeech();
    speakKorean(`${targetSyllable}, 어디 있을까?`, 0.88);
  }, []);

  useEffect(() => {
    askTargetSound(question.target.syllable);
    return () => cancelSpeech();
  }, [question, askTargetSound]);

  const nextQuestion = useCallback(() => {
    setWrongTapped([]);
    setSolved(false);
    setQuestion(generateQuestion(recentSyllables, showExtendedVowels));
  }, [recentSyllables, showExtendedVowels]);

  const handleOptionTap = (opt: QuizOption) => {
    if (solved) return;

    if (opt.syllable === question.target.syllable) {
      setSolved(true);
      setScore((s) => s + 1);
      playCelebration();
      confetti({ particleCount: 65, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
      cancelSpeech();
      speakKorean(`맞았어! ${opt.syllable}!`, 0.9);
      setTimeout(() => {
        nextQuestion();
      }, 1700);
    } else {
      if (!wrongTapped.includes(opt.syllable)) {
        setWrongTapped((prev) => [...prev, opt.syllable]);
      }
      playGentleTryAgain();
      cancelSpeech();
      speakKorean(`이건 ${opt.syllable}야. ${question.target.syllable}를 찾아볼까?`, 0.88);
    }
  };

  return (
    <div className="quiz-container">
      <div className="quiz-header">
        <div className="quiz-score">
          <Star size={24} fill="#FFCA3A" color="#F59E0B" />
          <span>맞힌 개수: {score}</span>
        </div>

        <button
          type="button"
          className="quiz-replay-btn"
          onClick={() => askTargetSound(question.target.syllable)}
        >
          <Volume2 size={28} />
          <span>소리 다시 듣기</span>
        </button>

        <button type="button" className="icon-btn" onClick={nextQuestion}>
          <RefreshCw size={22} />
          <span>다른 문제</span>
        </button>
      </div>

      <p className="quiz-prompt">소리를 듣고 알맞은 글자를 톡! 눌러 보세요</p>

      <div className="quiz-options">
        {question.options.map((opt) => {
          const isTarget = opt.syllable === question.target.syllable;
          const isWrong = wrongTapped.includes(opt.syllable);
          return (
            <button
              key={opt.syllable}
              type="button"
              onClick={() => handleOptionTap(opt)}
              className={`quiz-card ${solved && isTarget ? 'is-correct' : ''} ${
                isWrong ? 'is-wrong' : ''
              }`}
            >
              <span className="quiz-char">{opt.syllable}</span>
              <span className="quiz-hint">
                {opt.consonantChar} + {opt.vowelChar}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
