/**
 * CineCode Studio — Real Multi-Track Audio Studio Engine
 * Mengelola 3 kanal audio terpisah dengan auto-ducking & MediaStream export:
 *  1. Narasi TTS (Gemini TTS WAV AudioBuffer nyata, fallback SpeechSynthesis id-ID)
 *  2. Musik Latar (Lyria MP3 AudioBuffer nyata, fallback Musical Rhodes/Marimba Sequencer — TANPA dengung!)
 *  3. Efek Suara SFX (whoosh, pop-click, sparkle-ting, paper-flip, aha-ding, bounce)
 */
window.CineCodeAudioStudio = class CineCodeAudioStudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.narrationGain = null;
    this.narrationAnalyser = null;
    this.narrationFreqData = null;
    this.exportDest = null;

    this.enabled = {
      master: true,
      tts: true,
      bgm: true,
      sfx: true
    };

    this.bgmBuffer = null;
    this.bgmSource = null;
    this.ttsBuffers = new Map();
    this.activeTtsSource = null;
    this.activeSceneSpoken = -1;
    this.isNarrationSpeaking = false;

    this.sequencerTimer = null;
    this.sequencerStep = 0;
    this.isPlaying = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.95;

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.24;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.45;

      this.narrationGain = this.ctx.createGain();
      this.narrationGain.gain.value = 1.0;

      this.narrationAnalyser = this.ctx.createAnalyser();
      this.narrationAnalyser.fftSize = 128;
      this.narrationFreqData = new Uint8Array(this.narrationAnalyser.frequencyBinCount);

      this.exportDest = this.ctx.createMediaStreamDestination();

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.narrationGain.connect(this.narrationAnalyser);
      this.narrationAnalyser.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.exportDest);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.applyGains();
    return this.ctx;
  }

  getExportAudioStream() {
    this.ensureContext();
    return this.exportDest ? this.exportDest.stream : null;
  }

  applyGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.enabled.master ? 0.95 : 0;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);

    const bgmTarget = this.enabled.bgm ? (this.isNarrationSpeaking ? 0.13 : 0.28) : 0;
    this.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(this.enabled.sfx ? 0.48 : 0, now, 0.04);
    this.narrationGain.gain.setTargetAtTime(this.enabled.tts ? 1.0 : 0, now, 0.04);
  }

  setChannelEnabled(channel, val) {
    this.enabled[channel] = Boolean(val);
    if (channel === 'tts' && !val) this.stopNarration();
    this.applyGains();
  }

  async loadProjectAudio(project) {
    this.stopAll();
    this.bgmBuffer = null;
    this.ttsBuffers.clear();
    this.activeSceneSpoken = -1;

    const bp = project?.blueprint;
    if (!bp) return;

    // Decode Lyria BGM jika tersedia
    if (bp.lyriaAudioUrl) {
      try {
        const ctx = this.ensureContext();
        const res = await fetch(bp.lyriaAudioUrl);
        const arr = await res.arrayBuffer();
        this.bgmBuffer = await ctx.decodeAudioData(arr);
      } catch {
        this.bgmBuffer = null;
      }
    }

    // Decode TTS WAV per scene jika tersedia dari Gemini TTS
    const scenes = bp.scenes || [];
    for (const sc of scenes) {
      if (sc.ttsAudioUrl) {
        try {
          const ctx = this.ensureContext();
          const res = await fetch(sc.ttsAudioUrl);
          const arr = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(arr);
          this.ttsBuffers.set(sc.id, buf);
        } catch {
          // Will fallback to SpeechSynthesis id-ID
        }
      }
    }
  }

  startBgm() {
    this.stopBgm();
    if (!this.enabled.master || !this.enabled.bgm) return;
    const ctx = this.ensureContext();

    // 1. Jika ada track asli dari Lyria API, putar secara loop
    if (this.bgmBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.bgmBuffer;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start(0);
      this.bgmSource = src;
      return;
    }

    // 2. Fallback Musical Sequencer (Warm Marimba + Electric Piano Chords + Soft Pulse — 0% dengung!)
    const chords = [
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [196.00, 246.94, 293.66, 392.00]  // G6
    ];
    const melodyPattern = [523.25, 659.25, 587.33, 783.99, 659.25, 523.25, 440.00, 587.33];
    this.sequencerStep = 0;

    const triggerStep = () => {
      if (!this.isPlaying || !this.enabled.master || !this.enabled.bgm) return;
      const now = ctx.currentTime;
      const step = this.sequencerStep++;
      const chordIdx = Math.floor(step / 8) % chords.length;
      const chord = chords[chordIdx];

      // Tiap ketukan bar pertama: mainkan akor lembut bergaya Rhodes/Pad pendek (ADSR halus, tidak mendengung)
      if (step % 8 === 0) {
        chord.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.025);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1100, now);

          gain.gain.setValueAtTime(0.0001, now + i * 0.025);
          gain.gain.linearRampToValueAtTime(0.085, now + i * 0.025 + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.85);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.bgmGain);
          osc.start(now + i * 0.025);
          osc.stop(now + 1.9);
        });
      }

      // Tiap ketukan ke-2: petikan marimba ceria
      if (step % 2 === 0) {
        const note = melodyPattern[(step / 2) % melodyPattern.length];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);
        osc.connect(gain);
        gain.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.35);
      }

      // Soft muted shaker / percussive pulse di ketukan ganjil
      if (step % 4 === 2) {
        const bufferSize = Math.floor(ctx.sampleRate * 0.045);
        const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 4800;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.04, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.bgmGain);
        src.start(now);
      }
    };

    triggerStep();
    this.sequencerTimer = setInterval(triggerStep, 260);
  }

  stopBgm() {
    if (this.sequencerTimer) {
      clearInterval(this.sequencerTimer);
      this.sequencerTimer = null;
    }
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // Ignore
      }
      this.bgmSource = null;
    }
  }

  stopNarration() {
    if (this.activeTtsSource) {
      try {
        this.activeTtsSource.stop();
        this.activeTtsSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeTtsSource = null;
    }
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.isNarrationSpeaking = false;
    this.applyGains();
  }

  playSceneNarration(scene, sceneIndex) {
    if (!scene || !this.enabled.master || !this.enabled.tts) return;
    if (this.activeSceneSpoken === sceneIndex) return;
    this.activeSceneSpoken = sceneIndex;
    this.stopNarration();

    const ctx = this.ensureContext();
    const buf = this.ttsBuffers.get(scene.id);

    // 1. Jika ada audio WAV nyata dari Gemini TTS
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.narrationGain);
      this.isNarrationSpeaking = true;
      this.applyGains();
      src.onended = () => {
        if (this.activeTtsSource === src) {
          this.activeTtsSource = null;
          this.isNarrationSpeaking = false;
          this.applyGains();
        }
      };
      src.start(0);
      this.activeTtsSource = src;
      return;
    }

    // 2. Fallback Bahasa Indonesia nyata via Web Speech API (selalu bersuara, tidak pernah bisu)
    if (window.speechSynthesis && scene.narration) {
      try {
        const utter = new SpeechSynthesisUtterance(scene.narration);
        utter.lang = 'id-ID';
        utter.rate = 1.04;
        utter.pitch = 1.02;
        const voices = window.speechSynthesis.getVoices();
        const idVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('id'));
        if (idVoice) utter.voice = idVoice;

        utter.onstart = () => {
          this.isNarrationSpeaking = true;
          this.applyGains();
        };
        utter.onend = () => {
          this.isNarrationSpeaking = false;
          this.applyGains();
        };
        utter.onerror = () => {
          this.isNarrationSpeaking = false;
          this.applyGains();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore
      }
    }
  }

  // Energi suara narasi 0..1 untuk sinkronisasi gerak mulut / bounce karakter
  getNarrationEnergy(fallbackTimeSec = 0) {
    if (!this.isNarrationSpeaking) return 0;
    if (this.narrationAnalyser && this.activeTtsSource) {
      this.narrationAnalyser.getByteFrequencyData(this.narrationFreqData);
      let sum = 0;
      for (let i = 0; i < this.narrationFreqData.length; i++) sum += this.narrationFreqData[i];
      return Math.min(1, (sum / (this.narrationFreqData.length * 110)));
    }
    // Saat memakai SpeechSynthesis, hasilkan ritme silabel alami
    return 0.35 + 0.55 * Math.abs(Math.sin(fallbackTimeSec * 14.5) * Math.cos(fallbackTimeSec * 6.2));
  }

  playSfx(cue = 'pop-click') {
    if (!this.enabled.master || !this.enabled.sfx) return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const c = String(cue || 'pop-click').toLowerCase();

    if (c.includes('whoosh') || c.includes('swipe') || c.includes('trans')) {
      const len = Math.floor(ctx.sampleRate * 0.28);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.28);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      return;
    }

    if (c.includes('sparkle') || c.includes('ting') || c.includes('aha') || c.includes('ding')) {
      const freqs = c.includes('aha') || c.includes('ding') ? [784, 1046.5, 1568] : [1174.66, 1567.98, 2093];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.055);
        g.gain.setValueAtTime(0.001, now + idx * 0.055);
        g.gain.linearRampToValueAtTime(0.24, now + idx * 0.055 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.42);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.45);
      });
      return;
    }

    if (c.includes('paper') || c.includes('flip')) {
      const len = Math.floor(ctx.sampleRate * 0.16);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      return;
    }

    // Default: Pop / Click / Bounce UI
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  startPlayback() {
    this.isPlaying = true;
    this.activeSceneSpoken = -1;
    this.ensureContext();
    this.startBgm();
  }

  stopAll() {
    this.isPlaying = false;
    this.activeSceneSpoken = -1;
    this.stopBgm();
    this.stopNarration();
  }
};
