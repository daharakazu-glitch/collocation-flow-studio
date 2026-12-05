// Main Application Bootstrap: Tab Router, Typography & Theme Manager, Settings Modal & Backup

import { BUILTIN_COLLOCATIONS } from './data/index.js';
import { store, FONT_PRESETS } from './storage.js';
import { audioEngine } from './audio-engine.js';
import { PracticeStudio } from './ui-practice.js';
import { LibraryView } from './ui-library.js';
import { MockExamView } from './ui-mock.js';
import { PrintBuilderView } from './ui-print.js';
import { ProgressDashboardView } from './ui-progress.js';

class CollocationFlowApp {
  constructor() {
    this.activeTab = 'practice';
    const getAllItems = () => store.getAllItems(BUILTIN_COLLOCATIONS);

    this.practice = new PracticeStudio({
      getAllItems,
      onStateChange: () => this.refreshGlobalBadges(),
    });

    this.library = new LibraryView({
      getAllItems,
      onOpenInStudio: (itemId) => {
        this.switchTab('practice');
        this.practice.jumpToItem(itemId);
      },
      onPracticeFiltered: (ids, label) => {
        this.switchTab('practice');
        this.practice.loadCustomQueue(ids, label);
      },
      onItemsChanged: () => {
        this.practice.rebuildPlaylist(false);
        this.printBuilder.render();
        this.progress.render();
        this.refreshGlobalBadges();
      },
    });

    this.mockExam = new MockExamView({
      getAllItems,
      onReviewInStudio: (ids, label) => {
        this.switchTab('practice');
        this.practice.loadCustomQueue(ids, label);
      },
      onExamCompleted: () => {
        this.progress.render();
        this.refreshGlobalBadges();
      },
    });

    this.printBuilder = new PrintBuilderView({ getAllItems });
    this.progress = new ProgressDashboardView({ getAllItems });
  }

  async init() {
    this._populateFontControls();
    this.applyAppearance();
    this._bindGlobalEvents();

    this.practice.init();
    this.library.init();
    this.mockExam.init();
    this.printBuilder.init();
    this.progress.render();
    this.refreshGlobalBadges();

    const hasNeural = await audioEngine.waitReady();
    const badge = document.getElementById('hdr-neural-badge');
    if (badge) {
      badge.textContent = hasNeural ? '✨ US / UK Neural HD 音声' : '🔊 ブラウザ内蔵音声';
      badge.classList.toggle('neural-ready', hasNeural);
    }
  }

  _populateFontControls() {
    const quickSel = document.getElementById('quick-font-select');
    const modalSel = document.getElementById('set-font-family');
    const optionsHtml = FONT_PRESETS.map(
      (f) => `<option value="${f.id}">${f.short}</option>`
    ).join('');
    const fullOptionsHtml = FONT_PRESETS.map(
      (f) => `<option value="${f.id}">${f.label}</option>`
    ).join('');
    if (quickSel) quickSel.innerHTML = optionsHtml;
    if (modalSel) modalSel.innerHTML = fullOptionsHtml;
  }

  applyAppearance() {
    const s = store.getSettings();
    const root = document.documentElement;
    root.dataset.theme = s.theme === 'dark' ? 'dark' : 'light';

    const preset = store.getFontPreset(s.fontFamily);
    root.style.setProperty('--font-body', preset.stack);

    const clampedSize = Math.max(80, Math.min(150, Number(s.fontSize) || 100));
    root.style.setProperty('--font-scale', String(clampedSize / 100));

    const quickSel = document.getElementById('quick-font-select');
    if (quickSel) quickSel.value = preset.id;

    const resetBtn = document.getElementById('btn-font-reset');
    if (resetBtn) resetBtn.textContent = `${clampedSize}%`;

    const themeBtn = document.getElementById('btn-theme-toggle');
    if (themeBtn) {
      themeBtn.textContent = s.theme === 'dark' ? '☀️ ライト' : '🌙 ダーク';
    }

    // Sync settings modal fields
    const mFont = document.getElementById('set-font-family');
    if (mFont) mFont.value = preset.id;
    const mSize = document.getElementById('set-font-size');
    if (mSize) mSize.value = String(clampedSize);
    const mSizeVal = document.getElementById('set-font-size-val');
    if (mSizeVal) mSizeVal.textContent = `${clampedSize}%`;

    const mSlow = document.getElementById('set-slow-rate');
    if (mSlow) mSlow.value = String(s.slowRate || 0.78);
    const mSlowVal = document.getElementById('set-slow-rate-val');
    if (mSlowVal) mSlowVal.textContent = `${Number(s.slowRate || 0.78).toFixed(2)}x`;

    const mPause = document.getElementById('set-pause-sec');
    if (mPause) mPause.value = String(s.pauseSec || 2.0);
    const mPauseVal = document.getElementById('set-pause-sec-val');
    if (mPauseVal) mPauseVal.textContent = `${Number(s.pauseSec || 2.0).toFixed(1)}秒`;

    const mGoal = document.getElementById('set-daily-goal');
    if (mGoal) mGoal.value = String(s.dailyGoal || 15);
  }

