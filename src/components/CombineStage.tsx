import React from 'react';
import { Volume2, Sparkles } from 'lucide-react';
import type { ConsonantItem, VowelItem } from '../data/hangeul';

interface CombineStageProps {
  consonant: ConsonantItem;
  vowel: VowelItem;
  syllable: string;
  justCombined: boolean;
  onReplaySound: () => void;
}

export const CombineStage: React.FC<CombineStageProps> = ({
  consonant,
  vowel,
  syllable,
  justCombined,
  onReplaySound,
}) => {
  const isBottom = vowel.placement === 'bottom';

  return (
    <div className="combine-stage">
      <div className="combine-blocks">
        <div className="block-chip consonant-chip" title={consonant.name}>
          <span className="chip-char">{consonant.char}</span>
          <span className="chip-sound">{consonant.phonetic}</span>
        </div>

        <span className="combine-operator">+</span>

        <div className="block-chip vowel-chip">
          <span className="chip-char">{vowel.char}</span>
          <span className="chip-sound">{vowel.phonetic}</span>
        </div>

        <span className="combine-operator">=</span>

        <button
          type="button"
          onClick={onReplaySound}
          className={`result-pill ${justCombined ? 'is-popping' : ''} ${
            isBottom ? 'layout-bottom' : 'layout-right'
          }`}
          aria-label={`${syllable} 소리 다시 듣기`}
        >
          <span className="result-char">{syllable}</span>
          <span className="result-badge">
            <Volume2 size={20} />
          </span>
        </button>
      </div>

      <div className="placement-hint">
        <Sparkles size={16} />
        <span>
          {isBottom
            ? `모음 '${vowel.char}'가 자음 '${consonant.char}' 아래에 쏙!`
            : `모음 '${vowel.char}'가 자음 '${consonant.char}' 옆에 쏙!`}
        </span>
      </div>
    </div>
  );
};
