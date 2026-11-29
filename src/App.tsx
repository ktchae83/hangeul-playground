import { useState, useCallback } from 'react';
import { Sparkles, Paintbrush, Ear, Settings2, Volume2 } from 'lucide-react';
import {
  CONSONANTS,
  VOWELS,
  CRAYON_COLORS,
  combineHangul,
  type ConsonantItem,
  type VowelItem,
  type BrushColor,
} from './data/hangeul';
import {
  getAudioDiagnostics,
  playHtmlAudioChime,
  playMagnetSnap,
  playPop,
  speakCombination,
  speakKorean,
} from './utils/sound';
import { CombineStage } from './components/CombineStage';
import { ColoringCanvas, type ColoringMode } from './components/ColoringCanvas';
import { QuizMode } from './components/QuizMode';
import './App.css';

type AppTab = 'two-step' | 'free' | 'quiz';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('two-step');
  const [selectedConsonant, setSelectedConsonant] = useState<ConsonantItem>(CONSONANTS[0]);
  const [selectedVowel, setSelectedVowel] = useState<VowelItem>(VOWELS[0]);
  const [activeBrush, setActiveBrush] = useState<BrushColor>(CRAYON_COLORS[0]);
  const [showExtendedVowels, setShowExtendedVowels] = useState(false);
  const [justCombined, setJustCombined] = useState(false);
  const [recentSyllables, setRecentSyllables] = useState<string[]>(['가', '고', '나']);
  const [audioInfo, setAudioInfo] = useState<string>('');

  const currentSyllable = combineHangul(selectedConsonant.choIndex, selectedVowel.jungIndex);
  const visibleVowels = showExtendedVowels ? VOWELS : VOWELS.filter((v) => v.core);

  const triggerCombineFeedback = useCallback(
    (c: ConsonantItem, v: VowelItem) => {
      const nextSyllable = combineHangul(c.choIndex, v.jungIndex);
      setJustCombined(true);
      setTimeout(() => setJustCombined(false), 450);
      playMagnetSnap();
      speakCombination(c.phonetic, v.phonetic, nextSyllable);
    },
    []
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

  const handleStepComplete = useCallback((syllable: string) => {
    setRecentSyllables((prev) =>
      prev.includes(syllable) ? prev : [syllable, ...prev].slice(0, 12)
    );
  }, []);

  const coloringMode: ColoringMode = activeTab === 'free' ? 'free' : 'two-step';

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <span className="brand-emoji" aria-hidden="true">
            🎨
          </span>
          <h1>한글 합체 놀이터</h1>
        </div>

        <nav className="mode-tabs" aria-label="놀이 모드 선택">
          <button
            type="button"
            className={`mode-tab ${activeTab === 'two-step' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('two-step')}
          >
            <Sparkles size={20} />
            <span>합체 색칠</span>
          </button>
          <button
            type="button"
            className={`mode-tab ${activeTab === 'free' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('free')}
          >
            <Paintbrush size={20} />
            <span>자유 색칠</span>
          </button>
          <button
            type="button"
            className={`mode-tab ${activeTab === 'quiz' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('quiz')}
          >
            <Ear size={20} />
            <span>소리 찾기</span>
          </button>
        </nav>

        <div className="top-actions">
          <button
            type="button"
            className="parent-toggle sound-test-btn"
            aria-label="소리 테스트"
            onClick={() => {
              playHtmlAudioChime();
              playPop(660);
              speakKorean('안녕! 가나다!', 0.85);
              setAudioInfo(getAudioDiagnostics());
            }}
            title="소리 테스트"
          >
            <Volume2 size={18} />
            <span>{audioInfo || '소리 테스트'}</span>
          </button>

          <button
            type="button"
            className={`parent-toggle ${showExtendedVowels ? 'is-on' : ''}`}
            onClick={() => setShowExtendedVowels((v) => !v)}
            title="어른용: 모음 ㅑ, ㅕ, ㅛ, ㅠ 더보기"
          >
            <Settings2 size={18} />
            <span>{showExtendedVowels ? '모음 전체' : '기본 모음'}</span>
          </button>
        </div>
      </header>

      {activeTab === 'quiz' ? (
        <main className="quiz-main">
          <QuizMode
            recentSyllables={recentSyllables}
            showExtendedVowels={showExtendedVowels}
          />
        </main>
      ) : (
        <main className="playground-grid">
          {/* 왼쪽: 자음 & 모음 선택 패널 */}
          <aside className="picker-panel">
            <section className="picker-section">
              <h2 className="picker-title consonant-title">자음 친구</h2>
              <div className="tile-grid consonant-grid">
                {CONSONANTS.map((c) => (
                  <button
                    key={c.char}
                    type="button"
                    onClick={() => handleSelectConsonant(c)}
                    className={`letter-tile consonant-tile ${
                      selectedConsonant.char === c.char ? 'is-selected' : ''
                    }`}
                  >
                    {c.char}
                  </button>
                ))}
              </div>
            </section>

            <section className="picker-section">
              <h2 className="picker-title vowel-title">모음 친구</h2>
              <div className="tile-grid vowel-grid">
                {visibleVowels.map((v) => (
                  <button
                    key={v.char}
                    type="button"
                    onClick={() => handleSelectVowel(v)}
                    className={`letter-tile vowel-tile ${
                      selectedVowel.char === v.char ? 'is-selected' : ''
                    }`}
                  >
                    {v.char}
                  </button>
                ))}
              </div>
            </section>
          </aside>

          {/* 중앙: 합체 배너 + 색칠 캔버스 */}
          <section className="stage-panel">
            <CombineStage
              consonant={selectedConsonant}
              vowel={selectedVowel}
              syllable={currentSyllable}
              justCombined={justCombined}
              onReplaySound={() =>
                speakCombination(
                  selectedConsonant.phonetic,
                  selectedVowel.phonetic,
                  currentSyllable
                )
              }
            />

            <ColoringCanvas
              consonant={selectedConsonant}
              vowel={selectedVowel}
              syllable={currentSyllable}
              mode={coloringMode}
              activeBrush={activeBrush}
              onStepComplete={handleStepComplete}
            />
          </section>

          {/* 오른쪽: 크레파스 팔레트 */}
          <aside className="palette-panel" aria-label="크레파스 색상 선택">
            <h2 className="palette-title">크레파스</h2>
            <div className="crayon-list">
              {CRAYON_COLORS.map((brush) => (
                <button
                  key={brush.id}
                  type="button"
                  onClick={() => {
                    playPop(700);
                    setActiveBrush(brush);
                  }}
                  aria-label={brush.label}
                  className={`crayon-btn ${brush.isRainbow ? 'is-rainbow' : ''} ${
                    activeBrush.id === brush.id ? 'is-selected' : ''
                  }`}
                  style={brush.isRainbow ? undefined : { backgroundColor: brush.hex }}
                >
                  <span className="crayon-tip" />
                  <span className="crayon-label">{brush.label}</span>
                </button>
              ))}
            </div>
          </aside>
        </main>
      )}
    </div>
  );
}

export default App;