  refreshGlobalBadges() {
    const all = store.getAllItems(BUILTIN_COLLOCATIONS);
    const prof = store.computeProficiency(all);
    const streak = store.getStreak();

    const streakEl = document.getElementById('hdr-streak-badge');
    if (streakEl) streakEl.textContent = `🔥 ${streak}日連続`;

    const scoreEl = document.getElementById('hdr-score-badge');
    if (scoreEl) scoreEl.textContent = `🎯 習熟度 ${prof.score1000} pt（習得 ${prof.mastered}/${prof.total}）`;

    const libTabCount = document.getElementById('tab-lib-count');
    if (libTabCount) libTabCount.textContent = String(all.length);
  }

  switchTab(tabName) {
    if (this.activeTab === 'practice' && tabName !== 'practice') {
      this.practice.stopAll();
    } else {
      audioEngine.stop();
    }
    this.activeTab = tabName;

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      const isAct = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    const panes = ['practice', 'library', 'mock', 'print', 'progress'];
    panes.forEach((p) => {
      const el = document.getElementById(`tab-${p}`);
      if (el) el.hidden = p !== tabName;
    });

    if (tabName === 'practice') this.practice.render();
    else if (tabName === 'library') this.library.render();
    else if (tabName === 'print') this.printBuilder.render();
    else if (tabName === 'progress') this.progress.render();
  }

  _adjustFontSize(delta) {
    const cur = Number(store.getSettings().fontSize) || 100;
    const next = Math.max(80, Math.min(150, cur + delta));
    store.updateSettings({ fontSize: next });
    this.applyAppearance();
  }

  _bindGlobalEvents() {
    // Tab buttons
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    // Quick typography bar
    document.getElementById('quick-font-select')?.addEventListener('change', (e) => {
      store.updateSettings({ fontFamily: e.target.value });
      this.applyAppearance();
    });

    document.getElementById('btn-font-smaller')?.addEventListener('click', () => this._adjustFontSize(-5));
    document.getElementById('btn-font-larger')?.addEventListener('click', () => this._adjustFontSize(5));
    document.getElementById('btn-font-reset')?.addEventListener('click', () => {
      store.updateSettings({ fontSize: 100 });
      this.applyAppearance();
    });

    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
      const cur = store.getSettings().theme;
      store.updateSettings({ theme: cur === 'dark' ? 'light' : 'dark' });
      this.applyAppearance();
    });

    // Keyboard shortcuts when on Practice tab
    window.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (this.activeTab === 'practice') {
        this.practice.handleShortcut(e);
      }
    });

    // Settings Modal
    const settingsDialog = document.getElementById('modal-settings');
    document.getElementById('btn-open-settings')?.addEventListener('click', () => {
      this.applyAppearance();
      settingsDialog?.showModal();
    });
    document.getElementById('btn-close-settings')?.addEventListener('click', () => {
      settingsDialog?.close();
    });

    document.getElementById('set-font-family')?.addEventListener('change', (e) => {
      store.updateSettings({ fontFamily: e.target.value });
      this.applyAppearance();
    });

    document.getElementById('set-font-size')?.addEventListener('input', (e) => {
      store.updateSettings({ fontSize: Number(e.target.value) });
      this.applyAppearance();
    });

    document.getElementById('set-slow-rate')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      store.updateSettings({ slowRate: v });
      const lbl = document.getElementById('set-slow-rate-val');
      if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
    });

    document.getElementById('set-pause-sec')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      store.updateSettings({ pauseSec: v });
      const lbl = document.getElementById('set-pause-sec-val');
      if (lbl) lbl.textContent = `${v.toFixed(1)}秒`;
    });

    document.getElementById('set-daily-goal')?.addEventListener('change', (e) => {
      const v = Math.max(5, Math.min(100, Number(e.target.value) || 15));
      store.updateSettings({ dailyGoal: v });
      this.progress.render();
    });

    // Backup Export / Import / Reset
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const data = store.exportJSON();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `collocation-flow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('input-import-json')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        store.importJSON(text);
        this.applyAppearance();
        this.practice.rebuildPlaylist(false);
        this.library.render();
        this.mockExam.renderLobby();
        this.printBuilder.render();
        this.progress.render();
        this.refreshGlobalBadges();
        window.alert('学習データの復元が完了しました！');
      } catch (err) {
        window.alert(`インポート失敗: ${err.message}`);
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('btn-reset-data')?.addEventListener('click', () => {
      if (window.confirm('すべての学習進捗・模試履歴・マイコロケーションを初期化しますか？（元に戻せません）')) {
        store.resetAll();
        this.practice.rebuildPlaylist(false);
        this.library.render();
        this.mockExam.renderLobby();
        this.printBuilder.render();
        this.progress.render();
        this.refreshGlobalBadges();
        settingsDialog?.close();
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new CollocationFlowApp();
  app.init();
});
