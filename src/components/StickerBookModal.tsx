import React, { useEffect } from 'react';
import { Star, X } from 'lucide-react';
import {
  combineHangul,
  type ConsonantItem,
  type LearningStage,
  type VowelItem,
} from '../data/hangeul';
import { getSyllableWord } from '../data/words';
import { playPop } from '../utils/sound';

interface StickerBookModalProps {
  isOpen: boolean;
  stage: LearningStage;
  consonants: ConsonantItem[];
  vowels: VowelItem[];
  completedSyllables: ReadonlySet<string>;
  currentSyllable: string;
  onSelectSyllable: (c: ConsonantItem, v: VowelItem) => void;
  onClose: () => void;
}

export const StickerBookModal: React.FC<StickerBookModalProps> = ({
  isOpen,
  stage,
  consonants,
  vowels,
  completedSyllables,
  currentSyllable,
  onSelectSyllable,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const entries = consonants.flatMap((c) =>
    vowels.map((v) => {
      const syllable = combineHangul(c.choIndex, v.jungIndex);
      return {
        consonant: c,
        vowel: v,
        syllable,
        isCollected: completedSyllables.has(syllable),
        wordItem: getSyllableWord(syllable),
      };
    })
  );

  const collectedCount = entries.filter((entry) => entry.isCollected).length;
  const totalCount = entries.length;
  const progressPct = totalCount > 0 ? Math.round((collectedCount / totalCount) * 100) : 0;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="parent-modal sticker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sticker-book-title"
      >
        <div className="parent-modal-header">
          <div className="sticker-modal-heading">
            <h2 id="sticker-book-title">글자 도감</h2>
            <span className="sticker-stage-pill">{stage.title}</span>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="도감 닫기"
          >
            <X size={22} />
          </button>
        </div>

        <div className="sticker-summary">
          <div className="sticker-summary-top">
            <span className="sticker-summary-label">
              <Star size={18} fill="#FFCA3A" color="#F59E0B" />
              <span>
                <strong>{collectedCount}</strong> / {totalCount} 글자 완성
              </span>
            </span>
            <span className="sticker-summary-pct">{progressPct}%</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <div className="sticker-grid" role="list" aria-label="글자 스티커 목록">
          {entries.map(({ consonant, vowel, syllable, isCollected, wordItem }) => {
            const isCurrent = syllable === currentSyllable;
            return (
              <button
                key={syllable}
                type="button"
                role="listitem"
                className={`sticker-card ${isCollected ? 'is-collected' : ''} ${
                  isCurrent ? 'is-current' : ''
                }`}
                onClick={() => {
                  playPop(620);
                  onSelectSyllable(consonant, vowel);
                  onClose();
                }}
                aria-label={
                  isCollected
                    ? `${syllable} 완성${wordItem ? ` · ${wordItem.word}` : ''}`
                    : `${syllable} 색칠하기`
                }
              >
                {isCollected && (
                  <span className="sticker-star-badge" aria-hidden="true">
                    <Star size={12} fill="#FFCA3A" color="#D97706" />
                  </span>
                )}
                <span className="sticker-char">{syllable}</span>
                <span className="sticker-emoji" aria-hidden="true">
                  {isCollected ? (wordItem ? wordItem.emoji : '🌟') : '·'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
