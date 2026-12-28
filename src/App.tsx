import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Settings, Sparkles, Star } from 'lucide-react';
import {
  CRAYON_COLORS,
  combineHangul,
  getStageLetters,
  isLearningStageId,
  type BrushColor,
  type ConsonantItem,
  type LearningStageId,
  type VowelItem,
} from './data/hangeul';
import {
  playMagnetSnap,
  playPop,
  setSfxEnabled as syncSfxEnabled,
  speakCombination,
  speakKorean,
  type ConsonantReadMode,
} from './utils/sound';
import { CombineStage } from './components/CombineStage';
import { ColoringCanvas } from './components/ColoringCanvas';
import { ParentSettingsModal } from './components/ParentSettingsModal';
import { StickerBookModal } from './components/StickerBookModal';
import './App.css';

const STAGE_STORAGE_KEY = 'hangeul-playground:stage';
const COMPLETED_STORAGE_KEY = 'hangeul-playground:completed';
const CONSONANT_MODE_STORAGE_KEY = 'hangeul-playground:consonant-mode';
const SFX_STORAGE_KEY = 'hangeul-playground:sfx';

function readInitialConsonantMode(): ConsonantReadMode {
  if (typeof window === 'undefined') return 'name';
  try {
    const raw = window.localStorage.getItem(CONSONANT_MODE_STORAGE_KEY);
    return raw === 'phonetic' ? 'phonetic' : 'name';
  } catch {
    return 'name';
  }
}

function readInitialSfxEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SFX_STORAGE_KEY);
    return raw === 'false' ? false : true;
  } catch {
    return true;
  }
}

function getConsonantSpeech(c: ConsonantItem, mode: ConsonantReadMode): string {
  return mode === 'phonetic' ? c.phonetic : c.name;
}

function readInitialStage(): LearningStageId {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(STAGE_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 1;
    return isLearningStageId(parsed) ? parsed : 1;
  } catch {
    return 1;
  }
}

function readCompletedSyllables(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length === 1))];
  } catch {
    return [];
  }
}

function saveCompletedSyllables(syllables: string[]): void {
  try {
    window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(syllables));
  } catch {
    // 프라이빗 브라우징 등 저장 불가 환경 무시
  }
}

