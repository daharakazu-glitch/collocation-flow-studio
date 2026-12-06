// Collocation Explorer Library & Custom Collocation Creator

import { LEVELS_META, CATEGORIES_META, getCategoryMeta } from './data/index.js';
import { store } from './storage.js';
import { audioEngine } from './audio-engine.js';
import { photoLoader } from './photo-loader.js';
import { renderSentenceWithUnderline } from './collocation-hl.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class LibraryView {
  constructor({ getAllItems, onOpenInStudio, onPracticeFiltered, onItemsChanged }) {
    this.getAllItems = getAllItems;
    this.onOpenInStudio = onOpenInStudio;
    this.onPracticeFiltered = onPracticeFiltered;
    this.onItemsChanged = onItemsChanged;

    this.query = '';
    this.level = 'all';
    this.category = 'all';
    this.status = 'all';
    this.filtered = [];
  }

  init() {
    this._populateSelects();
    this._bindEvents();
    this.render();
  }

  _populateSelects() {
    const catSel = document.getElementById('lib-filter-category');
    if (catSel) {
      catSel.innerHTML = [
        '<option value="all">全カテゴリー</option>',
        ...CATEGORIES_META.map((c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.label)}</option>`),
      ].join('');
    }
    const modalCat = document.getElementById('custom-category');
    if (modalCat) {
      modalCat.innerHTML = CATEGORIES_META.map(
        (c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.label)}</option>`
      ).join('');
    }
  }

  _bindEvents() {
    document.getElementById('lib-search')?.addEventListener('input', (e) => {
      this.query = e.target.value.trim().toLowerCase();
      this.render();
    });

    document.getElementById('lib-filter-level')?.addEventListener('change', (e) => {
      this.level = e.target.value;
      this.render();
    });

    document.getElementById('lib-filter-category')?.addEventListener('change', (e) => {
      this.category = e.target.value;
      this.render();
    });

    document.getElementById('lib-filter-status')?.addEventListener('change', (e) => {
      this.status = e.target.value;
      this.render();
    });

    document.getElementById('btn-lib-practice-filtered')?.addEventListener('click', () => {
      if (!this.filtered.length) return;
      const ids = this.filtered.map((it) => it.id);
      this.onPracticeFiltered?.(ids, `一覧フィルタ結果（${ids.length}件）`);
    });

    // Add Custom Modal
    const dialog = document.getElementById('modal-add-custom');
    document.getElementById('btn-lib-open-add')?.addEventListener('click', () => {
      dialog?.showModal();
    });
    document.getElementById('btn-close-custom-modal')?.addEventListener('click', () => {
      dialog?.close();
    });

    document.getElementById('form-add-custom')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const collocation = document.getElementById('custom-collocation')?.value.trim();
      const ja = document.getElementById('custom-ja')?.value.trim();
      const sentence = document.getElementById('custom-sentence')?.value.trim();
      if (!collocation || !ja || !sentence) return;

      store.addCustomItem({
        collocation,
        ngTrap: document.getElementById('custom-ng')?.value.trim(),
        ja,
        level: Number(document.getElementById('custom-level')?.value || 2),
        category: document.getElementById('custom-category')?.value || 'daily-life',
        sentence,
        sentenceJa: document.getElementById('custom-sentence-ja')?.value.trim(),
        tip: document.getElementById('custom-tip')?.value.trim(),
      });

      e.target.reset();
      dialog?.close();
      this.onItemsChanged?.();
      this.render();
    });
  }

  _computeFiltered() {
    const all = this.getAllItems();
    return all.filter((it) => {
      if (this.level !== 'all' && Number(it.level) !== Number(this.level)) return false;
      if (this.category !== 'all' && it.category !== this.category) return false;
      if (this.status !== 'all') {
        const p = store.getItemProgress(it.id);
        if (this.status === 'favorite') {
          if (!p.favorite) return false;
        } else if (this.status === 'custom') {
          if (!it.isCustom) return false;
        } else if (p.status !== this.status) {
          return false;
        }
      }
      if (this.query) {
        const hay = `${it.collocation} ${it.ngTrap} ${it.ja} ${it.sentence} ${it.sentenceJa} ${it.tip}`.toLowerCase();
        if (!hay.includes(this.query)) return false;
      }
      return true;
    });
  }

  render() {
    const all = this.getAllItems();
    this.filtered = this._computeFiltered();

    const countEl = document.getElementById('lib-count-label');
    if (countEl) {
      countEl.textContent = `表示中 ${this.filtered.length} 件 / 全 ${all.length} 件`;
    }

    const pracBtn = document.getElementById('btn-lib-practice-filtered');
    if (pracBtn) pracBtn.disabled = this.filtered.length === 0;

    const grid = document.getElementById('lib-grid');
    if (!grid) return;

    if (!this.filtered.length) {
      grid.innerHTML = `
        <div class="empty-panel">
          <p>条件に一致するコロケーションが見つかりませんでした。検索語やフィルタを変更してください。</p>
        </div>
      `;
      return;
    }

    const settings = store.getSettings();
    grid.innerHTML = this.filtered
      .map((it) => {
        const p = store.getItemProgress(it.id);
        const lvMeta = LEVELS_META[it.level] || LEVELS_META[1];
        const catMeta = getCategoryMeta(it.category);
        const stMap = {
          new: { label: '未学習', cls: 'st-new' },
          learning: { label: '練習中', cls: 'st-learning' },
          mastered: { label: '習得済み ✓', cls: 'st-mastered' },
        };
        const st = stMap[p.status] || stMap.new;
        return `
          <article class="lib-card" data-cid="${it.id}">
            ${
              !it.isCustom && settings.showScenePhoto !== false
                ? `<div class="lib-photo-wrap" data-lib-photowrap="${it.id}" hidden>
                    <img class="lib-scene-img" data-lib-photo="${it.id}" alt="" loading="lazy" />
                  </div>`
                : ''
            }
            <div class="lib-card-top">
              <div class="lib-badges">
                <span class="id-chip">#${String(it.id).padStart(3, '0')}</span>
                <span class="level-badge ${lvMeta.cls}">${escapeHtml(lvMeta.short)}</span>
                <span class="cat-chip">${catMeta.icon} ${escapeHtml(catMeta.label)}</span>
                <span class="status-pill ${st.cls}">${st.label}</span>
              </div>
              <div class="lib-top-actions">
                <button type="button" class="icon-chip ${p.favorite ? 'is-fav' : ''}" data-lib-fav="${it.id}" title="お気に入り切替">
                  ${p.favorite ? '★' : '☆'}
                </button>
                ${
                  it.isCustom
                    ? `<button type="button" class="icon-chip danger" data-lib-del="${it.id}" title="削除">🗑️</button>`
                    : ''
                }
              </div>
            </div>

            <div class="lib-phrase-row">
              <h3 class="lib-collocation">⭕ ${escapeHtml(it.collocation)}</h3>
              ${
                settings.showNgTrap
                  ? `<span class="ng-pill" title="日本人が陥りやすいNG直訳">❌ × ${escapeHtml(it.ngTrap)}</span>`
                  : ''
              }
            </div>
            <p class="lib-ja">${escapeHtml(it.ja)}</p>

            <div class="lib-example-box">
              <p class="lib-sent-en">${renderSentenceWithUnderline(it)}</p>
              <p class="lib-sent-ja">${escapeHtml(it.sentenceJa)}</p>
            </div>

            <div class="lib-card-footer">
              <div class="lib-audio-btns">
                <button type="button" class="mini-btn" data-lib-play="${it.id}" data-acc="us">🇺🇸 US</button>
                <button type="button" class="mini-btn" data-lib-play="${it.id}" data-acc="uk">🇬🇧 UK</button>
                <button type="button" class="mini-btn" data-lib-slow="${it.id}">🐢 ゆっくり</button>
              </div>
              <button type="button" class="mini-btn primary" data-lib-open="${it.id}">🎧 スタジオで開く</button>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-lib-photo]').forEach((img) => {
      const id = Number(img.dataset.libPhoto);
      const wrap = img.closest('[data-lib-photowrap]');
      photoLoader.hydrateImageElement(img, id, wrap);
    });

    grid.querySelectorAll('[data-lib-play]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.libPlay);
        const acc = btn.dataset.acc || 'us';
        const item = this.getAllItems().find((x) => Number(x.id) === id);
        if (!item) return;
        const token = audioEngine.newSessionToken();
        const rate = store.getSettings().rate || 1.0;
        const ok = await audioEngine.playItemPart({ item, part: 'col', accent: acc, rate, token });
        if (!ok || !audioEngine.isTokenActive(token)) return;
        if (!(await audioEngine.wait(280, token))) return;
        await audioEngine.playItemPart({ item, part: 'sent', accent: acc, rate, token });
        store.recordPlay(item.id, acc);
      });
    });

    grid.querySelectorAll('[data-lib-slow]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.libSlow);
        const item = this.getAllItems().find((x) => Number(x.id) === id);
        if (!item) return;
        const s = store.getSettings();
        const acc = s.accent === 'uk' ? 'uk' : 'us';
        const token = audioEngine.newSessionToken();
        await audioEngine.playItemPart({ item, part: 'sent', accent: acc, rate: s.slowRate || 0.78, token });
        store.recordPlay(item.id, acc);
      });
    });

    grid.querySelectorAll('[data-lib-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onOpenInStudio?.(Number(btn.dataset.libOpen));
      });
    });

    grid.querySelectorAll('[data-lib-fav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.toggleFavorite(Number(btn.dataset.libFav));
        this.render();
      });
    });

    grid.querySelectorAll('[data-lib-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.libDel);
        if (window.confirm('このマイコロケーションを削除しますか？')) {
          store.deleteCustomItem(id);
          this.onItemsChanged?.();
          this.render();
        }
      });
    });
  }
}
