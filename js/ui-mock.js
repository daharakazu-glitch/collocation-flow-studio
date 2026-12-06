// Timed Collocation Mock Exam Mode (30Q Comprehensive / Lv.1–3 20Q / Weak-Point Drill)
// Includes Countdown Timer, Bubble Mark Sheet, Review Flags, 1000-pt Score & Detailed NG-Trap Explanations

import { LEVELS_META, MOCK_COURSES, getCategoryMeta } from './data/index.js';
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

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class MockExamView {
  constructor({ getAllItems, onReviewInStudio, onExamCompleted }) {
    this.getAllItems = getAllItems;
    this.onReviewInStudio = onReviewInStudio;
    this.onExamCompleted = onExamCompleted;

    this.activeExam = null; // { course, questions, answers, flags, currentIdx, remainingSec, startedAt, showHint }
    this.timerId = null;
    this.lastResult = null;
  }

  init() {
    this._bindEvents();
    this.renderLobby();
  }

  _bindEvents() {
    document.getElementById('btn-mock-prev')?.addEventListener('click', () => this.goQuestion(-1));
    document.getElementById('btn-mock-next')?.addEventListener('click', () => this.goQuestion(1));
    document.getElementById('btn-mock-flag')?.addEventListener('click', () => this.toggleFlag());
    document.getElementById('btn-mock-hint')?.addEventListener('click', () => {
      if (!this.activeExam) return;
      this.activeExam.showHint = !this.activeExam.showHint;
      this.renderRunner();
    });
    document.getElementById('btn-mock-submit')?.addEventListener('click', () => {
      if (!this.activeExam) return;
      const unanswered = this.activeExam.answers.filter((a) => a === null).length;
      if (unanswered > 0) {
        const ok = window.confirm(`未回答の問題が ${unanswered} 問あります。採点して終了しますか？`);
        if (!ok) return;
      }
      this.finishExam();
    });
    document.getElementById('btn-mock-abort')?.addEventListener('click', () => {
      if (window.confirm('模試を中断してコース選択画面に戻りますか？')) {
        this._stopTimer();
        this.activeExam = null;
        this.showScreen('lobby');
        this.renderLobby();
      }
    });
    document.getElementById('btn-mock-retry')?.addEventListener('click', () => {
      this.showScreen('lobby');
      this.renderLobby();
    });
    document.getElementById('btn-mock-review-wrong')?.addEventListener('click', () => {
      if (!this.lastResult?.wrongIds?.length) return;
      this.onReviewInStudio?.(this.lastResult.wrongIds, '模試の復習対象コロケーション');
    });
  }

  showScreen(name) {
    const lobby = document.getElementById('mock-lobby');
    const runner = document.getElementById('mock-runner');
    const result = document.getElementById('mock-result');
    if (lobby) lobby.hidden = name !== 'lobby';
    if (runner) runner.hidden = name !== 'runner';
    if (result) result.hidden = name !== 'result';
  }

  _getWeakCandidates() {
    const all = this.getAllItems();
    return all.filter((it) => {
      const p = store.getItemProgress(it.id);
      if (p.quizAttempts > p.quizCorrect) return true;
      return p.status !== 'mastered';
    });
  }

  renderLobby() {
    this.showScreen('lobby');
    const grid = document.getElementById('mock-course-grid');
    if (!grid) return;

    const weakPool = this._getWeakCandidates();
    const weakCount = Math.min(20, weakPool.length);

    const coursesHtml = MOCK_COURSES.map(
      (c) => `
        <div class="course-card">
          <div class="course-meta">
            <span class="course-pill">全 ${c.count} 問</span>
            <span class="course-pill">⏱ 制限 ${c.minutes} 分</span>
          </div>
          <h3>${escapeHtml(c.title)}</h3>
          <p>${escapeHtml(c.desc)}</p>
          <button type="button" class="btn-primary full-w" data-start-course="${c.id}">模試を開始する ▶</button>
        </div>
      `
    ).join('');

    const weakCardHtml = `
      <div class="course-card weak-special">
        <div class="course-meta">
          <span class="course-pill accent">全 ${weakCount} 問</span>
          <span class="course-pill">⏱ 制限 10 分</span>
        </div>
        <h3>🔥 弱点・未習得 集中克服テスト</h3>
        <p>過去に間違えた問題や、まだ「習得済み」になっていないコロケーションから優先出題します（対象候補: ${weakPool.length}件）。</p>
        <button type="button" class="btn-primary full-w" data-start-course="weak-20" ${
          weakCount === 0 ? 'disabled' : ''
        }>${weakCount === 0 ? 'すべて習得済みです！🎉' : '弱点克服テストを開始 ▶'}</button>
      </div>
    `;

    grid.innerHTML = coursesHtml + weakCardHtml;
    grid.querySelectorAll('[data-start-course]').forEach((btn) => {
      btn.addEventListener('click', () => this.startCourse(btn.dataset.startCourse));
    });

    const recentBox = document.getElementById('mock-lobby-recent');
    if (recentBox) {
      const hist = store.getMockHistory();
      if (!hist.length) {
        recentBox.innerHTML = '<p class="muted-note">まだ模試の受験履歴がありません。まずは「総合コロケーション実力診断（30問）」で現在のスコアを測定しましょう！</p>';
      } else {
        const latest = hist[0];
        const bestScore = hist.reduce((m, h) => Math.max(m, h.score1000 || 0), 0);
        recentBox.innerHTML = `
          <div class="recent-mock-strip">
            <span>🏆 最高スコア: <strong>${bestScore} / 1000点</strong></span>
            <span>🕒 直近の結果: ${escapeHtml(latest.title)} — <strong>${latest.correct}/${latest.total}問正解 (${latest.accuracy}%)</strong> [${escapeHtml(latest.cefr)}]</span>
          </div>
        `;
      }
    }
  }

  startCourse(courseId) {
    audioEngine.stop();
    const all = this.getAllItems();
    let course;
    let questions = [];

    if (courseId === 'weak-20') {
      const pool = shuffleArray(this._getWeakCandidates());
      questions = pool.slice(0, 20);
      course = {
        id: 'weak-20',
        title: '🔥 弱点・未習得 集中克服テスト',
        minutes: 10,
        count: questions.length,
      };
    } else {
      course = MOCK_COURSES.find((c) => c.id === courseId) || MOCK_COURSES[0];
      if (course.levelFilter) {
        questions = shuffleArray(all.filter((it) => Number(it.level) === course.levelFilter)).slice(0, course.count);
      } else {
        // Balanced 10 per level for all-30
        const lv1 = shuffleArray(all.filter((it) => it.level === 1)).slice(0, 10);
        const lv2 = shuffleArray(all.filter((it) => it.level === 2)).slice(0, 10);
        const lv3 = shuffleArray(all.filter((it) => it.level === 3)).slice(0, 10);
        questions = shuffleArray([...lv1, ...lv2, ...lv3]);
      }
    }

    if (!questions.length) return;

    this._stopTimer();
    this.activeExam = {
      course,
      questions,
      answers: new Array(questions.length).fill(null),
      flags: new Array(questions.length).fill(false),
      currentIdx: 0,
      remainingSec: course.minutes * 60,
      totalSec: course.minutes * 60,
      startedAt: Date.now(),
      showHint: false,
    };

    this.showScreen('runner');
    this.renderRunner();

    this.timerId = setInterval(() => {
      if (!this.activeExam) return;
      this.activeExam.remainingSec -= 1;
      if (this.activeExam.remainingSec <= 0) {
        this.activeExam.remainingSec = 0;
        this.finishExam();
        return;
      }
      this._updateTimerDisplay();
    }, 1000);
  }

  _stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  _updateTimerDisplay() {
    if (!this.activeExam) return;
    const el = document.getElementById('mock-timer');
    if (!el) return;
    const m = String(Math.floor(this.activeExam.remainingSec / 60)).padStart(2, '0');
    const s = String(this.activeExam.remainingSec % 60).padStart(2, '0');
    el.textContent = `⏱ ${m}:${s}`;
    el.classList.toggle('urgent', this.activeExam.remainingSec <= 60);
  }

  goQuestion(delta) {
    if (!this.activeExam) return;
    const len = this.activeExam.questions.length;
    this.activeExam.currentIdx = Math.max(0, Math.min(len - 1, this.activeExam.currentIdx + delta));
    this.renderRunner();
  }

  toggleFlag() {
    if (!this.activeExam) return;
    const idx = this.activeExam.currentIdx;
    this.activeExam.flags[idx] = !this.activeExam.flags[idx];
    this.renderRunner();
  }

  renderRunner() {
    const ex = this.activeExam;
    if (!ex) return;

    const q = ex.questions[ex.currentIdx];
    const lvMeta = LEVELS_META[q.level] || LEVELS_META[1];
    const catMeta = getCategoryMeta(q.category);

    const titleEl = document.getElementById('mock-active-title');
    if (titleEl) titleEl.textContent = ex.course.title;
    this._updateTimerDisplay();

    const answeredCount = ex.answers.filter((a) => a !== null).length;
    const progEl = document.getElementById('mock-progress-label');
    if (progEl) {
      progEl.textContent = `Q.${ex.currentIdx + 1} / ${ex.questions.length}（回答済 ${answeredCount}）`;
    }

    const flagBtn = document.getElementById('btn-mock-flag');
    if (flagBtn) {
      flagBtn.classList.toggle('active', ex.flags[ex.currentIdx]);
      flagBtn.textContent = ex.flags[ex.currentIdx] ? '🚩 見直しON' : '🏳️ 見直しフラグ';
    }

    const qMetaEl = document.getElementById('mock-q-meta');
    if (qMetaEl) {
      qMetaEl.innerHTML = `
        <span class="id-chip">問題 ${ex.currentIdx + 1}</span>
        <span class="level-badge ${lvMeta.cls}">${escapeHtml(lvMeta.short)}</span>
        <span class="cat-chip">${catMeta.icon} ${escapeHtml(catMeta.label)}</span>
      `;
    }

    const stemEl = document.getElementById('mock-stem');
    if (stemEl) stemEl.textContent = q.quizStem;

    const hintBtn = document.getElementById('btn-mock-hint');
    if (hintBtn) {
      hintBtn.textContent = ex.showHint ? '🙈 日本語訳ヒントを隠す' : '💡 日本語訳ヒントを見る';
    }
    const hintText = document.getElementById('mock-hint-text');
    if (hintText) {
      hintText.hidden = !ex.showHint;
      hintText.textContent = `意味ヒント: ${q.sentenceJa}`;
    }

    const choicesWrap = document.getElementById('mock-choices');
    if (choicesWrap) {
      const selected = ex.answers[ex.currentIdx];
      choicesWrap.innerHTML = q.choices
        .map(
          (ch, cIdx) => `
            <button type="button" class="mock-choice-btn ${selected === cIdx ? 'selected' : ''}" data-mc-idx="${cIdx}">
              ${escapeHtml(ch)}
            </button>
          `
        )
        .join('');

      choicesWrap.querySelectorAll('[data-mc-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const choiceIdx = Number(btn.dataset.mcIdx);
          ex.answers[ex.currentIdx] = choiceIdx;
          if (ex.currentIdx < ex.questions.length - 1) {
            setTimeout(() => {
              if (this.activeExam === ex) {
                ex.currentIdx += 1;
                this.renderRunner();
              }
            }, 180);
          } else {
            this.renderRunner();
          }
        });
      });
    }

    const prevBtn = document.getElementById('btn-mock-prev');
    const nextBtn = document.getElementById('btn-mock-next');
    if (prevBtn) prevBtn.disabled = ex.currentIdx === 0;
    if (nextBtn) nextBtn.disabled = ex.currentIdx === ex.questions.length - 1;

    // Bubble sheet navigator
    const sheet = document.getElementById('mock-sheet-grid');
    if (sheet) {
      sheet.innerHTML = ex.questions
        .map((_, idx) => {
          const cls = [
            'sheet-bubble',
            idx === ex.currentIdx ? 'current' : '',
            ex.answers[idx] !== null ? 'answered' : '',
            ex.flags[idx] ? 'flagged' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return `<button type="button" class="${cls}" data-jump-q="${idx}">${idx + 1}</button>`;
        })
        .join('');
      sheet.querySelectorAll('[data-jump-q]').forEach((b) => {
        b.addEventListener('click', () => {
          ex.currentIdx = Number(b.dataset.jumpQ);
          this.renderRunner();
        });
      });
    }
  }

  finishExam() {
    this._stopTimer();
    const ex = this.activeExam;
    if (!ex) return;

    const elapsedSec = Math.max(1, Math.round((Date.now() - ex.startedAt) / 1000));
    let correct = 0;
    let weightedEarned = 0;
    let weightedMax = 0;
    const wrongIds = [];
    const byLevel = {
      1: { c: 0, t: 0 },
      2: { c: 0, t: 0 },
      3: { c: 0, t: 0 },
    };

    ex.questions.forEach((q, idx) => {
      const userAns = ex.answers[idx];
      const isOk = userAns === q.answer;
      const weight = q.level === 3 ? 1.25 : q.level === 2 ? 1.0 : 0.85;
      weightedMax += weight;
      if (isOk) {
        correct += 1;
        weightedEarned += weight;
      } else {
        wrongIds.push(q.id);
      }
      if (byLevel[q.level]) {
        byLevel[q.level].t += 1;
        if (isOk) byLevel[q.level].c += 1;
      }
      store.recordQuizResult(q.id, isOk);
    });

    const total = ex.questions.length;
    const accuracy = Math.round((correct / total) * 100);
    const score1000 = Math.round((weightedEarned / (weightedMax || 1)) * 1000);

    let cefr = 'A2 基礎固めステージ';
    if (score1000 >= 900) cefr = 'C1 ネイティブ級の洗練度';
    else if (score1000 >= 750) cefr = 'B2+ ビジネス即戦力レベル';
    else if (score1000 >= 600) cefr = 'B2 実戦コロケーション定着圏';
    else if (score1000 >= 420) cefr = 'B1 日常会話コア習得圏';

    const summary = {
      courseId: ex.course.id,
      title: ex.course.title,
      correct,
      total,
      accuracy,
      score1000,
      cefr,
      elapsedSec,
    };
    store.recordMockExam(summary);

    this.lastResult = {
      ...summary,
      questions: ex.questions,
      answers: ex.answers,
      wrongIds,
      byLevel,
    };
    this.activeExam = null;
    this.onExamCompleted?.();
    this.showScreen('result');
    this.renderResult();
  }

  renderResult() {
    const res = this.lastResult;
    if (!res) return;

    const hero = document.getElementById('mock-result-summary');
    if (hero) {
      const m = Math.floor(res.elapsedSec / 60);
      const s = res.elapsedSec % 60;
      const lvBreakdown = [1, 2, 3]
        .filter((lv) => res.byLevel[lv].t > 0)
        .map(
          (lv) =>
            `<span class="lv-stat-chip">${escapeHtml(LEVELS_META[lv].short)}: <strong>${res.byLevel[lv].c}/${res.byLevel[lv].t}</strong></span>`
        )
        .join('');

      hero.innerHTML = `
        <div class="result-score-ring">
          <div class="score-big">${res.score1000}<span>/1000点</span></div>
          <div class="score-cefr">${escapeHtml(res.cefr)}</div>
        </div>
        <div class="result-kpis">
          <div><strong>${res.correct} / ${res.total} 問正解</strong>（正答率 ${res.accuracy}%）</div>
          <div>所要時間: ${m}分${s}秒 ・ コース: ${escapeHtml(res.title)}</div>
          <div class="lv-stat-row">${lvBreakdown}</div>
        </div>
      `;
    }

    const wrongBtn = document.getElementById('btn-mock-review-wrong');
    if (wrongBtn) {
      wrongBtn.disabled = res.wrongIds.length === 0;
      wrongBtn.textContent =
        res.wrongIds.length === 0
          ? '🎉 全問正解！パーフェクト達成'
          : `🎧 間違えた ${res.wrongIds.length} 問を練習スタジオで特訓する`;
    }

    const listEl = document.getElementById('mock-review-list');
    if (!listEl) return;

    listEl.innerHTML = res.questions
      .map((q, idx) => {
        const u = res.answers[idx];
        const ok = u === q.answer;
        const userText = u !== null ? q.choices[u] : '（未回答）';
        const ansText = q.choices[q.answer];
        return `
          <div class="review-item ${ok ? 'is-ok' : 'is-ng'}">
            <div class="review-body-split">
              <div class="review-text-col">
                <div class="review-head">
                  <span class="verdict-badge ${ok ? 'ok' : 'ng'}">${ok ? '⭕ 正解' : '❌ 不正解'}</span>
                  <strong>Q.${idx + 1} — ⭕ ${escapeHtml(q.collocation)}</strong>
                  <span class="ng-pill">❌ × ${escapeHtml(q.ngTrap)}</span>
                  <div class="review-audio-btns">
                    <button type="button" class="mini-btn" data-rev-play="${q.id}" data-acc="us">🔊 US</button>
                    <button type="button" class="mini-btn" data-rev-play="${q.id}" data-acc="uk">🔊 UK</button>
                  </div>
                </div>
                <p class="review-stem">${escapeHtml(q.quizStem)}</p>
                <p class="review-ans-line">
                  あなたの回答: <strong class="${ok ? 'txt-ok' : 'txt-ng'}">${escapeHtml(userText)}</strong>
                  ${ok ? '' : ` ／ 正解: <strong class="txt-ok">${escapeHtml(ansText)}</strong>`}
                </p>
                <p class="review-full-sent">完成文: ${renderSentenceWithUnderline(q)}（${escapeHtml(q.sentenceJa)}）</p>
                <p class="review-tip">💡 ${escapeHtml(q.tip)}</p>
              </div>
              <div class="review-thumb-wrap" hidden>
                <img class="review-scene-thumb" data-rev-photo="${q.id}" alt="" loading="lazy" />
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-rev-photo]').forEach((img) => {
      photoLoader.hydrateImageElement(img, Number(img.dataset.revPhoto), img.parentElement);
    });

    listEl.querySelectorAll('[data-rev-play]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.revPlay);
        const acc = btn.dataset.acc || 'us';
        const item = this.getAllItems().find((x) => Number(x.id) === id);
        if (!item) return;
        const token = audioEngine.newSessionToken();
        await audioEngine.playItemPart({ item, part: 'sent', accent: acc, rate: store.getSettings().rate, token });
        store.recordPlay(item.id, acc);
      });
    });
  }
}
