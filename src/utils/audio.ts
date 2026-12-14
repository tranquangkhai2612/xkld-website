// Web Audio API & Web Speech API Sound Synthesis for Zen Dojo

class SoundEffects {
  private ctx: AudioContext | null = null;
  private soundEnabled: boolean = true;
  private speechEnabled: boolean = true;
  private speechTimeoutId: number | null = null;
  private speechSessionId: number = 0;
  private currentAudio: HTMLAudioElement | null = null;
  private ttsAudioCache: Map<string, string> = new Map();

  constructor() {
    // AudioContext will be initialized on first user interaction; prime speech voices list
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    }
  }

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
  }

  public isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  public setSpeechEnabled(enabled: boolean) {
    this.speechEnabled = enabled;
  }

  public isSpeechEnabled(): boolean {
    return this.speechEnabled;
  }

  /**
   * Resonant wooden temple block (Mokugyo 木魚) sound
   * Warm, organic, soothing feedback for correct answers
   */
  public playCorrectSound() {
    if (!this.soundEnabled) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;

      // Primary body tone (sine wave decaying rapidly)
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.12);

      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);

      // Higher harmonic wood crack
      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      clickOsc.type = 'sine';
      clickOsc.frequency.setValueAtTime(1160, now);
      clickOsc.frequency.exponentialRampToValueAtTime(500, now + 0.05);

      clickGain.gain.setValueAtTime(0.25, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      clickOsc.connect(clickGain);
      clickGain.connect(this.ctx.destination);
      clickOsc.start(now);
      clickOsc.stop(now + 0.09);
    } catch {
      // Audio fallback silent
    }
  }

  /**
   * Shimmering Zen temple bell (Suzu / Rin 鈴) sound
   * Celebrates streaks and mastery milestones
   */
  public playStreakSound() {
    if (!this.soundEnabled) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const frequencies = [880, 1320, 1760];

      frequencies.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);

        gain.gain.setValueAtTime(0.2 / (idx + 1), now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

        osc.connect(gain);
        gain.connect(this.ctx!.destination);

        osc.start(now + idx * 0.06);
        osc.stop(now + 0.75);
      });
    } catch {
      // ignore
    }
  }

  /**
   * Gentle, soft low gong (Kane 鐘) tone
   * Non-punitive, contemplative indicator for wrong answer
   */
  public playIncorrectSound() {
    if (!this.soundEnabled) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.35);

      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.42);
    } catch {
      // ignore
    }
  }

  /**
   * Cancel any active Japanese speech synthesis, HTMLAudio playback, and pending repeat timers
   */
  public cancelSpeech() {
    this.speechSessionId++;
    if (this.speechTimeoutId !== null) {
      window.clearTimeout(this.speechTimeoutId);
      this.speechTimeoutId = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.pause();
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  private getVoiceForLang(langPrefix: string): SpeechSynthesisVoice | undefined {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return undefined;
    }
    const voices = window.speechSynthesis.getVoices();
    const lower = langPrefix.toLowerCase();
    return voices.find((v) => v.lang.toLowerCase().startsWith(lower));
  }

  private async resolveTtsAudioSrc(text: string, lang: string): Promise<string | null> {
    const cacheKey = `${lang}:${text}`;
    const cached = this.ttsAudioCache.get(cacheKey);
    if (cached) return cached;

    const win = window as unknown as {
      __TAURI__?: {
        core?: {
          invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
        };
      };
    };

    if (win.__TAURI__?.core) {
      try {
        const bytes = await win.__TAURI__.core.invoke<number[]>('fetch_tts_audio', {
          text,
          lang,
        });
        if (Array.isArray(bytes) && bytes.length > 0) {
          const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/mpeg' });
          const objectUrl = URL.createObjectURL(blob);
          this.ttsAudioCache.set(cacheKey, objectUrl);
          return objectUrl;
        }
      } catch {
        // Fall through to direct URL
      }
    }

    return `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;
  }

  private async playTtsAudioRepeated(
    cleanText: string,
    lang: string,
    count: number,
    delayBetweenMs: number,
    sessionId: number
  ) {
    const src = await this.resolveTtsAudioSrc(cleanText, lang);
    if (!src || this.speechSessionId !== sessionId) return;

    let remaining = count;

    const playIteration = () => {
      if (this.speechSessionId !== sessionId || remaining <= 0) return;

      try {
        const audio = new Audio(src);
        this.currentAudio = audio;

        const handleDone = () => {
          if (this.speechSessionId !== sessionId) return;
          remaining--;
          if (remaining > 0) {
            this.speechTimeoutId = window.setTimeout(playIteration, delayBetweenMs);
          }
        };

        audio.onended = handleDone;
        audio.onerror = handleDone;
        void audio.play().catch(() => {
          // Autoplay or playback blocked
        });
      } catch {
        // ignore
      }
    };

    playIteration();
  }

  /**
   * Pronounce Japanese character or phrase using native SpeechSynthesis once
   */
  public speakJapanese(text: string) {
    this.speakJapaneseRepeated(text, 1);
  }

  /**
   * Pronounce Japanese character or phrase repeating N times with a natural pause between repetitions.
   * Falls back to fetched TTS MP3 audio when no local Japanese OS voice is installed (e.g. Edge WebView2 on Windows).
   */
  public speakJapaneseRepeated(text: string, count: number = 3, delayBetweenMs: number = 500) {
    if (!this.speechEnabled || typeof window === 'undefined') {
      return;
    }

    this.cancelSpeech();
    const sessionId = this.speechSessionId;

    // Clean text: strip leading tildes, take first alternative if slashes exist
    let clean = text.trim();
    if (clean.includes('/')) {
      clean = clean.split('/')[0].trim();
    }
    clean = clean.replace(/^[～~]/, '').trim();
    if (!clean) return;

    const jaVoice = this.getVoiceForLang('ja');
    if (!jaVoice) {
      void this.playTtsAudioRepeated(clean, 'ja', count, delayBetweenMs, sessionId);
      return;
    }

    let remaining = count;

    const speakIteration = () => {
      if (this.speechSessionId !== sessionId || remaining <= 0) return;

      try {
        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.lang = 'ja-JP';
        utterance.rate = 0.86; // Measured, natural pace for clear pronunciation
        utterance.pitch = 1.0;
        utterance.voice = jaVoice;

        const handleDone = () => {
          if (this.speechSessionId !== sessionId) return;
          remaining--;
          if (remaining > 0) {
            this.speechTimeoutId = window.setTimeout(speakIteration, delayBetweenMs);
          }
        };

        utterance.onend = handleDone;
        utterance.onerror = handleDone;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Fallback
      }
    };

    speakIteration();
  }

  /**
   * Speak a Japanese word followed by its translation, then invoke onDone
   */
  public speakBilingualStep(
    jaText: string,
    translationText: string,
    onDone: () => void,
    pauseBetweenMs: number = 350,
    pauseAfterMs: number = 650
  ) {
    if (!this.speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    this.cancelSpeech();
    const sessionId = this.speechSessionId;

    let cleanJa = jaText.trim();
    if (cleanJa.includes('/')) {
      cleanJa = cleanJa.split('/')[0].trim();
    }
    cleanJa = cleanJa.replace(/^[～~]/, '').trim();

    const cleanMeaning = translationText.trim();
    const voices = window.speechSynthesis.getVoices();
    const jaVoice = voices.find((v) => v.lang.startsWith('ja') || v.lang.includes('JP'));
    const enVoice = voices.find((v) => v.lang.startsWith('en'));

    const finishStep = () => {
      if (this.speechSessionId !== sessionId) return;
      this.speechTimeoutId = window.setTimeout(() => {
        if (this.speechSessionId !== sessionId) return;
        onDone();
      }, pauseAfterMs);
    };

    const speakTranslation = () => {
      if (this.speechSessionId !== sessionId) return;
      if (!cleanMeaning) {
        finishStep();
        return;
      }

      try {
        const meaningUtterance = new SpeechSynthesisUtterance(cleanMeaning);
        meaningUtterance.lang = 'en-US';
        meaningUtterance.rate = 0.95;
        meaningUtterance.pitch = 1.0;
        if (enVoice) {
          meaningUtterance.voice = enVoice;
        }
        meaningUtterance.onend = finishStep;
        meaningUtterance.onerror = finishStep;
        window.speechSynthesis.speak(meaningUtterance);
      } catch {
        finishStep();
      }
    };

    if (!cleanJa) {
      speakTranslation();
      return;
    }

    try {
      const jaUtterance = new SpeechSynthesisUtterance(cleanJa);
      jaUtterance.lang = 'ja-JP';
      jaUtterance.rate = 0.86;
      jaUtterance.pitch = 1.0;
      if (jaVoice) {
        jaUtterance.voice = jaVoice;
      }

      const nextAfterJa = () => {
        if (this.speechSessionId !== sessionId) return;
        this.speechTimeoutId = window.setTimeout(speakTranslation, pauseBetweenMs);
      };

      jaUtterance.onend = nextAfterJa;
      jaUtterance.onerror = nextAfterJa;
      window.speechSynthesis.speak(jaUtterance);
    } catch {
      speakTranslation();
    }
  }
}

export const soundFx = new SoundEffects();
