import React from 'react';
import { Volume2 } from 'lucide-react';
import type { ConsonantItem, VowelItem } from '../data/hangeul';

interface CombineStageProps {
  consonant: ConsonantItem;
  vowel: VowelItem;
  syllable: string;
  justCombined: boolean;
  isCompleted: boolean;
  onTapConsonant: () => void;
  onTapVowel: () => void;
  onReplaySound: () => void;
}

export const CombineStage: React.FC<CombineStageProps> = ({
  consonant,
  vowel,
  syllable,
  justCombined,
  isCompleted,
  onTapConsonant,
  onTapVowel,
  onReplaySound,
}) => {
  return (
    <div className="combine-stage" aria-label="글자 합체">
      <div className="combine-blocks">
        <button
          type="button"
          onClick={onTapConsonant}
          className="block-chip consonant-chip"
          aria-label={`자음 ${consonant.char} 소리 듣기`}
        >
          <span className="chip-char">{consonant.char}</span>
        </button>

        <span className="combine-operator" aria-hidden="true">
          +
        </span>

        <button
          type="button"
          onClick={onTapVowel}
          className="block-chip vowel-chip"
          aria-label={`모음 ${vowel.char} 소리 듣기`}
        >
          <span className="chip-char">{vowel.char}</span>
        </button>

        <span className="combine-operator" aria-hidden="true">
          =
        </span>

        <button
          type="button"
          onClick={onReplaySound}
          className={`result-pill ${justCombined ? 'is-popping' : ''} ${
            isCompleted ? 'is-completed' : ''
          }`}
          aria-label={`${syllable} 소리 다시 듣기`}
        >
          <span className="result-char">{syllable}</span>
          <span className="result-badge" aria-hidden="true">
            <Volume2 size={20} />
          </span>
        </button>
      </div>
    </div>
  );
};
