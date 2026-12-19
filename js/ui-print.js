// Question Selector & A4 PDF Print Sheet Builder
// Supports 3 Print Layouts:
//   1) 'test' : 4-Choice Fill-in Test Booklet + Bubble Mark Sheet + Page-Break Answer Key & NG Trap Notes
//   2) 'write': Handwritten Parentheses Fill-in-the-Blank Test (1-Word Key or Full Collocation Phrase,
//               Optional Initial-Letter Hint, Word Bank & Top Write-in Answer Grid) + Page-Break Answer Key
//   3) 'sheet': Collocation Memorization Checklist Table (⭕ Native vs ❌ NG Trap + Example + Checkboxes)

import { LEVELS_META, CATEGORIES_META } from './data/index.js';
import { store, FONT_PRESETS } from './storage.js';
import { photoLoader } from './photo-loader.js';
import { renderSentenceWithUnderline, lemmatizeWord } from './collocation-hl.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const WRITE_SKIP_DETERMINERS = new Set([
  'a', 'an', 'the', 'my', 'your', 'his', 'her', 'our', 'their', 'its',
  'some', 'any', 'no', 'this', 'that', 'these', 'those', "one's",
  'someone', 'somebody', 'me', 'you', 'him', 'us', 'them',
]);

// Special items whose sentence adapts or inverts the base collocation words
const WRITE_PHRASE_OVERRIDES = {
  29: {
    sentence: 'Checking my phone late at night is a hard habit to break.',
    ja: '夜遅くにスマホを見てしまうのは、なかなかやめられないクセだ。',
    targets: ['habit', 'break'],
  },
  61: {
    sentence: 'We strive to meet our clients’ expectations on every project.',
    ja: '私たちはあらゆるプロジェクトで顧客の期待に応えるよう努めている。',
    targets: ['meet', 'expectations'],
  },
  76: {
    sentence: 'Running a small café requires far more planning than people think.',
    ja: '小さなカフェを経営するには、人が思うよりはるかに多くの計画が必要だ。',
    targets: ['running'],
  },
  78: {
    sentence: 'Could you spare ten minutes this afternoon to review my draft?',
    ja: '今日の午後、私の下書きを見るために10分ほどお時間を割いていただけますか？',
    targets: ['spare', 'minutes'],
  },
  115: {
    sentence: 'Strong customer loyalty helped the hotel weather the economic storm.',
    ja: '厚い顧客層の支えにより、そのホテルは経済的な荒波（嵐）を乗り切ることができた。',
    targets: ['weather', 'storm'],
  },
};

function cleanWord(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9'é]+|[^a-z0-9'é]+$/g, '');
}

