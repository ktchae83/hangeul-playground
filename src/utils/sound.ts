interface WavNote {
  freq: number;
  delay: number;
  duration: number;
  volume?: number;
}

const sfxCache = new Map<string, string>();
let speechAudioEl: HTMLAudioElement | null = null;

function createNotesWavUrl(notes: WavNote[]): string {
  const sampleRate = 22050;
  const totalDuration = Math.max(...notes.map((n) => n.delay + n.duration), 0.15);
  const numSamples = Math.ceil(sampleRate * totalDuration);
  const mix = new Float32Array(numSamples);

  for (const note of notes) {
    const startSample = Math.floor(note.delay * sampleRate);
    const lenSamples = Math.floor(note.duration * sampleRate);
    const vol = note.volume ?? 0.35;
    for (let i = 0; i < lenSamples; i++) {
      const idx = startSample + i;
      if (idx >= numSamples) break;
      const t = i / sampleRate;
      const env = Math.max(0, 1 - t / note.duration);
      mix[idx] += Math.sin(2 * Math.PI * note.freq * t) * env * vol;
    }
  }

  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, mix[i]));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function playNotes(cacheKey: string, notes: WavNote[]): void {
  if (typeof window === 'undefined') return;
  let url = sfxCache.get(cacheKey);
  if (!url) {
    url = createNotesWavUrl(notes);
    sfxCache.set(cacheKey, url);
  }
  const audio = new Audio(url);
  audio.volume = 1;
  void audio.play().catch(() => {});
}

export function playHtmlAudioChime(): void {
  playNotes('chime', [{ freq: 660, delay: 0, duration: 0.2, volume: 0.45 }]);
}

export function playPop(pitch = 520): void {
  playNotes(`pop-${pitch}`, [{ freq: pitch, delay: 0, duration: 0.09, volume: 0.35 }]);
}

export function playMagnetSnap(): void {
  playNotes('magnet', [
    { freq: 440, delay: 0, duration: 0.12, volume: 0.32 },
    { freq: 660, delay: 0.06, duration: 0.14, volume: 0.35 },
  ]);
}

export function playSparkle(): void {
  playNotes('sparkle', [
    { freq: 587.33, delay: 0, duration: 0.16, volume: 0.3 },
    { freq: 783.99, delay: 0.07, duration: 0.18, volume: 0.3 },
    { freq: 1046.5, delay: 0.14, duration: 0.24, volume: 0.34 },
  ]);
}

export function playCelebration(): void {
  playNotes('celebrate', [
    { freq: 523.25, delay: 0, duration: 0.18, volume: 0.32 },
    { freq: 659.25, delay: 0.09, duration: 0.18, volume: 0.32 },
    { freq: 783.99, delay: 0.18, duration: 0.18, volume: 0.32 },
    { freq: 1046.5, delay: 0.27, duration: 0.34, volume: 0.38 },
  ]);
}

export function playGentleTryAgain(): void {
  playNotes('try-again', [
    { freq: 340, delay: 0, duration: 0.1, volume: 0.28 },
    { freq: 280, delay: 0.08, duration: 0.14, volume: 0.26 },
  ]);
}

export function cancelSpeech(): void {
  if (speechAudioEl) {
    speechAudioEl.pause();
    speechAudioEl.currentTime = 0;
  }
}

export function speakKorean(text: string, _rate = 0.85): void {
  if (typeof window === 'undefined') return;
  if (!speechAudioEl) {
    speechAudioEl = new Audio();
  }
  speechAudioEl.pause();
  speechAudioEl.src = `/api/tts?text=${encodeURIComponent(text)}`;
  speechAudioEl.volume = 1;
  void speechAudioEl.play().catch(() => {
    // /api/tts가 없는 정적 배포 환경일 경우 브라우저 TTS로 폴백
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ko-KR';
      utterance.rate = 0.85;
      window.speechSynthesis.speak(utterance);
    }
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
  return 'Yuna TTS + HTMLAudio';
}