export function App() {
  const [stageId, setStageId] = useState<LearningStageId>(readInitialStage);
  const { stage, consonants, vowels } = getStageLetters(stageId);

  const [selectedConsonant, setSelectedConsonant] = useState<ConsonantItem>(() => consonants[0]);
  const [selectedVowel, setSelectedVowel] = useState<VowelItem>(() => vowels[0]);
  const [activeBrush, setActiveBrush] = useState<BrushColor>(CRAYON_COLORS[0]);
  const [justCombined, setJustCombined] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completedSyllables, setCompletedSyllables] = useState<string[]>(readCompletedSyllables);
  const [consonantReadMode, setConsonantReadMode] = useState<ConsonantReadMode>(
    readInitialConsonantMode
  );
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(readInitialSfxEnabled);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stickerBookOpen, setStickerBookOpen] = useState(false);

  useEffect(() => {
    syncSfxEnabled(sfxEnabled);
  }, [sfxEnabled]);

  const completedSet = useMemo(() => new Set(completedSyllables), [completedSyllables]);
  const stageSyllables = useMemo(
    () =>
      consonants.flatMap((c) =>
        vowels.map((v) => ({
          consonant: c,
          vowel: v,
          syllable: combineHangul(c.choIndex, v.jungIndex),
        }))
      ),
    [consonants, vowels]
  );
  const stageCompletedCount = useMemo(
    () => stageSyllables.filter((item) => completedSet.has(item.syllable)).length,
    [stageSyllables, completedSet]
  );

  const popTimerRef = useRef<number | null>(null);
  const lastPointerDownRef = useRef(0);

  // 짧게 톡 누르고 떼거나 손가락이 미세하게 움직여도 즉시 선택되도록 pointerdown에서 처리 (키보드/스크린리더는 click 유지)
  const runPointerTap = (
    e: React.PointerEvent<HTMLButtonElement>,
    handler: () => void
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lastPointerDownRef.current = Date.now();
    handler();
  };

  const runClickFallback = (handler: () => void) => {
    if (Date.now() - lastPointerDownRef.current < 500) return;
    handler();
  };

  useEffect(() => {
    return () => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  const triggerPopAnimation = useCallback(() => {
    setJustCombined(true);
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    popTimerRef.current = window.setTimeout(() => {
      setJustCombined(false);
      popTimerRef.current = null;
    }, 450);
  }, []);

  const currentSyllable = combineHangul(selectedConsonant.choIndex, selectedVowel.jungIndex);

  const triggerCombineFeedback = useCallback(
    (c: ConsonantItem, v: VowelItem) => {
      const nextSyllable = combineHangul(c.choIndex, v.jungIndex);
      setIsCompleted(false);
      triggerPopAnimation();
      playMagnetSnap();
      speakCombination(getConsonantSpeech(c, consonantReadMode), v.phonetic, nextSyllable);
    },
    [consonantReadMode, triggerPopAnimation]
  );

  const handleSelectConsonant = (c: ConsonantItem) => {
    playPop(500);
    setSelectedConsonant(c);
    triggerCombineFeedback(c, selectedVowel);
  };

  const handleSelectVowel = (v: VowelItem) => {
    playPop(620);
    setSelectedVowel(v);
    triggerCombineFeedback(selectedConsonant, v);
  };

  const handleChangeStage = (nextStage: LearningStageId) => {
    setStageId(nextStage);
    try {
      window.localStorage.setItem(STAGE_STORAGE_KEY, String(nextStage));
    } catch {
      // 프라이빗 브라우징 등 저장 불가 환경 무시
    }

    const nextLetters = getStageLetters(nextStage);
    const hasConsonant = nextLetters.consonants.some((c) => c.char === selectedConsonant.char);
    const hasVowel = nextLetters.vowels.some((v) => v.char === selectedVowel.char);

    if (!hasConsonant) {
      setSelectedConsonant(nextLetters.consonants[0]);
      setIsCompleted(false);
    }
    if (!hasVowel) {
      setSelectedVowel(nextLetters.vowels[0]);
      setIsCompleted(false);
    }
  };

  const handleChangeConsonantReadMode = useCallback((mode: ConsonantReadMode) => {
    setConsonantReadMode(mode);
    try {
      window.localStorage.setItem(CONSONANT_MODE_STORAGE_KEY, mode);
    } catch {
      // 프라이빗 브라우징 등 저장 불가 환경 무시
    }
  }, []);

  const handleToggleSfx = useCallback((enabled: boolean) => {
    syncSfxEnabled(enabled);
    setSfxEnabled(enabled);
    try {
      window.localStorage.setItem(SFX_STORAGE_KEY, String(enabled));
    } catch {
      // 프라이빗 브라우징 등 저장 불가 환경 무시
    }
  }, []);

  const handleCanvasComplete = useCallback(
    (syllable: string) => {
      setIsCompleted(true);
      triggerPopAnimation();
      setCompletedSyllables((prev) => {
        if (prev.includes(syllable)) return prev;
        const next = [...prev, syllable];
        saveCompletedSyllables(next);
        return next;
      });
    },
    [triggerPopAnimation]
  );

  const handleCanvasReset = useCallback(() => {
    setIsCompleted(false);
  }, []);

  const handleSelectSyllable = useCallback(
    (c: ConsonantItem, v: VowelItem) => {
      setSelectedConsonant(c);
      setSelectedVowel(v);
      triggerCombineFeedback(c, v);
    },
    [triggerCombineFeedback]
  );

  const handleNextSyllable = useCallback(() => {
    if (stageSyllables.length === 0) return;
    const currentIndex = stageSyllables.findIndex((item) => item.syllable === currentSyllable);
    const startIndex = currentIndex >= 0 ? currentIndex : 0;

    // 현재 단계에서 아직 완성하지 않은 다음 글자를 우선 추천
    let nextTarget = stageSyllables[(startIndex + 1) % stageSyllables.length];
    for (let offset = 1; offset <= stageSyllables.length; offset++) {
      const candidate = stageSyllables[(startIndex + offset) % stageSyllables.length];
      if (!completedSet.has(candidate.syllable)) {
        nextTarget = candidate;
        break;
      }
    }

    handleSelectSyllable(nextTarget.consonant, nextTarget.vowel);
  }, [stageSyllables, currentSyllable, completedSet, handleSelectSyllable]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <span className="brand-emoji" aria-hidden="true">
            🎨
          </span>
          <h1>한글 놀이터</h1>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="sticker-trigger"
            onClick={() => {
              playPop(600);
              setStickerBookOpen(true);
            }}
            aria-label="글자 도감"
            title="글자 도감"
          >
            <Star size={18} fill="#FFCA3A" color="#F59E0B" />
            <span className="sticker-count">
              {stageCompletedCount}/{stageSyllables.length}
            </span>
          </button>

          <button
            type="button"
            className="settings-trigger"
            onClick={() => setSettingsOpen(true)}
            aria-label="어른 설정"
            title="어른 설정"
          >
            <Settings size={20} />
          </button>
        </div>
      </header>

      <main className="playground-board" data-stage={stageId}>
        {/* 자음 & 모음 큰 블록 선택 */}
        <aside className="picker-panel" aria-label="글자 선택">
          <div className="picker-group consonant-group" role="group" aria-label="자음">
            <div className="tile-grid consonant-grid">
              {consonants.map((c) => (
                <button
                  key={c.char}
                  type="button"
                  onPointerDown={(e) => runPointerTap(e, () => handleSelectConsonant(c))}
                  onClick={() => runClickFallback(() => handleSelectConsonant(c))}
                  aria-pressed={selectedConsonant.char === c.char}
                  className={`letter-tile consonant-tile ${
                    selectedConsonant.char === c.char ? 'is-selected' : ''
                  }`}
                >
                  {c.char}
                </button>
              ))}
            </div>
          </div>

          <div className="picker-group vowel-group" role="group" aria-label="모음">
            <div className="tile-grid vowel-grid">
              {vowels.map((v) => (
                <button
                  key={v.char}
                  type="button"
                  onPointerDown={(e) => runPointerTap(e, () => handleSelectVowel(v))}
                  onClick={() => runClickFallback(() => handleSelectVowel(v))}
                  aria-pressed={selectedVowel.char === v.char}
                  className={`letter-tile vowel-tile ${
                    selectedVowel.char === v.char ? 'is-selected' : ''
                  }`}
                >
                  {v.char}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* 중앙: 시각 합체 바 + 색칠 도화지 */}
        <section className="stage-panel">
          <CombineStage
            consonant={selectedConsonant}
            vowel={selectedVowel}
            syllable={currentSyllable}
            justCombined={justCombined}
            isCompleted={isCompleted}
            onTapConsonant={() => {
              playPop(500);
              speakKorean(getConsonantSpeech(selectedConsonant, consonantReadMode), 0.85);
            }}
            onTapVowel={() => {
              playPop(620);
              speakKorean(selectedVowel.phonetic, 0.85);
            }}
            onReplaySound={() => {
              triggerPopAnimation();
              speakCombination(
                getConsonantSpeech(selectedConsonant, consonantReadMode),
                selectedVowel.phonetic,
                currentSyllable
              );
            }}
          />

          <ColoringCanvas
            vowelPlacement={selectedVowel.placement}
            syllable={currentSyllable}
            activeBrush={activeBrush}
            onComplete={handleCanvasComplete}
            onReset={handleCanvasReset}
            onNextSyllable={handleNextSyllable}
          />
        </section>

        {/* 크레파스 원형 팔레트 (텍스트 라벨 없음) */}
        <aside className="palette-panel" aria-label="크레파스 색상">
          <div className="crayon-list">
            {CRAYON_COLORS.map((brush) => (
              <button
                key={brush.id}
                type="button"
                onPointerDown={(e) =>
                  runPointerTap(e, () => {
                    playPop(700);
                    setActiveBrush(brush);
                  })
                }
                onClick={() =>
                  runClickFallback(() => {
                    playPop(700);
                    setActiveBrush(brush);
                  })
                }
                aria-label={brush.label}
                aria-pressed={activeBrush.id === brush.id}
                className={`crayon-swatch ${brush.isRainbow ? 'is-rainbow' : ''} ${
                  activeBrush.id === brush.id ? 'is-selected' : ''
                }`}
                style={brush.isRainbow ? undefined : { backgroundColor: brush.hex }}
              >
                {brush.isRainbow && <Sparkles size={22} className="rainbow-icon" />}
              </button>
            ))}
          </div>
        </aside>
      </main>

      <ParentSettingsModal
        isOpen={settingsOpen}
        stageId={stageId}
        consonantReadMode={consonantReadMode}
        sfxEnabled={sfxEnabled}
        onSelectStage={handleChangeStage}
        onChangeConsonantReadMode={handleChangeConsonantReadMode}
        onToggleSfx={handleToggleSfx}
        onClose={() => setSettingsOpen(false)}
      />

      <StickerBookModal
        isOpen={stickerBookOpen}
        stage={stage}
        consonants={consonants}
        vowels={vowels}
        completedSyllables={completedSet}
        currentSyllable={currentSyllable}
        onSelectSyllable={handleSelectSyllable}
        onClose={() => setStickerBookOpen(false)}
      />
    </div>
  );
}

export default App;
