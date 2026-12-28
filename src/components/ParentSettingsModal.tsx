import React, { useEffect, useState } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import { LEARNING_STAGES, type LearningStageId } from '../data/hangeul';
import {
  getAudioDiagnostics,
  playHtmlAudioChime,
  playPop,
  speakCombination,
  speakKorean,
  type ConsonantReadMode,
} from '../utils/sound';

interface ParentSettingsModalProps {
  isOpen: boolean;
  stageId: LearningStageId;
  consonantReadMode: ConsonantReadMode;
  sfxEnabled: boolean;
  onSelectStage: (nextStage: LearningStageId) => void;
  onChangeConsonantReadMode: (mode: ConsonantReadMode) => void;
  onToggleSfx: (enabled: boolean) => void;
  onClose: () => void;
}

export const ParentSettingsModal: React.FC<ParentSettingsModalProps> = ({
  isOpen,
  stageId,
  consonantReadMode,
  sfxEnabled,
  onSelectStage,
  onChangeConsonantReadMode,
  onToggleSfx,
  onClose,
}) => {
  const [audioStatus, setAudioStatus] = useState<string>('');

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

  const handleSoundTest = () => {
    playHtmlAudioChime();
    playPop(660);
    speakKorean('안녕! 가나다!', 0.85);
    setAudioStatus(getAudioDiagnostics());
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="parent-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="parent-settings-title"
      >
        <div className="parent-modal-header">
          <h2 id="parent-settings-title">어른 설정</h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="설정 닫기"
          >
            <X size={22} />
          </button>
        </div>

        <section className="parent-section">
          <h3 className="parent-section-title">학습 단계</h3>
          <div className="stage-option-list">
            {LEARNING_STAGES.map((stage) => {
              const isSelected = stage.id === stageId;
              return (
                <button
                  key={stage.id}
                  type="button"
                  className={`stage-option-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    playPop(580);
                    onSelectStage(stage.id);
                  }}
                >
                  <div className="stage-option-top">
                    <span className="stage-option-title">{stage.title}</span>
                    <span className="stage-option-subtitle">{stage.subtitle}</span>
                    {isSelected && (
                      <span className="stage-option-check" aria-hidden="true">
                        <Check size={16} />
                      </span>
                    )}
                  </div>
                  <div className="stage-preview-row">
                    <span className="stage-preview-badge is-consonant">
                      {stage.consonantChars.join(' ')}
                    </span>
                    <span className="stage-preview-badge is-vowel">
                      {stage.vowelChars.join(' ')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="parent-section">
          <h3 className="parent-section-title">발음 및 효과음</h3>

          <div className="setting-toggle-group">
            <span className="setting-toggle-label">자음 읽기 방식</span>
            <div className="segmented-control" role="group" aria-label="자음 읽기 방식">
              <button
                type="button"
                className={`segmented-btn ${consonantReadMode === 'name' ? 'is-selected' : ''}`}
                aria-pressed={consonantReadMode === 'name'}
                onClick={() => {
                  playPop(580);
                  onChangeConsonantReadMode('name');
                  speakCombination('기역', '아', '가');
                }}
              >
                이름 (기역·니은)
              </button>
              <button
                type="button"
                className={`segmented-btn ${consonantReadMode === 'phonetic' ? 'is-selected' : ''}`}
                aria-pressed={consonantReadMode === 'phonetic'}
                onClick={() => {
                  playPop(620);
                  onChangeConsonantReadMode('phonetic');
                  speakCombination('그', '아', '가');
                }}
              >
                소리 (그·느)
              </button>
            </div>
          </div>

          <div className="setting-toggle-group">
            <span className="setting-toggle-label">크레파스·버튼 효과음</span>
            <div className="segmented-control" role="group" aria-label="효과음 설정">
              <button
                type="button"
                className={`segmented-btn ${sfxEnabled ? 'is-selected' : ''}`}
                aria-pressed={sfxEnabled}
                onClick={() => {
                  onToggleSfx(true);
                  playPop(640);
                }}
              >
                켜짐
              </button>
              <button
                type="button"
                className={`segmented-btn ${!sfxEnabled ? 'is-selected' : ''}`}
                aria-pressed={!sfxEnabled}
                onClick={() => {
                  onToggleSfx(false);
                }}
              >
                꺼짐
              </button>
            </div>
          </div>
        </section>

        <section className="parent-section">
          <h3 className="parent-section-title">소리 확인</h3>
          <div className="sound-check-row">
            <button
              type="button"
              className="sound-check-btn"
              onClick={handleSoundTest}
            >
              <Volume2 size={20} />
              <span>소리 테스트</span>
            </button>
            {audioStatus && <span className="sound-status-text">{audioStatus}</span>}
          </div>
        </section>
      </div>
    </div>
  );
};