function splitWordAffixes(raw) {
  const m = String(raw || '').match(/^([“"'(]*)([A-Za-z0-9'’é-]+)([.,!?;:”"')]*)$/);
  if (!m) return { lead: '', core: String(raw || ''), trail: '' };
  return { lead: m[1], core: m[2], trail: m[3] };
}

function renderBlankTokenHtml(answerWord, initialHint = false) {
  const cleanLen = Math.max(2, String(answerWord || '').length);
  const widthEm = Math.max(7.2, Math.min(13.2, cleanLen * 0.88 + 3.4)).toFixed(1);
  const hint = initialHint && answerWord ? escapeHtml(String(answerWord)[0]) : '';
  return `<span class="a4-write-blank" style="--blank-w:${widthEm}em">(<span class="a4-write-line">${hint}&nbsp;</span>)</span>`;
}

function extractKeyChoiceAnswer(item) {
  const rawChoice = item.choices?.[item.answer] || '';
  const stripped = String(rawChoice).replace(/^\([A-D]\)\s*/, '').trim();
  if (stripped) return stripped;
  return String(item.collocation || '').split(/\s+/)[0] || '';
}

/**
 * Builds question data for handwritten parentheses fill-in-the-blank mode ('write').
 * @param {object} item
 * @param {{ scope: 'key' | 'phrase', initialHint: boolean }} opts
 */
export function buildWriteQuestion(item, { scope = 'key', initialHint = false } = {}) {
  const override = item.id ? WRITE_PHRASE_OVERRIDES[Number(item.id)] : null;
  const jaPrompt = (Number(item.id) === 61 ? WRITE_PHRASE_OVERRIDES[61].ja : item.sentenceJa) || item.ja || '';

  if (scope === 'key') {
    const ansWord = extractKeyChoiceAnswer(item);
    const stemRaw = String(item.quizStem || '');
    if (stemRaw.includes('-------')) {
      const [before, ...rest] = stemRaw.split('-------');
      const after = rest.join('-------');
      const stemHtml = `${escapeHtml(before)}${renderBlankTokenHtml(ansWord, initialHint)}${escapeHtml(after)}`;
      const completedPlain = `${before}${ansWord}${after}`;
      return {
        jaPrompt,
        stemHtml,
        answers: [ansWord],
        completedPlain,
      };
    }
  }

  // Phrase mode (or fallback if custom item had no '-------' placeholder)
  const baseSentence = override ? override.sentence : String(item.sentence || '');
  const sentTokens = baseSentence.split(/\s+/).filter(Boolean);
  const rawTargets = override
    ? override.targets
    : String(item.collocation || '')
        .split(/\s+/)
        .filter(Boolean)
        .filter((w) => !WRITE_SKIP_DETERMINERS.has(cleanWord(w)));

  const colTargets = rawTargets.length ? rawTargets : [extractKeyChoiceAnswer(item)].filter(Boolean);

  let best = null;
  for (let s = 0; s < sentTokens.length; s++) {
    const parts0 = sentTokens[s].split('—');
    const m0 = parts0.findIndex(
      (p) => cleanWord(p) === cleanWord(colTargets[0]) || (lemmatizeWord(p) && lemmatizeWord(p) === lemmatizeWord(colTargets[0]))
    );
    if (m0 === -1) continue;

    let cur = s + 1;
    const hits = [{ idx: s, part: parts0.length > 1 ? m0 : -1 }];
    let ok = true;

    for (let c = 1; c < colTargets.length; c++) {
      let found = null;
      for (let j = cur; j < Math.min(sentTokens.length, cur + 6); j++) {
        const parts = sentTokens[j].split('—');
        const mp = parts.findIndex(
          (p) => cleanWord(p) === cleanWord(colTargets[c]) || (lemmatizeWord(p) && lemmatizeWord(p) === lemmatizeWord(colTargets[c]))
        );
        if (mp !== -1) {
          found = { idx: j, part: parts.length > 1 ? mp : -1 };
          break;
        }
      }
      if (found) {
        hits.push(found);
        cur = found.idx + 1;
      } else {
        ok = false;
        break;
      }
    }

    if (ok) {
      const span = hits[hits.length - 1].idx - hits[0].idx;
      if (!best || span < best.span) {
        best = { hits, span };
      }
    }
  }

  // Fallback for custom sentences with free word order
  const hitMap = new Map();
  if (best) {
    best.hits.forEach((h) => hitMap.set(h.idx, h.part));
  } else {
    const targetLemmas = new Set(colTargets.map(lemmatizeWord).filter(Boolean));
    sentTokens.forEach((tok, idx) => {
      const parts = tok.split('—');
      const mp = parts.findIndex((p) => targetLemmas.has(lemmatizeWord(p)));
      if (mp !== -1) hitMap.set(idx, parts.length > 1 ? mp : -1);
    });
  }

  if (hitMap.size === 0 && String(item.quizStem || '').includes('-------')) {
    const ansWord = extractKeyChoiceAnswer(item);
    const [before, ...rest] = String(item.quizStem).split('-------');
    const after = rest.join('-------');
    return {
      jaPrompt,
      stemHtml: `${escapeHtml(before)}${renderBlankTokenHtml(ansWord, initialHint)}${escapeHtml(after)}`,
      answers: [ansWord],
      completedPlain: `${before}${ansWord}${after}`,
    };
  }

  const answers = [];
  const renderedTokens = sentTokens.map((tok, idx) => {
    if (!hitMap.has(idx)) return escapeHtml(tok);
    const partIdx = hitMap.get(idx);
    if (partIdx !== -1 && tok.includes('—')) {
      const segments = tok.split('—');
      const segOut = segments.map((seg, sIdx) => {
        if (sIdx !== partIdx) return escapeHtml(seg);
        const { lead, core, trail } = splitWordAffixes(seg);
        answers.push(core);
        return `${escapeHtml(lead)}${renderBlankTokenHtml(core, initialHint)}${escapeHtml(trail)}`;
      });
      return segOut.join('—');
    }
    const { lead, core, trail } = splitWordAffixes(tok);
    answers.push(core);
    return `${escapeHtml(lead)}${renderBlankTokenHtml(core, initialHint)}${escapeHtml(trail)}`;
  });

  return {
    jaPrompt,
    stemHtml: renderedTokens.join(' '),
    answers,
    completedPlain: baseSentence,
  };
}

export class PrintBuilderView {
  constructor({ getAllItems }) {
    this.getAllItems = getAllItems;
    this.printMode = 'test'; // 'test' | 'write' | 'sheet'
    this.sheetTitle = 'Collocation Flow Studio — 厳選コロケーション演習シート';
    this.printFont = 'times';
    this.includePhotos = true;
    this.writeScope = 'key'; // 'key' | 'phrase'
    this.writeInitialHint = false;
    this.writeWordBank = false;
    this.writeAnsBox = false;
    this.filterLevel = 'all';
    this.filterCategory = 'all';
    this.filterStatus = 'all';
    this.selectedIds = new Set();
    this.initializedSelection = false;
  }

  init() {
    this._populateControls();
    this._bindEvents();
    if (!this.initializedSelection) {
      const all = this.getAllItems();
      all.slice(0, 10).forEach((it) => this.selectedIds.add(it.id));
      this.initializedSelection = true;
    }
    this._syncModeOptionVisibility();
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

  _syncModeOptionVisibility() {
    const writeOpts = document.getElementById('print-write-options');
    if (writeOpts) {
      writeOpts.hidden = this.printMode !== 'write';
    }
    const photoWrap = document.getElementById('print-photo-opt-wrap');
    if (photoWrap) {
      photoWrap.hidden = this.printMode !== 'sheet';
    }
  }

  _bindEvents() {
    document.querySelectorAll('[data-print-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.printMode = btn.dataset.printMode;
        document.querySelectorAll('[data-print-mode]').forEach((b) =>
          b.classList.toggle('active', b.dataset.printMode === this.printMode)
        );
        this._syncModeOptionVisibility();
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

    document.getElementById('print-write-scope')?.addEventListener('change', (e) => {
      this.writeScope = e.target.value === 'phrase' ? 'phrase' : 'key';
      this.renderPreview();
    });

    document.getElementById('print-write-initial')?.addEventListener('change', (e) => {
      this.writeInitialHint = Boolean(e.target.checked);
      this.renderPreview();
    });

    document.getElementById('print-write-wordbank')?.addEventListener('change', (e) => {
      this.writeWordBank = Boolean(e.target.checked);
      this.renderPreview();
    });

    document.getElementById('print-write-ansbox')?.addEventListener('change', (e) => {
      this.writeAnsBox = Boolean(e.target.checked);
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

  _renderWriteModePreview(preview, pickedItems, dateStr) {
    const built = pickedItems.map((it) => ({
      item: it,
      q: buildWriteQuestion(it, {
        scope: this.writeScope,
        initialHint: this.writeInitialHint,
      }),
    }));

    const scopeLabel =
      this.writeScope === 'phrase'
        ? 'コロケーション全体・カッコ穴埋め記述テスト'
        : 'キー語句1語・カッコ穴埋め記述テスト';
    const estMinutes = Math.max(5, Math.ceil(pickedItems.length * (this.writeScope === 'phrase' ? 0.85 : 0.65)));

    let wordBankHtml = '';
    if (this.writeWordBank) {
      const counts = new Map();
      built.forEach(({ q }) => {
        q.answers.forEach((ans) => {
          const w = String(ans || '').toLowerCase();
          if (!w) return;
          counts.set(w, (counts.get(w) || 0) + 1);
        });
      });
      const sortedWords = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en'));
      const chipsHtml = sortedWords
        .map(
          ([w, cnt]) =>
            `<span class="a4-wb-item">${escapeHtml(w)}${cnt > 1 ? ` <small>×${cnt}</small>` : ''}</span>`
        )
        .join('');
      wordBankHtml = `
        <section class="a4-wordbank-box">
          <div class="a4-box-title">語群（Word Bank — アルファベット順 ／ 文頭は大文字に直して記入）</div>
          <div class="a4-wb-list">${chipsHtml}</div>
        </section>
      `;
    }

    let ansBoxHtml = '';
    if (this.writeAnsBox) {
      const cellsHtml = built
        .map(({ q }, idx) => {
          const lines = q.answers
            .map(() => `<span class="a4-ansbox-blank">(<span class="a4-write-line">&nbsp;</span>)</span>`)
            .join(' ');
          return `
            <div class="a4-write-anscell">
              <span class="m-no">${idx + 1}.</span>
              <span class="a4-ansbox-lines">${lines}</span>
            </div>
          `;
        })
        .join('');
      ansBoxHtml = `
        <section class="a4-marksheet-box">
          <div class="a4-box-title">記述解答欄（Answer Sheet — 文中のカッコまたは下記解答欄に記入）</div>
          <div class="a4-write-ansgrid ${this.writeScope === 'phrase' ? 'is-phrase' : ''}">${cellsHtml}</div>
        </section>
      `;
    }

    const questionsHtml = built
      .map(
        ({ q }, idx) => `
          <div class="a4-q-block a4-write-block">
            <div class="a4-write-ja">
              <span class="a4-q-check" aria-hidden="true">□</span>
              <strong>${idx + 1}.</strong>
              <span>${escapeHtml(q.jaPrompt)}</span>
            </div>
            <p class="a4-write-stem">${q.stemHtml}</p>
          </div>
        `
      )
      .join('');

    const answersHtml = built
      .map(
        ({ item: it, q }, idx) => `
          <div class="a4-ans-row">
            <div>
              <strong>${idx + 1}. 正解: ${escapeHtml(q.answers.join(' / '))}</strong>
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
            <p class="a4-sub">${escapeHtml(scopeLabel)}（全 ${pickedItems.length} 問 ／ 目安時間 ${estMinutes} 分）</p>
          </div>
          <div class="a4-meta-box">
            <div>実施日: ${escapeHtml(dateStr)}</div>
            <div>氏名: ___________________　得点: ____ / ${pickedItems.length}</div>
          </div>
        </header>

        <p class="a4-write-inst">【指示】日本語の意味に合う自然な英語コロケーションになるよう、（　　　）内に適切な英単語を書き入れなさい。</p>

        ${wordBankHtml}
        ${ansBoxHtml}

        <section class="a4-questions-list a4-write-list">
          ${questionsHtml}
        </section>
      </div>

      <div class="a4-page page-break-before">
        <header class="a4-header">
          <div>
            <h2>${escapeHtml(this.sheetTitle)} — 解答・NG直訳解説編</h2>
            <p class="a4-sub">カッコ穴埋め記述テスト 解答解説（全 ${pickedItems.length} 問）</p>
          </div>
        </header>
        <section class="a4-answers-list">
          ${answersHtml}
        </section>
      </div>
    `;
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

    if (this.printMode === 'write') {
      this._renderWriteModePreview(preview, pickedItems, dateStr);
      return;
    }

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
