export type ConsonantReadMode = 'name' | 'phonetic';

interface WavNote {
  freq: number;
  delay: number;
  duration: number;
  volume?: number;
}

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

const hasWindow = typeof window !== 'undefined';
const hasSpeech =
  hasWindow && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

const isIOS =
  hasWindow &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

let audioCtx: AudioContext | null = null;
let crayonNoiseBuffer: AudioBuffer | null = null;
let lastScratchAt = 0;
let sfxEnabled = true;
let lastPraiseIndex = -1;
let speechAudioEl: HTMLAudioElement | null = null;
// Chrome에서 발화 도중 GC로 끊기는 문제를 막기 위해 현재 발화 객체를 모듈 변수에 보관
let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let lastSpeechStatus = '';

/* ---------------- 음성 목록 (비동기 로딩 대응) ---------------- */

function normalizeLang(lang: string): string {
  // 일부 안드로이드 크롬/삼성 인터넷은 'ko_KR' 형식으로 반환
  return (lang || '').toLowerCase().replace('_', '-');
}

function refreshVoices(): void {
  if (!hasSpeech) return;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      cachedVoices = voices;
    }
  } catch {
    // ignore
  }
}

function findKoreanVoice(): SpeechSynthesisVoice | null {
  if (cachedVoices.length === 0) refreshVoices();
  const koVoices = cachedVoices.filter((v) => normalizeLang(v.lang).startsWith('ko'));
  return koVoices.find((v) => v.localService) || koVoices[0] || null;
}

/* ---------------- Web Audio (효과음) ---------------- */

function setPlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as AudioSessionNavigator;
  // iOS 16.4+ Safari: 무음 스위치가 켜져 있어도 효과음이 들리도록 재생 세션으로 전환
  if (nav.audioSession && nav.audioSession.type !== 'playback') {
    try {
      nav.audioSession.type = 'playback';
    } catch {
      // ignore
    }
  }
}

function getAudioContext(): AudioContext | null {
  if (!hasWindow) return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

function resumeAudioContext(): void {
  const ctx = getAudioContext();
  // iOS는 전화/백그라운드 전환 후 'interrupted' 상태가 될 수 있으므로 running이 아니면 모두 재개 시도
  if (ctx && ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
  }
}

function unlockWebAudio(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'running') return;
  resumeAudioContext();
  // iOS Safari 잠금 해제를 위한 1샘플 무음 재생
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

function handleUserGesture(): void {
  setPlaybackAudioSession();
  unlockWebAudio();
}

if (hasWindow) {
  // capture 단계에서 버튼 핸들러보다 먼저 Web Audio를 깨움 (pointerdown 즉시 반응 대응 포함)
  const gestureOptions: AddEventListenerOptions = { capture: true, passive: true };
  for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, handleUserGesture, gestureOptions);
  }

  if (hasSpeech) {
    refreshVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
    } else {
      synth.onvoiceschanged = refreshVoices;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelSpeech();
    } else {
      resumeAudioContext();
    }
  });
}

function playNotes(notes: WavNote[], bypassMute = false): void {
  if (!hasWindow) return;
  if (!bypassMute && !sfxEnabled) return;
  setPlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return;
  resumeAudioContext();

  try {
    const now = ctx.currentTime;
    for (const note of notes) {
      const startTime = now + note.delay;
      const stopTime = startTime + note.duration;
      const vol = note.volume ?? 0.35;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, startTime);

      // 짧은 어택으로 '틱' 잡음 방지
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(vol, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(stopTime + 0.02);
    }
  } catch {
    // ignore
  }
}

export function setSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
}

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

export function playHtmlAudioChime(): void {
  playNotes([{ freq: 660, delay: 0, duration: 0.2, volume: 0.45 }], true);
}

export function playCrayonScratch(): void {
  if (!hasWindow || !sfxEnabled) return;
  const nowMs = Date.now();
  if (nowMs - lastScratchAt < 85) return;
  lastScratchAt = nowMs;

  setPlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return;
  resumeAudioContext();

  try {
    if (!crayonNoiseBuffer || crayonNoiseBuffer.sampleRate !== ctx.sampleRate) {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.6;
      }
      crayonNoiseBuffer = buffer;
    }

    const startTime = ctx.currentTime;
    const stopTime = startTime + 0.055;

    const source = ctx.createBufferSource();
    source.buffer = crayonNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100 + Math.random() * 450, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.055, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(startTime);
    source.stop(stopTime + 0.01);
  } catch {
    // ignore
  }
}

