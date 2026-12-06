// Question Selector & A4 PDF Print Sheet Builder
// Supports 2 Print Layouts:
//   1) 'test': 4-Choice Fill-in Test Booklet + Bubble Mark Sheet + Page-Break Answer Key & NG Trap Notes
//   2) 'sheet': Collocation Memorization Checklist Table (⭕ Native vs ❌ NG Trap + Example + Checkboxes)

import { LEVELS_META, CATEGORIES_META } from './data/index.js';
import { store, FONT_PRESETS } from './storage.js';
import { photoLoader } from './photo-loader.js';
import { renderSentenceWithUnderline } from './collocation-hl.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class PrintBuilderView {
  constructor({ getAllItems }) {
    this.getAllItems = getAllItems;
    this.printMode = 'test'; // 'test' | 'sheet'
    this.sheetTitle = 'Collocation Flow Studio — 厳選コロケーション演習シート';
    this.printFont = 'times';
    this.includePhotos = true;
    this.filterLevel = 'all';
    this.filterCategory = 'all';
    this.filterStatus = 'all';
    this.selectedIds = new Set();
    this.initializedSelection = false;
  }

  init() {
    this._populateControls();
    this._bindEvents();
    // Pre-select 15 balanced items on first load so preview is immediately rich and ready to print
    if (!this.initializedSelection) {
      const all = this.getAllItems();
      all.slice(0, 10).forEach((it) => this.selectedIds.add(it.id));
      this.initializedSelection = true;
    }
    this.render();
  }

  _populateControls() {
    const catSel = document.getElementById('print-filter-category');
    if (catSel) {
      catSel.innerHTML = [
        '<option value="all">全カテゴリー</option>',
        ...CATEGORIES_META.map((c) => `<option value="${c.id}">${c.icon} ${escapeHtml(c.label)}</option>`),
      ].join('');
    }
    const fontSel = document.getElementById('print-font-select');
    if (fontSel) {
      fontSel.innerHTML = FONT_PRESETS.slice(0, 5)
        .map((f) => `<option value="${f.id}">${escapeHtml(f.label)}</option>`)
        .join('');
      fontSel.value = this.printFont;
    }
  }

  _bindEvents() {
    document.querySelectorAll('[data-print-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.printMode = btn.dataset.printMode;
        document.querySelectorAll('[data-print-mode]').forEach((b) =>
          b.classList.toggle('active', b.dataset.printMode === this.printMode)
        );
        this.renderPreview();
      });
    });

    document.getElementById('print-title-input')?.addEventListener('input', (e) => {
      this.sheetTitle = e.target.value || 'Collocation Flow Studio 演習シート';
      this.renderPreview();
    });

    document.getElementById('print-font-select')?.addEventListener('change', (e) => {
      this.printFont = e.target.value;
      this.renderPreview();
    });

    document.getElementById('print-include-photos')?.addEventListener('change', (e) => {
      this.includePhotos = e.target.checked;
      this.renderPreview();
    });

    document.getElementById('print-filter-level')?.addEventListener('change', (e) => {
      this.filterLevel = e.target.value;
      this.renderSelectorList();
    });

    document.getElementById('print-filter-category')?.addEventListener('change', (e) => {
      this.filterCategory = e.target.value;
      this.renderSelectorList();
    });

    document.getElementById('print-filter-status')?.addEventListener('change', (e) => {
      this.filterStatus = e.target.value;
      this.renderSelectorList();
    });

    document.getElementById('btn-print-select-filtered')?.addEventListener('click', () => {
      this._getFilteredItems().forEach((it) => this.selectedIds.add(it.id));
      this.render();
    });

    document.getElementById('btn-print-random-20')?.addEventListener('click', () => {
      const pool = [...this._getFilteredItems()];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      this.selectedIds.clear();
      pool.slice(0, 20).forEach((it) => this.selectedIds.add(it.id));
      this.render();
    });

    document.getElementById('btn-print-weak-20')?.addEventListener('click', () => {
      const weak = this.getAllItems().filter((it) => store.getItemProgress(it.id).status !== 'mastered');
      this.selectedIds.clear();
      weak.slice(0, 20).forEach((it) => this.selectedIds.add(it.id));
      this.render();
    });

    document.getElementById('btn-print-clear')?.addEventListener('click', () => {
      this.selectedIds.clear();
      this.render();
    });

    document.getElementById('btn-print-exec')?.addEventListener('click', () => {
      if (this.selectedIds.size === 0) {
        window.alert('印刷するアイテムを1件以上選択してください。');
        return;
      }
      window.print();
    });
  }

  _getFilteredItems() {
    return this.getAllItems().filter((it) => {
      if (this.filterLevel !== 'all' && Number(it.level) !== Number(this.filterLevel)) return false;
      if (this.filterCategory !== 'all' && it.category !== this.filterCategory) return false;
      if (this.filterStatus !== 'all') {
        const p = store.getItemProgress(it.id);
        if (this.filterStatus === 'favorite') return Boolean(p.favorite);
        return p.status === this.filterStatus;
      }
      return true;
    });
  }

  render() {
    this.renderSelectorList();
    this.renderPreview();
  }

  renderSelectorList() {
    const filtered = this._getFilteredItems();
    const listEl = document.getElementById('print-selector-list');
    const countBadge = document.getElementById('print-selected-count');
    if (countBadge) {
      countBadge.textContent = `選択中: ${this.selectedIds.size} 問`;
    }
    if (!listEl) return;

    listEl.innerHTML = filtered
      .map((it) => {
        const checked = this.selectedIds.has(it.id) ? 'checked' : '';
        const lvMeta = LEVELS_META[it.level] || LEVELS_META[1];
        return `
          <label class="print-pick-row ${checked ? 'is-picked' : ''}">
            <input type="checkbox" data-pick-id="${it.id}" ${checked} />
            <span class="id-chip">#${String(it.id).padStart(3, '0')}</span>
            <span class="level-badge ${lvMeta.cls}">${escapeHtml(lvMeta.short)}</span>
            <strong class="pick-col">${escapeHtml(it.collocation)}</strong>
            <span class="pick-ng">× ${escapeHtml(it.ngTrap)}</span>
            <span class="pick-ja">${escapeHtml(it.ja)}</span>
          </label>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-pick-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = Number(cb.dataset.pickId);
        if (cb.checked) this.selectedIds.add(id);
        else this.selectedIds.delete(id);
        if (countBadge) countBadge.textContent = `選択中: ${this.selectedIds.size} 問`;
        cb.closest('.print-pick-row')?.classList.toggle('is-picked', cb.checked);
        this.renderPreview();
      });
    });
  }

  renderPreview() {
    const preview = document.getElementById('print-preview-sheet');
    if (!preview) return;

    const fontPreset = store.getFontPreset(this.printFont);
    preview.style.fontFamily = fontPreset.stack;

    const pickedItems = this.getAllItems().filter((it) => this.selectedIds.has(it.id));
    if (!pickedItems.length) {
      preview.innerHTML = `<div class="empty-panel"><p>左（または上）のリストから印刷したいコロケーションを選択すると、ここにA4印刷プレビューが生成されます。</p></div>`;
      return;
    }

    const dateStr = new Date().toLocaleDateString('ja-JP', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    if (this.printMode === 'sheet') {
      const showImgCol = this.includePhotos;
      const rowsHtml = pickedItems
        .map(
          (it, idx) => `
            <tr>
              <td class="col-chk">□ □ □</td>
              <td class="col-num">${idx + 1}</td>
              ${
                showImgCol
                  ? `<td class="col-img"><img class="sheet-photo-thumb" data-sheet-photo="${it.id}" alt="" hidden /></td>`
                  : ''
              }
              <td class="col-phrase">
                <strong>${escapeHtml(it.collocation)}</strong>
                <div class="sheet-ng">NG: × ${escapeHtml(it.ngTrap)}</div>
              </td>
              <td class="col-ja">${escapeHtml(it.ja)}</td>
              <td class="col-ex">
                <div>${renderSentenceWithUnderline(it)}</div>
                <div class="sheet-ex-ja">${escapeHtml(it.sentenceJa)}</div>
              </td>
            </tr>
          `
        )
        .join('');

      preview.innerHTML = `
        <div class="a4-page">
          <header class="a4-header">
            <div>
              <h2>${escapeHtml(this.sheetTitle)}</h2>
              <p class="a4-sub">コロケーション暗記＆反復チェックシート（全 ${pickedItems.length} 語句）</p>
            </div>
            <div class="a4-meta-box">
              <div>作成日: ${escapeHtml(dateStr)}</div>
              <div>氏名 / 学習日: ____________________</div>
            </div>
          </header>

          <table class="a4-study-table">
            <thead>
              <tr>
                <th>3回反復</th>
                <th>No.</th>
                ${showImgCol ? '<th>状況イメージ</th>' : ''}
                <th>⭕ ネイティブ表現 / ❌ NG直訳</th>
                <th>日本語の意味</th>
                <th>実戦例文・和訳</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
      if (showImgCol) {
        preview.querySelectorAll('[data-sheet-photo]').forEach((img) => {
          photoLoader.hydrateImageElement(img, Number(img.dataset.sheetPhoto));
        });
      }
      return;
    }

    // Mode 'test': 4-Choice Booklet + Mark Sheet + Page-Break Answer Key
    const markBubblesHtml = pickedItems
      .map(
        (_, idx) => `
          <div class="a4-mark-cell">
            <span class="m-no">${idx + 1}.</span>
            <span class="m-opt">Ⓐ Ⓑ Ⓒ Ⓓ</span>
          </div>
        `
      )
      .join('');

    const questionsHtml = pickedItems
      .map(
        (it, idx) => `
          <div class="a4-q-block">
            <p class="a4-q-stem"><strong>${idx + 1}.</strong> ${escapeHtml(it.quizStem)}</p>
            <div class="a4-q-choices">
              ${it.choices.map((ch) => `<span>${escapeHtml(ch)}</span>`).join('')}
            </div>
          </div>
        `
      )
      .join('');

    const answersHtml = pickedItems
      .map(
        (it, idx) => `
          <div class="a4-ans-row">
            <div>
              <strong>${idx + 1}. 正解: ${escapeHtml(it.choices[it.answer])}</strong>
              — ⭕ <strong>${escapeHtml(it.collocation)}</strong>（${escapeHtml(it.ja)}）
              <span class="a4-ans-ng">［注意NG: × ${escapeHtml(it.ngTrap)}］</span>
            </div>
            <div class="a4-ans-sent">${renderSentenceWithUnderline(it)} ／ ${escapeHtml(it.sentenceJa)}</div>
            <div class="a4-ans-tip">解説: ${escapeHtml(it.tip)}</div>
          </div>
        `
      )
      .join('');

    preview.innerHTML = `
      <div class="a4-page">
        <header class="a4-header">
          <div>
            <h2>${escapeHtml(this.sheetTitle)}</h2>
            <p class="a4-sub">4択穴埋め実戦テスト（全 ${pickedItems.length} 問 ／ 目安時間 ${Math.max(5, Math.ceil(pickedItems.length * 0.5))} 分）</p>
          </div>
          <div class="a4-meta-box">
            <div>実施日: ${escapeHtml(dateStr)}</div>
            <div>氏名: ___________________　得点: ____ / ${pickedItems.length}</div>
          </div>
        </header>

        <section class="a4-marksheet-box">
          <div class="a4-box-title">解答マーク欄（Answer Sheet）</div>
          <div class="a4-mark-grid">${markBubblesHtml}</div>
        </section>

        <section class="a4-questions-list">
          ${questionsHtml}
        </section>
      </div>

      <div class="a4-page page-break-before">
        <header class="a4-header">
          <div>
            <h2>${escapeHtml(this.sheetTitle)} — 解答・NG直訳解説編</h2>
            <p class="a4-sub">別ページ印刷対応（全 ${pickedItems.length} 問）</p>
          </div>
        </header>
        <section class="a4-answers-list">
          ${answersHtml}
        </section>
      </div>
    `;
  }
}
