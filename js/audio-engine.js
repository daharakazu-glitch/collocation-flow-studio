// Packed Multi-Accent Neural Audio Engine (US / UK / JA .pack + WordBoundary Karaoke Sync)
// + Live Microphone Recorder, Frequency Waveform Visualizer & SpeechRecognition Pronunciation Scorer

const NOVELTY_VOICE_RE =
  /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph/i;

function normalizeWord(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9']/g, '');
}

export function tokenizeWords(text) {
  return String(text || '').split(/\s+/).filter(Boolean);
}

function alignTimings(displayText, rawTimings) {
  if (!Array.isArray(rawTimings) || !rawTimings.length) return [];
  const words = tokenizeWords(displayText);
  const aligned = [];
  let cursor = 0;
  for (let i = 0; i < words.length; i++) {
    const dw = normalizeWord(words[i]);
    if (!dw) continue;
    let found = -1;
    for (let j = cursor; j < Math.min(rawTimings.length, cursor + 4); j++) {
      const tw = normalizeWord(rawTimings[j][1]);
      if (tw && (tw === dw || dw.startsWith(tw) || tw.startsWith(dw))) {
        found = j;
        break;
      }
    }
    if (found !== -1) {
      aligned.push({ ms: rawTimings[found][0], wordIdx: i });
      cursor = found + 1;
    } else if (cursor < rawTimings.length) {
      aligned.push({ ms: rawTimings[cursor][0], wordIdx: i });
      cursor += 1;
    }
  }
  return aligned;
}

class CollocationAudioEngine {
  constructor() {
    this.synth = window.speechSynthesis || null;
    this.manifest = null;
    this.hasNeural = false;
    this.packCache = new Map();
    this.clipUrlCache = new Map();
    this.activeAudio = null;
    this.activeToken = 0;
    this._raf = null;
    this._waitResolver = null;
    this._manifestPromise = this._loadManifest();
  }

  async _loadManifest() {
    try {
      const res = await fetch('./audio/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && data.packed && data.clips) {
        this.manifest = data;
        this.hasNeural = true;
        return true;
      }
    } catch {
      // Fallback to browser TTS for offline file:// or custom items
    }
    return false;
  }

  async waitReady() {
    await this._manifestPromise;
    return this.hasNeural;
  }

  newSessionToken() {
    this.stop();
    return this.activeToken;
  }

  isTokenActive(token) {
    return token === this.activeToken;
  }