export function playPop(pitch = 520): void {
  playNotes([{ freq: pitch, delay: 0, duration: 0.09, volume: 0.35 }]);
}

export function playMagnetSnap(): void {
  playNotes([
    { freq: 440, delay: 0, duration: 0.12, volume: 0.32 },
    { freq: 660, delay: 0.06, duration: 0.14, volume: 0.35 },
  ]);
}

export function playCelebration(): void {
  playNotes([
    { freq: 523.25, delay: 0, duration: 0.18, volume: 0.32 },
    { freq: 659.25, delay: 0.09, duration: 0.18, volume: 0.32 },
    { freq: 783.99, delay: 0.18, duration: 0.18, volume: 0.32 },
    { freq: 1046.5, delay: 0.27, duration: 0.34, volume: 0.38 },
  ]);
}

/* ---------------- 한국어 음성 ---------------- */

function speakWithWebSpeech(text: string, rate = 0.85): void {
  if (!hasSpeech) return;
  const synth = window.speechSynthesis;

  if (synth.speaking || synth.pending) {
    synth.cancel();
  }
  // 안드로이드 크롬: 백그라운드 복귀 후 paused 상태로 멈추는 버그 대응
  if (synth.paused) {
    synth.resume();
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ko-KR';
  utterance.rate = rate;
  utterance.volume = 1;

  // iOS Safari에서는 utterance.voice 지정 시 일부 음성에서 무음/실패가 발생할 수 있어 lang만 지정
  if (!isIOS) {
    const koVoice = findKoreanVoice();
    if (koVoice) {
      utterance.voice = koVoice;
    }
  }

  utterance.onstart = () => {
    lastSpeechStatus = '한국어 음성 OK';
  };
  utterance.onend = () => {
    if (activeUtterance === utterance) activeUtterance = null;
  };
  utterance.onerror = (ev) => {
    lastSpeechStatus = `음성 오류(${ev.error || 'unknown'})`;
    if (activeUtterance === utterance) activeUtterance = null;
  };

  activeUtterance = utterance;
  synth.speak(utterance);
}

export function cancelSpeech(): void {
  if (speechAudioEl) {
    speechAudioEl.pause();
    speechAudioEl.currentTime = 0;
  }
  if (hasSpeech && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
    window.speechSynthesis.cancel();
  }
  activeUtterance = null;
}

export function speakKorean(text: string, rate = 0.85): void {
  if (!hasWindow) return;
  setPlaybackAudioSession();

  // 정적 배포(GitHub Pages)에서는 사용자 제스처 컨텍스트 유지를 위해 동기적으로 브라우저 TTS 실행
  if (!import.meta.env.DEV) {
    speakWithWebSpeech(text, rate);
    return;
  }

  // 개발 서버: macOS Yuna 음성(/api/tts) 우선, 실패 시 브라우저 TTS
  if (!speechAudioEl) {
    speechAudioEl = new Audio();
  }
  speechAudioEl.pause();
  speechAudioEl.src = `/api/tts?text=${encodeURIComponent(text)}`;
  speechAudioEl.volume = 1;
  void speechAudioEl.play().catch(() => {
    speakWithWebSpeech(text, rate);
  });
}

export function speakCombination(
  consonantPhonetic: string,
  vowelPhonetic: string,
  syllable: string
): void {
  speakKorean(`${consonantPhonetic}, ${vowelPhonetic}, ${syllable}!`);
}

const PRAISE_TAILS = ['정말 잘했어!', '최고야!', '멋져요!', '참 잘했어요!'];

export function pickPraisePhrase(syllable: string, word?: string): string {
  let idx = Math.floor(Math.random() * PRAISE_TAILS.length);
  if (idx === lastPraiseIndex) {
    idx = (idx + 1) % PRAISE_TAILS.length;
  }
  lastPraiseIndex = idx;
  const tail = PRAISE_TAILS[idx];
  return word ? `${syllable}! ${word}! ${tail}` : `${syllable}! ${tail}`;
}

export function getAudioDiagnostics(): string {
  if (import.meta.env.DEV) return 'Yuna 음성 (개발 서버)';
  if (!hasSpeech) return '음성 미지원 브라우저';
  if (lastSpeechStatus) return lastSpeechStatus;
  refreshVoices();
  if (cachedVoices.length === 0) return '소리 OK';
  return findKoreanVoice() ? '한국어 음성 OK' : '한국어 음성 없음';
}
