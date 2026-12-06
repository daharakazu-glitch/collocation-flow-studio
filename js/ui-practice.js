// Practice Studio Controller:
// - 4 Modes: Eigo-Mimi Flow / Shadowing (Sentence-only default!) / Quick Output / Hands-free Autoplay
// - Native Collocation vs NG Literal-Translation Trap highlight
// - US / UK Neural playback, Word-boundary Karaoke, Live Mic Recording, A/B Compare & Speech Check

import { LEVELS_META, CATEGORIES_META, getCategoryMeta } from './data/index.js';
import { store } from './storage.js';
import { audioEngine, voiceRecorder, tokenizeWords } from './audio-engine.js';
import { photoLoader } from './photo-loader.js';
import { renderKaraokeSentenceHtml } from './collocation-hl.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class PracticeStudio {
  constructor({ getAllItems, onStateChange }) {
    this.getAllItems = getAllItems;
    this.onStateChange = onStateChange;

    this.filterLevel = 'all';
    this.filterCategory = 'all';
    this.filterStatus = 'all';
    this.customQueueIds = null; // Array<number> | null
    this.customQueueLabel = '';

    this.playlist = [];
    this.currentIndex = 0;
    this.isPlaying = false;
    this.tempRevealEnglish = false;
    this.quizOpen = false;
    this.quizSelected = null;
    this.lastPronResult = null;
  }

  init() {
    this._populateFilters();
    this._bindEvents();
    this.rebuildPlaylist(false);
  }

  _populateFilters() {
    const catSel = document.getElementById('prac-filter-category');
    if (catSel) {
      catSel.innerHTML = [
        '<option value="all">全カテゴリー（6分類）</option>',
        ...CATEGORIES_META.map((c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.label)}</option>`),
      ].join('');
    }
  }

  loadCustomQueue(ids, label = 'カスタム選択リスト') {
    if (!Array.isArray(ids) || !ids.length) return;
    this.stopAll();
    this.customQueueIds = ids.map(Number);
    this.customQueueLabel = label;
    this.currentIndex = 0;
    this.rebuildPlaylist(false);
  }

  clearCustomQueue() {
    this.stopAll();
    this.customQueueIds = null;
    this.customQueueLabel = '';
    this.currentIndex = 0;
    this.rebuildPlaylist(false);
  }

  jumpToItem(itemId) {
    this.stopAll();
    const numId = Number(itemId);
    let idx = this.playlist.findIndex((it) => Number(it.id) === numId);
    if (idx === -1) {
      this.filterLevel = 'all';
      this.filterCategory = 'all';
      this.filterStatus = 'all';
      this.customQueueIds = null;
      this._syncFilterControls();
      this.rebuildPlaylist(false);
      idx = this.playlist.findIndex((it) => Number(it.id) === numId);
    }
    if (idx !== -1) {
      this.currentIndex = idx;
      this.tempRevealEnglish = false;
      this.quizSelected = null;
      this.lastPronResult = null;
      this.render();
    }
  }

  _syncFilterControls() {
    document.querySelectorAll('[data-prac-level]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pracLevel === String(this.filterLevel));
    });
    const catSel = document.getElementById('prac-filter-category');
    if (catSel) catSel.value = this.filterCategory;
    const stSel = document.getElementById('prac-filter-status');
    if (stSel) stSel.value = this.filterStatus;
  }

  rebuildPlaylist(shuffle = false) {
    const all = this.getAllItems();
    const prevId = this.playlist[this.currentIndex]?.id;

    let list;
    if (this.customQueueIds && this.customQueueIds.length > 0) {
      const idSet = new Set(this.customQueueIds);
      list = all.filter((it) => idSet.has(Number(it.id)));
    } else {
      list = all.filter((it) => {
        if (this.filterLevel !== 'all' && Number(it.level) !== Number(this.filterLevel)) return false;
        if (this.filterCategory !== 'all' && it.category !== this.filterCategory) return false;
        if (this.filterStatus !== 'all') {
          const p = store.getItemProgress(it.id);
          if (this.filterStatus === 'favorite') {
            if (!p.favorite) return false;
          } else if (p.status !== this.filterStatus) {
            return false;
          }
        }
        return true;
      });
    }

    if (shuffle && list.length > 1) {
      list = [...list];
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      this.currentIndex = 0;
    } else if (prevId !== undefined) {
      const found = list.findIndex((it) => it.id === prevId);
      this.currentIndex = found >= 0 ? found : 0;
    } else {
      this.currentIndex = 0;
    }

    this.playlist = list;
    this.tempRevealEnglish = false;
    this.quizSelected = null;
    this.lastPronResult = null;
    this.render();
  }

  getCurrentItem() {
    return this.playlist[this.currentIndex] || null;
  }

  stopAll() {
    audioEngine.stop();
    voiceRecorder.stopPlayback();
    voiceRecorder.stopRecognition();
    if (voiceRecorder.isRecording) {
      voiceRecorder.stopRecording();
    }
    this.isPlaying = false;
    this._clearWordHighlights();
    this._updatePlayUi(false, '待機中');
  }

  _bindEvents() {
    // Level filter pills
    document.querySelectorAll('[data-prac-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.stopAll();
        this.customQueueIds = null;
        this.filterLevel = btn.dataset.pracLevel;
        this._syncFilterControls();
        this.rebuildPlaylist(false);
      });
    });

    document.getElementById('prac-filter-category')?.addEventListener('change', (e) => {
      this.stopAll();
      this.customQueueIds = null;
      this.filterCategory = e.target.value;
      this.rebuildPlaylist(false);
    });

    document.getElementById('prac-filter-status')?.addEventListener('change', (e) => {
      this.stopAll();
      this.customQueueIds = null;
      this.filterStatus = e.target.value;
      this.rebuildPlaylist(false);
    });

    document.getElementById('btn-prac-shuffle')?.addEventListener('click', () => {
      this.stopAll();
      this.rebuildPlaylist(true);
    });

    document.getElementById('btn-prac-clear-queue')?.addEventListener('click', () => {
      this.clearCustomQueue();
    });

    // Mode tabs
    document.querySelectorAll('[data-prac-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.stopAll();
        const mode = btn.dataset.pracMode;
        store.updateSettings({ practiceMode: mode });
        this.tempRevealEnglish = false;
        this.render();
      });
    });

    // Speak target selectors (general vs shadowing)
    document.getElementById('prac-speak-target')?.addEventListener('change', (e) => {
      const settings = store.getSettings();
      if (settings.practiceMode === 'shadow') {
        store.updateSettings({ shadowSpeakTarget: e.target.value });
      } else {
        store.updateSettings({ speakTarget: e.target.value });
      }
      this.render();
    });

    // Accent buttons
    document.querySelectorAll('[data-prac-accent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.updateSettings({ accent: btn.dataset.pracAccent });
        this.render();
      });
    });

    // Speed slider
    const rateInput = document.getElementById('prac-rate-slider');
    rateInput?.addEventListener('input', (e) => {
      const rate = Number(e.target.value);
      store.updateSettings({ rate });
      const label = document.getElementById('prac-rate-val');
      if (label) label.textContent = `${rate.toFixed(2)}x`;
      if (audioEngine.activeAudio) {
        audioEngine.activeAudio.playbackRate = rate;
      }
    });

    // Hide English / NG trap toggles
    document.getElementById('btn-prac-toggle-en')?.addEventListener('click', () => {
      const s = store.getSettings();
      store.updateSettings({ hideEnglish: !s.hideEnglish });
      this.tempRevealEnglish = false;
      this.render();
    });

    document.getElementById('btn-prac-toggle-ng')?.addEventListener('click', () => {
      const s = store.getSettings();
      store.updateSettings({ showNgTrap: !s.showNgTrap });
      this.render();
    });

    document.getElementById('btn-prac-toggle-photo')?.addEventListener('click', () => {
      const s = store.getSettings();
      store.updateSettings({ showScenePhoto: !s.showScenePhoto });
      this.render();
    });

    // Main play / quick play buttons
    document.getElementById('btn-prac-main-play')?.addEventListener('click', () => {
      if (this.isPlaying) {
        this.stopAll();
      } else {
        this.runMainFlow();
      }
    });

    document.getElementById('btn-prac-play-us')?.addEventListener('click', () => {
      this.playSingleAccent('us', store.getSettings().rate);
    });

    document.getElementById('btn-prac-play-uk')?.addEventListener('click', () => {
      this.playSingleAccent('uk', store.getSettings().rate);
    });

    document.getElementById('btn-prac-play-slow')?.addEventListener('click', () => {
      const s = store.getSettings();
      const acc = s.accent === 'uk' ? 'uk' : 'us';
      this.playSingleAccent(acc, s.slowRate || 0.78);
    });

    document.getElementById('btn-prac-play-col')?.addEventListener('click', () => {
      const s = store.getSettings();
      const acc = s.accent === 'uk' ? 'uk' : 'us';
      this.playCollocationOnly(acc, s.rate);
    });

    // Navigation & mastery
    document.getElementById('btn-prac-prev')?.addEventListener('click', () => this.stepCard(-1));
    document.getElementById('btn-prac-next')?.addEventListener('click', () => this.stepCard(1));

    document.getElementById('btn-prac-fav')?.addEventListener('click', () => {
      const item = this.getCurrentItem();
      if (!item) return;
      store.toggleFavorite(item.id);
      this.render();
      this.onStateChange?.();
    });

    document.getElementById('btn-status-learning')?.addEventListener('click', () => {
      const item = this.getCurrentItem();
      if (!item) return;
      store.setItemStatus(item.id, 'learning');
      this.render();
      this.onStateChange?.();
    });

    document.getElementById('btn-status-mastered')?.addEventListener('click', () => {
      const item = this.getCurrentItem();
      if (!item) return;
      const p = store.getItemProgress(item.id);
      const next = p.status === 'mastered' ? 'learning' : 'mastered';
      store.setItemStatus(item.id, next);
      this.render();
      this.onStateChange?.();
    });

    // Quick inline 4-choice check toggle
    document.getElementById('btn-prac-quiz-toggle')?.addEventListener('click', () => {
      this.quizOpen = !this.quizOpen;
      this.render();
    });

    // Recording & Speech Check
    document.getElementById('btn-rec-toggle')?.addEventListener('click', () => this.toggleRecording());
    document.getElementById('btn-rec-play')?.addEventListener('click', () => this.playOwnRecording());
    document.getElementById('btn-rec-compare')?.addEventListener('click', () => this.compareModelAndOwn());
    document.getElementById('btn-pron-check')?.addEventListener('click', () => this.runPronunciationCheck());
  }

  stepCard(delta) {
    if (!this.playlist.length) return;
    this.stopAll();
    this.currentIndex = (this.currentIndex + delta + this.playlist.length) % this.playlist.length;
    this.tempRevealEnglish = false;
    this.quizSelected = null;
    this.lastPronResult = null;
    this.render();
  }

  handleShortcut(event) {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    switch (event.code) {
      case 'Space':
        event.preventDefault();
        if (this.isPlaying) this.stopAll();
        else this.runMainFlow();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        this.stepCard(-1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        this.stepCard(1);
        break;
      case 'KeyS':
        event.preventDefault();
        {
          const s = store.getSettings();
          this.playSingleAccent(s.accent === 'uk' ? 'uk' : 'us', s.slowRate || 0.78);
        }
        break;
      case 'KeyR':
        event.preventDefault();
        this.toggleRecording();
        break;
      case 'KeyA':
        event.preventDefault();
        this.compareModelAndOwn();
        break;
      case 'KeyH':
        event.preventDefault();
        {
          const s = store.getSettings();
          store.updateSettings({ hideEnglish: !s.hideEnglish });
          this.render();
        }
        break;
      case 'KeyM':
        event.preventDefault();
        document.getElementById('btn-status-mastered')?.click();
        break;
      default:
        break;
    }
  }

  _resolveEffectiveAccent(stepCounter = 0) {
    const { accent } = store.getSettings();
    if (accent === 'uk') return 'uk';
    if (accent === 'mix') return stepCounter % 2 === 0 ? 'us' : 'uk';
    return 'us';
  }

  _highlightWord(containerId, wordIdx) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('.w-tok').forEach((el, idx) => {
      el.classList.toggle('speaking', idx === wordIdx);
    });
  }

  _clearWordHighlights() {
    document.querySelectorAll('.w-tok.speaking').forEach((el) => el.classList.remove('speaking'));
  }

  _updatePlayUi(playing, statusText, progressRatio = null) {
    const mainBtn = document.getElementById('btn-prac-main-play');
    if (mainBtn) {
      mainBtn.textContent = playing ? '⏹ 停止 (Space)' : '▶ メイン再生 (Space)';
      mainBtn.classList.toggle('is-playing', playing);
    }
    const stEl = document.getElementById('prac-audio-status');
    if (stEl && statusText) stEl.textContent = statusText;
    if (progressRatio !== null) {
      const bar = document.getElementById('prac-audio-progress');
      if (bar) bar.style.width = `${Math.round(Math.max(0, Math.min(1, progressRatio)) * 100)}%`;
    }
  }

  async playCollocationOnly(accent = 'us', rate = 1.0) {
    const item = this.getCurrentItem();
    if (!item) return;
    const token = audioEngine.newSessionToken();
    this.isPlaying = true;
    const flag = accent === 'uk' ? '🇬🇧 UK' : '🇺🇸 US';
    this._updatePlayUi(true, `${flag} コロケーション再生中...`, 0);

    const ok = await audioEngine.playItemPart({
      item,
      part: 'col',
      accent,
      rate,
      token,
      onWordIndex: (idx) => this._highlightWord('prac-collocation-words', idx),
      onProgress: (r) => this._updatePlayUi(true, null, r),
    });

    if (audioEngine.isTokenActive(token)) {
      if (ok) {
        store.recordPlay(item.id, accent);
        this.onStateChange?.();
      }
      this.isPlaying = false;
      this._clearWordHighlights();
      this._updatePlayUi(false, '再生完了', 1);
      this._refreshStatsBadges();
    }
  }

  async playSingleAccent(accent = 'us', rate = 1.0) {
    const item = this.getCurrentItem();
    if (!item) return;
    const settings = store.getSettings();
    const token = audioEngine.newSessionToken();
    this.isPlaying = true;
    const flag = accent === 'uk' ? '🇬🇧 UK' : '🇺🇸 US';
    const rateTag = rate < 0.9 ? `ゆっくり ${rate.toFixed(2)}x` : `${rate.toFixed(2)}x`;

    // Respect shadowing target if in shadowing mode (no double reading!)
    const target = settings.practiceMode === 'shadow' ? settings.shadowSpeakTarget : settings.speakTarget;

    if (target === 'collocation') {
      this._updatePlayUi(true, `${flag} コロケーション (${rateTag})`, 0);
      await audioEngine.playItemPart({
        item,
        part: 'col',
        accent,
        rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-collocation-words', idx),
        onProgress: (r) => this._updatePlayUi(true, null, r),
      });
    } else if (target === 'sentence') {
      this._updatePlayUi(true, `${flag} 例文再生 (${rateTag})`, 0);
      await audioEngine.playItemPart({
        item,
        part: 'sent',
        accent,
        rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-sentence-words', idx),
        onProgress: (r) => this._updatePlayUi(true, null, r),
      });
    } else {
      this._updatePlayUi(true, `${flag} コロケーション → 例文 (${rateTag})`, 0);
      const ok1 = await audioEngine.playItemPart({
        item,
        part: 'col',
        accent,
        rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-collocation-words', idx),
        onProgress: (r) => this._updatePlayUi(true, null, r * 0.35),
      });
      if (!ok1 || !audioEngine.isTokenActive(token)) return;
      const okWait = await audioEngine.wait(360, token);
      if (!okWait) return;
      await audioEngine.playItemPart({
        item,
        part: 'sent',
        accent,
        rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-sentence-words', idx),
        onProgress: (r) => this._updatePlayUi(true, null, 0.35 + r * 0.65),
      });
    }

    if (audioEngine.isTokenActive(token)) {
      store.recordPlay(item.id, accent);
      this.isPlaying = false;
      this._clearWordHighlights();
      this._updatePlayUi(false, `${flag} 再生完了`, 1);
      this._refreshStatsBadges();
      this.onStateChange?.();
    }
  }

  async runMainFlow() {
    const item = this.getCurrentItem();
    if (!item) return;
    const settings = store.getSettings();
    const mode = settings.practiceMode;
    const token = audioEngine.newSessionToken();
    this.isPlaying = true;

    if (mode === 'flow') {
      await this._runEigoMimiCard(item, token, 0);
      if (audioEngine.isTokenActive(token)) {
        this.isPlaying = false;
        this._clearWordHighlights();
        this._updatePlayUi(false, '🎧 英語耳フロー完了', 1);
      }
      return;
    }

    if (mode === 'shadow') {
      const acc = this._resolveEffectiveAccent(this.currentIndex);
      const targetPart = settings.shadowSpeakTarget === 'collocation' ? 'col' : 'sent';
      const domId = targetPart === 'col' ? 'prac-collocation-words' : 'prac-sentence-words';
      const labelPart = targetPart === 'col' ? 'コロケーションのみ' : '例文のみ';
      const flag = acc === 'uk' ? '🇬🇧 UK' : '🇺🇸 US';

      this._updatePlayUi(true, `🗣️ シャドウイング① 標準速度 (${flag} / ${labelPart})`, 0);
      const ok1 = await audioEngine.playItemPart({
        item,
        part: targetPart,
        accent: acc,
        rate: settings.rate,
        token,
        onWordIndex: (idx) => this._highlightWord(domId, idx),
        onProgress: (r) => this._updatePlayUi(true, null, r * 0.5),
      });
      if (!ok1 || !audioEngine.isTokenActive(token)) return;

      this._updatePlayUi(true, '🗣️ 呼吸ポーズ（続けてゆっくり再生します）...', 0.5);
      if (!(await audioEngine.wait(700, token))) return;

      this._updatePlayUi(true, `🗣️ シャドウイング② ゆっくり確認 (${settings.slowRate}x)`, 0.52);
      const ok2 = await audioEngine.playItemPart({
        item,
        part: targetPart,
        accent: acc,
        rate: settings.slowRate,
        token,
        onWordIndex: (idx) => this._highlightWord(domId, idx),
        onProgress: (r) => this._updatePlayUi(true, null, 0.5 + r * 0.5),
      });

      if (ok2 && audioEngine.isTokenActive(token)) {
        store.recordPlay(item.id, acc);
        store.recordShadow(item.id, null);
        this.isPlaying = false;
        this._clearWordHighlights();
        this._updatePlayUi(false, '🗣️ シャドウイング完了（録音比較もおすすめ！）', 1);
        this._refreshStatsBadges();
        this.onStateChange?.();
      }
      return;
    }

    if (mode === 'output') {
      // Hide English during thinking countdown, then reveal & speak!
      this.tempRevealEnglish = false;
      this._applyBlurState();
      this._updatePlayUi(true, '⚡ 日本語キュー再生中...', 0.1);
      const okJa = await audioEngine.playItemPart({ item, part: 'ja', rate: 1.05, token });
      if (!okJa || !audioEngine.isTokenActive(token)) return;

      const pauseMs = Math.round((settings.pauseSec || 2.0) * 1000);
      this._updatePlayUi(true, `⚡ 英語で口に出してみましょう！（${settings.pauseSec}秒）`, 0.35);
      if (!(await audioEngine.wait(pauseMs, token))) return;

      this.tempRevealEnglish = true;
      this._applyBlurState();
      const acc = this._resolveEffectiveAccent(this.currentIndex);
      this._updatePlayUi(true, '⚡ 正解コロケーション＆例文チェック！', 0.6);

      const okCol = await audioEngine.playItemPart({
        item,
        part: 'col',
        accent: acc,
        rate: settings.rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-collocation-words', idx),
      });
      if (!okCol || !audioEngine.isTokenActive(token)) return;
      if (!(await audioEngine.wait(320, token))) return;
      await audioEngine.playItemPart({
        item,
        part: 'sent',
        accent: acc,
        rate: settings.rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-sentence-words', idx),
        onProgress: (r) => this._updatePlayUi(true, null, 0.65 + r * 0.35),
      });

      if (audioEngine.isTokenActive(token)) {
        store.recordPlay(item.id, acc);
        this.isPlaying = false;
        this._clearWordHighlights();
        this._updatePlayUi(false, '⚡ 瞬間アウトプット完了', 1);
        this._refreshStatsBadges();
        this.onStateChange?.();
      }
      return;
    }

    if (mode === 'autoplay') {
      let step = 0;
      while (audioEngine.isTokenActive(token) && this.playlist.length > 0) {
        const cur = this.getCurrentItem();
        if (!cur) break;
        await this._runEigoMimiCard(cur, token, step, true);
        if (!audioEngine.isTokenActive(token)) break;
        this._updatePlayUi(true, '🔁 次のカードへ移動します...', 1);
        if (!(await audioEngine.wait(900, token))) break;
        this.currentIndex = (this.currentIndex + 1) % this.playlist.length;
        this.tempRevealEnglish = false;
        this.quizSelected = null;
        this.render(true);
        step += 1;
      }
      if (audioEngine.isTokenActive(token)) {
        this.isPlaying = false;
        this._updatePlayUi(false, '待機中', 0);
      }
    }
  }

  async _runEigoMimiCard(item, token, stepIdx = 0, compactForAutoplay = false) {
    const settings = store.getSettings();
    const acc = this._resolveEffectiveAccent(this.currentIndex + stepIdx);
    const flag = acc === 'uk' ? '🇬🇧 UK' : '🇺🇸 US';

    this._updatePlayUi(true, '🇯🇵 日本語イメージ再生中...', 0.08);
    const okJa = await audioEngine.playItemPart({ item, part: 'ja', rate: 1.05, token });
    if (!okJa || !audioEngine.isTokenActive(token)) return;

    const pauseMs = compactForAutoplay ? 750 : Math.round((settings.pauseSec || 2.0) * 1000);
    this._updatePlayUi(true, '💭 英語を思い浮かべて...', 0.22);
    if (!(await audioEngine.wait(pauseMs, token))) return;

    const target = settings.speakTarget;
    if (target === 'both' || target === 'collocation') {
      this._updatePlayUi(true, `${flag} コロケーション (${settings.rate.toFixed(2)}x)`, 0.35);
      const okCol = await audioEngine.playItemPart({
        item,
        part: 'col',
        accent: acc,
        rate: settings.rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-collocation-words', idx),
      });
      if (!okCol || !audioEngine.isTokenActive(token)) return;
      if (target === 'both' && !(await audioEngine.wait(320, token))) return;
    }

    if (target === 'both' || target === 'sentence') {
      this._updatePlayUi(true, `${flag} 例文・ナチュラル速度 (${settings.rate.toFixed(2)}x)`, 0.58);
      const okSent = await audioEngine.playItemPart({
        item,
        part: 'sent',
        accent: acc,
        rate: settings.rate,
        token,
        onWordIndex: (idx) => this._highlightWord('prac-sentence-words', idx),
      });
      if (!okSent || !audioEngine.isTokenActive(token)) return;
    }

    if (!compactForAutoplay) {
      if (!(await audioEngine.wait(480, token))) return;
      const slowPart = target === 'collocation' ? 'col' : 'sent';
      const slowDom = slowPart === 'col' ? 'prac-collocation-words' : 'prac-sentence-words';
      this._updatePlayUi(true, `🐢 音の連結・ゆっくり確認 (${settings.slowRate}x)`, 0.82);
      await audioEngine.playItemPart({
        item,
        part: slowPart,
        accent: acc,
        rate: settings.slowRate,
        token,
        onWordIndex: (idx) => this._highlightWord(slowDom, idx),
        onProgress: (r) => this._updatePlayUi(true, null, 0.8 + r * 0.2),
      });
    } else if (settings.accent === 'mix') {
      // In autoplay + mix mode, play UK right after US so user hears both accents!
      const secondAcc = acc === 'us' ? 'uk' : 'us';
      const secondFlag = secondAcc === 'uk' ? '🇬🇧 UK' : '🇺🇸 US';
      if (!(await audioEngine.wait(420, token))) return;
      this._updatePlayUi(true, `${secondFlag} もう一方のアクセントで確認`, 0.82);
      await audioEngine.playItemPart({
        item,
        part: target === 'collocation' ? 'col' : 'sent',
        accent: secondAcc,
        rate: settings.rate,
        token,
        onWordIndex: (idx) =>
          this._highlightWord(target === 'collocation' ? 'prac-collocation-words' : 'prac-sentence-words', idx),
      });
    }

    if (audioEngine.isTokenActive(token)) {
      store.recordPlay(item.id, acc);
      this._refreshStatsBadges();
      this.onStateChange?.();
    }
  }

  async toggleRecording() {
    const item = this.getCurrentItem();
    if (!item) return;
    const statusEl = document.getElementById('rec-status-text');
    const recBtn = document.getElementById('btn-rec-toggle');
    const canvas = document.getElementById('prac-wave-canvas');

    if (voiceRecorder.isRecording) {
      await voiceRecorder.stopRecording();
      if (recBtn) {
        recBtn.textContent = '🎙️ 録音開始 (R)';
        recBtn.classList.remove('recording');
      }
      store.recordShadow(item.id, null);
      this._refreshRecordingButtons();
      this._refreshStatsBadges();
      this.onStateChange?.();
      return;
    }

    audioEngine.stop();
    this.isPlaying = false;
    this._updatePlayUi(false, 'マイク録音中...');
    try {
      await voiceRecorder.startRecording(item.id, canvas, (rec) => {
        if (statusEl) {
          statusEl.textContent = `録音完了（${rec.durationSec.toFixed(1)}秒）—「お手本→自分の声」で聴き比べできます`;
        }
        this._refreshRecordingButtons();
      });
      if (recBtn) {
        recBtn.textContent = '⏹ 録音停止 (R)';
        recBtn.classList.add('recording');
      }
      if (statusEl) statusEl.textContent = '🔴 録音中... コロケーションまたは例文を発音してください';
    } catch (err) {
      if (statusEl) statusEl.textContent = `⚠️ ${err.message || 'マイクへのアクセスが許可されていません'}`;
    }
  }

  async playOwnRecording() {
    const item = this.getCurrentItem();
    if (!item) return;
    this.stopAll();
    const statusEl = document.getElementById('rec-status-text');
    if (statusEl) statusEl.textContent = '▶ 自分の録音音声を再生中...';
    await voiceRecorder.playRecording(item.id);
    if (statusEl) statusEl.textContent = '自分の音声の再生が完了しました';
  }

  async compareModelAndOwn() {
    const item = this.getCurrentItem();
    if (!item) return;
    const rec = voiceRecorder.getRecording(item.id);
    const statusEl = document.getElementById('rec-status-text');
    if (!rec) {
      if (statusEl) statusEl.textContent = '先に「🎙️ 録音開始」で自分の声を録音してください';
      return;
    }
    const settings = store.getSettings();
    const acc = settings.accent === 'uk' ? 'uk' : 'us';
    const part = settings.shadowSpeakTarget === 'collocation' ? 'col' : 'sent';
    const domId = part === 'col' ? 'prac-collocation-words' : 'prac-sentence-words';

    const token = audioEngine.newSessionToken();
    this.isPlaying = true;
    if (statusEl) statusEl.textContent = '🔄 ① お手本ネイティブ音声を再生中...';
    const ok = await audioEngine.playItemPart({
      item,
      part,
      accent: acc,
      rate: settings.rate,
      token,
      onWordIndex: (idx) => this._highlightWord(domId, idx),
    });
    this._clearWordHighlights();
    if (!ok || !audioEngine.isTokenActive(token)) {
      this.isPlaying = false;
      return;
    }
    if (!(await audioEngine.wait(380, token))) return;
    if (statusEl) statusEl.textContent = '🔄 ② 続けて自分の録音音声を再生中...';
    await voiceRecorder.playRecording(item.id);
    this.isPlaying = false;
    this._updatePlayUi(false, '聴き比べ完了');
    if (statusEl) statusEl.textContent = '✨ お手本と自分のリズム・リンキングの差をチェックできました！';
  }

  async runPronunciationCheck() {
    const item = this.getCurrentItem();
    if (!item) return;
    this.stopAll();
    const settings = store.getSettings();
    const acc = settings.accent === 'uk' ? 'uk' : 'us';
    const expected = settings.shadowSpeakTarget === 'collocation' ? item.collocation : item.sentence;
    const pronBox = document.getElementById('pron-result-box');
    const btn = document.getElementById('btn-pron-check');

    if (voiceRecorder.isRecognizing) {
      voiceRecorder.stopRecognition();
      return;
    }

    if (pronBox) {
      pronBox.hidden = false;
      pronBox.innerHTML = `<div class="pron-listening">🎙️ 聞き取り中... <strong>"${escapeHtml(expected)}"</strong> を発音してください</div>`;
    }
    if (btn) btn.textContent = '⏹ 判定終了';

    try {
      const result = await voiceRecorder.evaluatePronunciation({
        expectedText: expected,
        accent: acc,
        onInterim: (interim) => {
          if (pronBox) {
            pronBox.innerHTML = `<div class="pron-listening">🎙️ 認識中: <em>${escapeHtml(interim)}</em></div>`;
          }
        },
      });
      this.lastPronResult = result;
      store.recordShadow(item.id, result.score);
      this._renderPronResult(result);
      this._refreshStatsBadges();
      this.onStateChange?.();
    } catch (err) {
      if (pronBox) {
        pronBox.hidden = false;
        pronBox.innerHTML = `<div class="pron-error">⚠️ ${escapeHtml(err.message)}</div>`;
      }
    } finally {
      if (btn) btn.textContent = '🎯 AI発音チェック';
    }
  }

  _renderPronResult(result) {
    const pronBox = document.getElementById('pron-result-box');
    if (!pronBox || !result) return;
    pronBox.hidden = false;
    const gradeCls = result.score >= 85 ? 'good' : result.score >= 60 ? 'mid' : 'low';
    const wordsHtml = result.wordResults
      .map(
        (w) =>
          `<span class="pron-word ${w.matched ? 'ok' : 'miss'}">${escapeHtml(w.word)}</span>`
      )
      .join(' ');
    pronBox.innerHTML = `
      <div class="pron-summary ${gradeCls}">
        <span class="pron-score-badge">発音一致度 ${result.score}%</span>
        <span class="pron-transcript">聞き取り結果: “${escapeHtml(result.transcript)}”</span>
      </div>
      <div class="pron-words-row">${wordsHtml}</div>
    `;
  }

  _refreshRecordingButtons() {
    const item = this.getCurrentItem();
    const hasRec = item ? Boolean(voiceRecorder.getRecording(item.id)) : false;
    const playBtn = document.getElementById('btn-rec-play');
    const cmpBtn = document.getElementById('btn-rec-compare');
    if (playBtn) playBtn.disabled = !hasRec;
    if (cmpBtn) cmpBtn.disabled = !hasRec;
  }

  _applyBlurState() {
    const settings = store.getSettings();
    const shouldBlur =
      (settings.hideEnglish || settings.practiceMode === 'output') && !this.tempRevealEnglish;
    document.getElementById('prac-collocation-words')?.classList.toggle('english-masked', shouldBlur);
    document.getElementById('prac-sentence-words')?.classList.toggle('english-masked', shouldBlur);
  }

  _refreshStatsBadges() {
    const item = this.getCurrentItem();
    if (!item) return;
    const p = store.getItemProgress(item.id);
    const metaStats = document.getElementById('prac-item-stats');
    if (metaStats) {
      metaStats.textContent = `再生 ${p.plays}回 ・ シャドウ ${p.shadows}回${
        p.bestPronScore ? ` ・ 最高発音 ${p.bestPronScore}%` : ''
      }`;
    }
    const statusBadge = document.getElementById('prac-status-badge');
    if (statusBadge) {
      const map = {
        new: { text: '未学習', cls: 'st-new' },
        learning: { text: '練習中', cls: 'st-learning' },
        mastered: { text: '習得済み ✓', cls: 'st-mastered' },
      };
      const st = map[p.status] || map.new;
      statusBadge.className = `status-pill ${st.cls}`;
      statusBadge.textContent = st.text;
    }
    const btnMastered = document.getElementById('btn-status-mastered');
    if (btnMastered) {
      btnMastered.textContent = p.status === 'mastered' ? '✓ 習得済み（解除） (M)' : '✅ 習得済みにする (M)';
      btnMastered.classList.toggle('active', p.status === 'mastered');
    }
    const favBtn = document.getElementById('btn-prac-fav');
    if (favBtn) {
      favBtn.textContent = p.favorite ? '★ お気に入り登録済' : '☆ お気に入り';
      favBtn.classList.toggle('is-fav', Boolean(p.favorite));
    }
  }

  render(keepPlayState = false) {
    const settings = store.getSettings();

    // Sync mode tabs
    document.querySelectorAll('[data-prac-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pracMode === settings.practiceMode);
    });

    // Sync speak target select (in Shadowing mode, only show Sentence vs Collocation so it never repeats twice!)
    const targetSel = document.getElementById('prac-speak-target');
    const targetHint = document.getElementById('prac-mode-hint');
    if (targetSel) {
      if (settings.practiceMode === 'shadow') {
        targetSel.innerHTML = `
          <option value="sentence">例文のみ読み上げ（2度読み防止・推奨）</option>
          <option value="collocation">コロケーション語句のみ</option>
        `;
        targetSel.value = settings.shadowSpeakTarget || 'sentence';
      } else {
        targetSel.innerHTML = `
          <option value="both">コロケーション ＋ 例文</option>
          <option value="sentence">例文のみ</option>
          <option value="collocation">コロケーションのみ</option>
        `;
        targetSel.value = settings.speakTarget || 'both';
      }
    }

    if (targetHint) {
      const hints = {
        flow: '日本語 → ポーズ → 英語(標準) → 英語(ゆっくり) の順で英語耳と語感を同時に定着させます。',
        shadow: 'シャドウイング専用：コロケーションと本文が2回重ならないよう、初期設定で「例文のみ」をテンポよく再生します。',
        output: '日本語を聞いてポーズ中に口頭でコロケーションを瞬間英作文し、直後に正解音声で答え合わせします。',
        autoplay: 'フィルタ中のカードをハンズフリーで次々と連続再生します（移動中・耳学に最適）。',
      };
      targetHint.textContent = hints[settings.practiceMode] || hints.flow;
    }

    // Accent & rate UI
    document.querySelectorAll('[data-prac-accent]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pracAccent === settings.accent);
    });
    const rateSlider = document.getElementById('prac-rate-slider');
    if (rateSlider) rateSlider.value = String(settings.rate);
    const rateVal = document.getElementById('prac-rate-val');
    if (rateVal) rateVal.textContent = `${Number(settings.rate).toFixed(2)}x`;

    const btnHideEn = document.getElementById('btn-prac-toggle-en');
    if (btnHideEn) {
      btnHideEn.classList.toggle('active', Boolean(settings.hideEnglish));
      btnHideEn.textContent = settings.hideEnglish ? '👁️ 英文を表示 (H)' : '🙈 英文を隠す (H)';
    }
    const btnNg = document.getElementById('btn-prac-toggle-ng');
    if (btnNg) {
      btnNg.classList.toggle('active', Boolean(settings.showNgTrap));
    }
    const btnPhoto = document.getElementById('btn-prac-toggle-photo');
    if (btnPhoto) {
      btnPhoto.classList.toggle('active', settings.showScenePhoto !== false);
    }

    // Custom queue banner
    const queueBanner = document.getElementById('prac-queue-banner');
    if (queueBanner) {
      queueBanner.hidden = !this.customQueueIds;
      const qText = document.getElementById('prac-queue-label');
      if (qText && this.customQueueIds) {
        qText.textContent = `🎯 特別演習モード: ${this.customQueueLabel}（${this.playlist.length}件）`;
      }
    }

    // Empty state check
    const emptyBox = document.getElementById('prac-empty-state');
    const cardWrap = document.getElementById('prac-card-wrap');
    const item = this.getCurrentItem();
    const counterEl = document.getElementById('prac-counter');

    if (!item) {
      if (emptyBox) emptyBox.hidden = false;
      if (cardWrap) cardWrap.hidden = true;
      if (counterEl) counterEl.textContent = '0 / 0';
      return;
    }

    if (emptyBox) emptyBox.hidden = true;
    if (cardWrap) cardWrap.hidden = false;
    if (counterEl) counterEl.textContent = `${this.currentIndex + 1} / ${this.playlist.length}`;

    const lvMeta = LEVELS_META[item.level] || LEVELS_META[1];
    const catMeta = getCategoryMeta(item.category);

    const idEl = document.getElementById('prac-item-id');
    if (idEl) idEl.textContent = `#${String(item.id).padStart(3, '0')}`;
    const lvEl = document.getElementById('prac-level-badge');
    if (lvEl) {
      lvEl.className = `level-badge ${lvMeta.cls}`;
      lvEl.textContent = lvMeta.label;
    }
    const catEl = document.getElementById('prac-cat-badge');
    if (catEl) {
      catEl.textContent = `${catMeta.icon} ${catMeta.label}`;
    }

    // Render tokenized collocation & sentence words for karaoke sync
    const colEl = document.getElementById('prac-collocation-words');
    if (colEl) {
      colEl.innerHTML = tokenizeWords(item.collocation)
        .map((w, i) => `<span class="w-tok" data-widx="${i}">${escapeHtml(w)}</span>`)
        .join(' ');
      colEl.onclick = () => {
        if (settings.hideEnglish || settings.practiceMode === 'output') {
          this.tempRevealEnglish = !this.tempRevealEnglish;
          this._applyBlurState();
        }
      };
    }

    const ngWrap = document.getElementById('prac-ng-box');
    if (ngWrap) {
      ngWrap.hidden = !settings.showNgTrap;
      const ngText = document.getElementById('prac-ng-text');
      if (ngText) ngText.textContent = `× ${item.ngTrap}`;
    }

    const jaEl = document.getElementById('prac-ja');
    if (jaEl) jaEl.textContent = item.ja;

    // Hydrate realistic scene photograph if enabled & available
    const photoBox = document.getElementById('prac-photo-box');
    const photoImg = document.getElementById('prac-scene-img');
    if (photoBox && photoImg) {
      if (settings.showScenePhoto === false || item.isCustom) {
        photoBox.hidden = true;
      } else {
        photoLoader.hydrateImageElement(photoImg, item.id, photoBox);
      }
    }

    const sentEl = document.getElementById('prac-sentence-words');
    if (sentEl) {
      sentEl.innerHTML = renderKaraokeSentenceHtml(item);
      sentEl.onclick = () => {
        if (settings.hideEnglish || settings.practiceMode === 'output') {
          this.tempRevealEnglish = !this.tempRevealEnglish;
          this._applyBlurState();
        }
      };
    }

    const sentJaEl = document.getElementById('prac-sentence-ja');
    if (sentJaEl) sentJaEl.textContent = item.sentenceJa;

    const tipEl = document.getElementById('prac-tip');
    if (tipEl) tipEl.textContent = item.tip;

    this._applyBlurState();
    this._refreshStatsBadges();
    this._refreshRecordingButtons();

    if (!keepPlayState && !this.isPlaying) {
      this._updatePlayUi(false, item.isCustom ? 'ブラウザ音声モード（マイ追加）' : 'Neural HD 音声準備完了', 0);
    }

    // Inline quick 4-choice check
    this._renderInlineQuiz(item);

    // Pronunciation box reset if switched item
    const pronBox = document.getElementById('pron-result-box');
    if (pronBox && !this.lastPronResult) {
      pronBox.hidden = true;
      pronBox.innerHTML = '';
    }
  }

  _renderInlineQuiz(item) {
    const wrap = document.getElementById('prac-inline-quiz');
    const toggleBtn = document.getElementById('btn-prac-quiz-toggle');
    if (toggleBtn) {
      toggleBtn.textContent = this.quizOpen ? '▲ 4択クイズを閉じる' : '📝 この表現を4択穴埋めで即チェック';
    }
    if (!wrap) return;
    wrap.hidden = !this.quizOpen;
    if (!this.quizOpen) return;

    const answered = this.quizSelected !== null;
    const choicesHtml = item.choices
      .map((ch, idx) => {
        let cls = 'quiz-opt-btn';
        if (answered) {
          if (idx === item.answer) cls += ' is-correct';
          else if (idx === this.quizSelected) cls += ' is-wrong';
        }
        return `<button type="button" class="${cls}" data-qidx="${idx}" ${answered ? 'disabled' : ''}>${escapeHtml(ch)}</button>`;
      })
      .join('');

    const feedbackHtml = answered
      ? `<div class="inline-quiz-feedback ${this.quizSelected === item.answer ? 'ok' : 'ng'}">
          ${
            this.quizSelected === item.answer
              ? '⭕ 正解！ネイティブの自然な結びつきです。'
              : `❌ 惜しい！正解は <strong>${escapeHtml(item.choices[item.answer])}</strong>（× ${escapeHtml(item.ngTrap)} に注意）`
          }
        </div>`
      : '';

    wrap.innerHTML = `
      <p class="inline-quiz-stem">${escapeHtml(item.quizStem)}</p>
      <div class="inline-quiz-grid">${choicesHtml}</div>
      ${feedbackHtml}
    `;

    wrap.querySelectorAll('[data-qidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.qidx);
        this.quizSelected = idx;
        const isCorrect = idx === item.answer;
        store.recordQuizResult(item.id, isCorrect);
        this._renderInlineQuiz(item);
        this._refreshStatsBadges();
        this.onStateChange?.();
      });
    });
  }
}
