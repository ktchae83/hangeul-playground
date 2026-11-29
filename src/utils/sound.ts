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

let audioCtx: AudioContext | null = null;
let speechAudioEl: HTMLAudioElement | null = null;
let speechUnlocked = false;
let unlockUtterance: SpeechSynthesisUtterance | null = null;
// Chrome에서 발화 도중 GC로 끊기는 문제를 막기 위해 현재 발화 객체를 모듈 변수에 보관
let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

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

/* ---------------- 음성 합성 잠금 해제 ---------------- */

function unlockSpeech(): void {
  if (speechUnlocked || !hasSpeech) return;
  speechUnlocked = true;
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) return;
  // iOS Safari / 크롬: 첫 발화는 반드시 사용자 제스처 안에서 호출되어야
  // 이후 타이머·useEffect·드래그 중 발화도 허용됨
  try {
    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.volume = 0;
    utterance.lang = 'ko-KR';
    unlockUtterance = utterance;
    activeUtterance = utterance;
    synth.speak(utterance);
  } catch {
    // ignore
  }
}

function handleUserGesture(): void {
  setPlaybackAudioSession();
  unlockWebAudio();
  unlockSpeech();
}

if (hasWindow) {
  // 사용자 활성화(user activation)로 인정되는 이벤트만 사용. touchstart / 터치 pointerdown은 iOS에서 인정되지 않음.
  // capture 단계에서 실행해 버튼 핸들러보다 먼저 오디오를 깨움
  const gestureOptions: AddEventListenerOptions = { capture: true, passive: true };
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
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

function playNotes(notes: WavNote[]): void {
  if (!hasWindow) return;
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

export function playHtmlAudioChime(): void {
  playNotes([{ freq: 660, delay: 0, duration: 0.2, volume: 0.45 }]);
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

export function playSparkle(): void {
  playNotes([
    { freq: 587.33, delay: 0, duration: 0.16, volume: 0.3 },
    { freq: 783.99, delay: 0.07, duration: 0.18, volume: 0.3 },
    { freq: 1046.5, delay: 0.14, duration: 0.24, volume: 0.34 },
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

export function playGentleTryAgain(): void {
  playNotes([
    { freq: 340, delay: 0, duration: 0.1, volume: 0.28 },
    { freq: 280, delay: 0.08, duration: 0.14, volume: 0.26 },
  ]);
}

/* ---------------- 한국어 음성 ---------------- */

function speakWithWebSpeech(text: string, rate = 0.85): void {
  if (!hasSpeech) return;
  const synth = window.speechSynthesis;

  // 잠금 해제용 무음 발화만 대기 중이면 cancel 하지 않음 (iOS에서 cancel 직후 speak 누락 방지)
  const onlyUnlockQueued = activeUtterance !== null && activeUtterance === unlockUtterance;
  if ((synth.speaking || synth.pending) && !onlyUnlockQueued) {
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
  const koVoice = findKoreanVoice();
  if (koVoice) {
    utterance.voice = koVoice;
  }
  const clear = () => {
    if (activeUtterance === utterance) activeUtterance = null;
  };
  utterance.onend = clear;
  utterance.onerror = clear;

  activeUtterance = utterance;
  synth.speak(utterance);
}

export function cancelSpeech(): void {
  if (speechAudioEl) {
    speechAudioEl.pause();
    speechAudioEl.currentTime = 0;
  }
  if (hasSpeech) {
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

export function getAudioDiagnostics(): string {
  if (import.meta.env.DEV) return 'Yuna 음성 (개발 서버)';
  if (!hasSpeech) return '음성 미지원 브라우저';
  refreshVoices();
  if (cachedVoices.length === 0) return '소리 OK';
  return findKoreanVoice() ? '한국어 음성 OK' : '한국어 음성 없음';
}
