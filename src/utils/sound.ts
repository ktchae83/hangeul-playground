interface WavNote {
  freq: number;
  delay: number;
  duration: number;
  volume?: number;
}

let audioCtx: AudioContext | null = null;
let speechAudioEl: HTMLAudioElement | null = null;
let unlockListenersAttached = false;

function setPlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession && nav.audioSession.type !== 'playback') {
    try {
      nav.audioSession.type = 'playback';
    } catch {
      // Ignore if browser disallows changing audioSession
    }
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  return audioCtx;
}

function unlockAudio(): void {
  setPlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  // Play a 1-sample silent buffer to unlock Web Audio on iOS Safari
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore
  }
}

if (typeof window !== 'undefined' && !unlockListenersAttached) {
  unlockListenersAttached = true;
  const handleFirstGesture = () => {
    unlockAudio();
  };
  window.addEventListener('touchstart', handleFirstGesture, { passive: true, once: true });
  window.addEventListener('pointerdown', handleFirstGesture, { passive: true, once: true });
  window.addEventListener('click', handleFirstGesture, { passive: true, once: true });
}

function playNotes(notes: WavNote[]): void {
  if (typeof window === 'undefined') return;
  setPlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  for (const note of notes) {
    const startTime = now + note.delay;
    const stopTime = startTime + note.duration;
    const vol = note.volume ?? 0.35;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq, startTime);

    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, stopTime);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(stopTime + 0.01);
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

function speakWithWebSpeech(text: string, rate = 0.85): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) {
    synth.cancel();
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ko-KR';
  utterance.rate = rate;
  const voices = synth.getVoices();
  const koVoice =
    voices.find((v) => v.lang.toLowerCase().startsWith('ko') && v.localService) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('ko'));
  if (koVoice) {
    utterance.voice = koVoice;
  }
  synth.speak(utterance);
}

export function cancelSpeech(): void {
  if (speechAudioEl) {
    speechAudioEl.pause();
    speechAudioEl.currentTime = 0;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakKorean(text: string, rate = 0.85): void {
  if (typeof window === 'undefined') return;
  setPlaybackAudioSession();

  // 정적 배포(GitHub Pages 등)에서는 iOS Safari 사용자 제스처 컨텍스트 유지를 위해 동기적으로 브라우저 TTS 실행
  if (!import.meta.env.DEV) {
    speakWithWebSpeech(text, rate);
    return;
  }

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
  const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
  if (import.meta.env.DEV) {
    return 'Yuna TTS + WebAudio';
  }
  return hasSpeech ? 'WebAudio + 음성합성' : 'WebAudio (음성 미지원)';
}