  stop() {
    this.activeToken += 1;
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    if (this._waitResolver) {
      const r = this._waitResolver;
      this._waitResolver = null;
      r(false);
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {}
      this.activeAudio = null;
    }
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {}
    }
  }

  wait(ms, token = this.activeToken) {
    if (token !== this.activeToken) return Promise.resolve(false);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this._waitResolver === cancelFn) this._waitResolver = null;
        resolve(token === this.activeToken);
      }, Math.max(0, ms));
      const cancelFn = (val) => {
        clearTimeout(timer);
        resolve(val);
      };
      this._waitResolver = cancelFn;
    });
  }

  async _getPack(group) {
    if (!this.packCache.has(group)) {
      const p = fetch(`./audio/${group}.pack`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      this.packCache.set(group, p);
    }
    return this.packCache.get(group);
  }

  async _resolveClipUrl(audioKey) {
    const entry = this.manifest?.clips?.[audioKey];
    if (!entry) return null;
    if (this.clipUrlCache.has(audioKey)) return this.clipUrlCache.get(audioKey);
    const [group, offset, length] = entry;
    const buf = await this._getPack(group);
    if (!buf || offset + length > buf.byteLength) return null;
    const blob = new Blob([buf.slice(offset, offset + length)], { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    this.clipUrlCache.set(audioKey, url);
    return url;
  }

  _pickFallbackVoice(langPrefix) {
    if (!this.synth) return null;
    const voices = this.synth.getVoices() || [];
    const candidates = voices.filter(
      (v) => v.lang && v.lang.toLowerCase().startsWith(langPrefix.toLowerCase()) && !NOVELTY_VOICE_RE.test(v.name)
    );
    return (
      candidates.find((v) => /Natural|Neural|Enhanced|Premium|Siri/i.test(v.name)) ||
      candidates[0] ||
      null
    );
  }

  buildAudioKey(item, part, accent = 'us') {
    if (!item || item.isCustom || Number(item.id) > 120) return null;
    const pad = String(item.id).padStart(3, '0');
    if (part === 'ja') return `ja/${pad}`;
    const acc = accent === 'uk' ? 'uk' : 'us';
    return part === 'col' ? `${acc}/${pad}_col` : `${acc}/${pad}_sent`;
  }

  async playSegment({
    audioKey = null,
    text = '',
    lang = 'us', // 'us' | 'uk' | 'ja'
    rate = 1.0,
    token = null,
    onWordIndex = null,
    onProgress = null,
  }) {
    const runToken = token !== null ? token : ++this.activeToken;
    if (runToken !== this.activeToken) return false;

    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
      } catch {}
      this.activeAudio = null;
    }
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {}
    }

    await this._manifestPromise;
    if (runToken !== this.activeToken) return false;

    if (this.hasNeural && audioKey) {
      const url = await this._resolveClipUrl(audioKey);
      if (runToken !== this.activeToken) return false;
      if (url) {
        return new Promise((resolve) => {
          const audio = new Audio(url);
          const clampedRate = Math.max(0.55, Math.min(1.5, Number(rate) || 1.0));
          audio.playbackRate = clampedRate;
          if ('preservesPitch' in audio) audio.preservesPitch = true;
          if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
          if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
          this.activeAudio = audio;

          const rawTimings = this.manifest?.timings?.[audioKey] || null;
          const aligned = rawTimings && text ? alignTimings(text, rawTimings) : [];
          let finished = false;
          let lastWord = -1;

          const done = (ok) => {
            if (finished) return;
            finished = true;
            if (this._raf) {
              cancelAnimationFrame(this._raf);
              this._raf = null;
            }
            if (this.activeAudio === audio) this.activeAudio = null;
            if (onWordIndex) onWordIndex(-1);
            if (onProgress) onProgress(ok ? 1 : 0);
            resolve(ok);
          };

          const tick = () => {
            if (finished || runToken !== this.activeToken) {
              done(false);
              return;
            }
            if (!audio.paused) {
              if (onProgress && audio.duration > 0) {
                onProgress(Math.min(1, audio.currentTime / audio.duration));
              }
              if (onWordIndex && aligned.length > 0) {
                const ms = audio.currentTime * 1000;
                let matched = 0;
                for (let i = 0; i < aligned.length; i++) {
                  if (ms >= aligned[i].ms - 35) matched = aligned[i].wordIdx;
                  else break;
                }
                if (matched !== lastWord) {
                  lastWord = matched;
                  onWordIndex(matched);
                }
              }
            }
            this._raf = requestAnimationFrame(tick);
          };

          audio.onplaying = () => {
            if (runToken !== this.activeToken) {
              try {
                audio.pause();
              } catch {}
              done(false);
              return;
            }
            audio.playbackRate = clampedRate;
            tick();
          };
          audio.onended = () => done(runToken === this.activeToken);
          audio.onerror = () => done(false);
          audio.play().catch(() => done(false));
        });
      }
    }

    // Fallback to browser SpeechSynthesis (used for custom user-added items)
    if (!this.synth || !text) return false;
    return new Promise((resolve) => {
      const utter = new SpeechSynthesisUtterance(text);
      const bcp = lang === 'ja' ? 'ja-JP' : lang === 'uk' ? 'en-GB' : 'en-US';
      utter.lang = bcp;
      const v = this._pickFallbackVoice(bcp.slice(0, 5)) || this._pickFallbackVoice(bcp.slice(0, 2));
      if (v) utter.voice = v;
      utter.rate = Math.max(0.6, Math.min(1.4, Number(rate) || 1.0));
      utter.onboundary = (ev) => {
        if (onWordIndex && ev.name === 'word' && typeof ev.charIndex === 'number') {
          const prefix = text.slice(0, ev.charIndex);
          const idx = prefix.trim() ? prefix.trim().split(/\s+/).length : 0;
          onWordIndex(idx);
        }
      };
      utter.onend = () => {
        if (onWordIndex) onWordIndex(-1);
        if (onProgress) onProgress(1);
        resolve(runToken === this.activeToken);
      };
      utter.onerror = () => {
        if (onWordIndex) onWordIndex(-1);
        resolve(false);
      };
      this.synth.speak(utter);
    });
  }

  async playItemPart({ item, part = 'sent', accent = 'us', rate = 1.0, token = null, onWordIndex = null, onProgress = null }) {
    const audioKey = this.buildAudioKey(item, part, accent);
    const text = part === 'ja' ? item.ja : part === 'col' ? item.collocation : item.sentence;
    const lang = part === 'ja' ? 'ja' : accent === 'uk' ? 'uk' : 'us';
    return this.playSegment({ audioKey, text, lang, rate, token, onWordIndex, onProgress });
  }
}

class VoiceRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.chunks = [];
    this.isRecording = false;
    this.recordings = new Map(); // itemId -> { url, durationSec }
    this.activePlayback = null;
    this.recognition = null;
    this.isRecognizing = false;
  }

  isRecordingSupported() {
    return Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  }

  isRecognitionSupported() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  getRecording(itemId) {
    return this.recordings.get(Number(itemId)) || null;
  }

  async startRecording(itemId, canvasEl, onStopped) {
    if (!this.isRecordingSupported()) {
      throw new Error('お使いのブラウザはマイク録音に対応していません。');
    }
    this.stopPlayback();
    if (this.isRecording) await this.stopRecording();

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', ''].find(
      (m) => !m || MediaRecorder.isTypeSupported(m)
    );
    this.mediaRecorder = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
    const t0 = Date.now();
    const key = Number(itemId);

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.mediaRecorder.onstop = () => {
      const durationSec = Math.max(0.5, (Date.now() - t0) / 1000);
      const blob = new Blob(this.chunks, { type: this.mediaRecorder?.mimeType || 'audio/webm' });
      const prev = this.recordings.get(key);
      if (prev?.url) URL.revokeObjectURL(prev.url);
      const rec = { url: URL.createObjectURL(blob), durationSec };
      this.recordings.set(key, rec);
      this._cleanupStream();
      this.isRecording = false;
      if (onStopped) onStopped(rec);
    };

    this.isRecording = true;
    this.mediaRecorder.start();
    if (canvasEl) this._drawWaveform(canvasEl);
  }

  stopRecording() {
    return new Promise((resolve) => {
      if (!this.isRecording || !this.mediaRecorder) {
        this._cleanupStream();
        this.isRecording = false;
        resolve();
        return;
      }
      const prev = this.mediaRecorder.onstop;
      this.mediaRecorder.onstop = (e) => {
        if (prev) prev(e);
        resolve();
      };
      try {
        if (this.mediaRecorder.state !== 'inactive') this.mediaRecorder.stop();
        else resolve();
      } catch {
        this._cleanupStream();
        this.isRecording = false;
        resolve();
      }
    });
  }

  _drawWaveform(canvasEl) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const src = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 128;
      src.connect(this.analyser);
      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const ctx = canvasEl.getContext('2d');

      const loop = () => {
        if (!this.isRecording || !this.analyser) return;
        this.rafId = requestAnimationFrame(loop);
        this.analyser.getByteFrequencyData(data);
        const { width, height } = canvasEl;
        ctx.clearRect(0, 0, width, height);
        const bars = 28;
        const step = Math.max(1, Math.floor(data.length / bars));
        const barW = Math.max(3, (width - (bars - 1) * 4) / bars);
        const color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#4f46e5';
        for (let i = 0; i < bars; i++) {
          const v = data[i * step] / 255;
          const bh = Math.max(4, v * (height - 8));
          const x = i * (barW + 4);
          const y = (height - bh) / 2;
          ctx.fillStyle = color;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, y, barW, bh, 3);
          else ctx.rect(x, y, barW, bh);
          ctx.fill();
        }
      };
      loop();
    } catch {
      // Ignore waveform errors if AudioContext restricted
    }
  }

  _cleanupStream() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
  }

  playRecording(itemId) {
    const rec = this.getRecording(itemId);
    if (!rec) return Promise.resolve(false);
    this.stopPlayback();
    return new Promise((resolve) => {
      const audio = new Audio(rec.url);
      this.activePlayback = audio;
      audio.onended = () => {
        if (this.activePlayback === audio) this.activePlayback = null;
        resolve(true);
      };
      audio.onerror = () => {
        if (this.activePlayback === audio) this.activePlayback = null;
        resolve(false);
      };
      audio.play().catch(() => resolve(false));
    });
  }

  stopPlayback() {
    if (this.activePlayback) {
      try {
        this.activePlayback.pause();
        this.activePlayback.src = '';
      } catch {}
      this.activePlayback = null;
    }
  }

  stopRecognition() {
    if (this.recognition && this.isRecognizing) {
      try {
        this.recognition.stop();
      } catch {}
    }
    this.isRecognizing = false;
  }

  evaluatePronunciation({ expectedText, accent = 'us', onInterim = null }) {
    if (!this.isRecognitionSupported()) {
      return Promise.reject(new Error('音声認識（発音判定）は Chrome / Edge / Safari でご利用いただけます。'));
    }
    this.stopRecognition();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    this.recognition = rec;
    rec.lang = accent === 'uk' ? 'en-GB' : 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    return new Promise((resolve, reject) => {
      let finalTranscript = '';
      let latestInterim = '';
      this.isRecognizing = true;

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const tr = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += `${tr} `;
          else interim += tr;
        }
        latestInterim = (finalTranscript + interim).trim();
        if (onInterim) onInterim(latestInterim);
      };

      rec.onerror = (ev) => {
        this.isRecognizing = false;
        if (latestInterim) {
          resolve(scoreUtterance(expectedText, latestInterim));
        } else {
          reject(new Error(`音声を聞き取れませんでした (${ev.error || 'timeout'})。もう一度お試しください。`));
        }
      };

      rec.onend = () => {
        this.isRecognizing = false;
        const spoken = (finalTranscript || latestInterim).trim();
        if (!spoken) {
          reject(new Error('音声が検出されませんでした。マイクに向かって発音してください。'));
          return;
        }
        resolve(scoreUtterance(expectedText, spoken));
      };

      rec.start();
    });
  }
}

function scoreUtterance(expectedText, spokenText) {
  const expTokens = tokenizeWords(expectedText);
  const spokenNorm = tokenizeWords(spokenText).map(normalizeWord).filter(Boolean);
  const used = new Array(spokenNorm.length).fill(false);

  const wordResults = expTokens.map((raw) => {
    const nw = normalizeWord(raw);
    if (!nw) return { word: raw, matched: true };
    const idx = spokenNorm.findIndex((sw, i) => !used[i] && (sw === nw || (nw.length >= 4 && (sw.startsWith(nw) || nw.startsWith(sw)))));
    if (idx !== -1) {
      used[idx] = true;
      return { word: raw, matched: true };
    }
    return { word: raw, matched: false };
  });

  const matchedCount = wordResults.filter((w) => w.matched).length;
  const score = expTokens.length ? Math.round((matchedCount / expTokens.length) * 100) : 0;
  return {
    score,
    transcript: spokenText,
    wordResults,
  };
}

export const audioEngine = new CollocationAudioEngine();
export const voiceRecorder = new VoiceRecorder();
