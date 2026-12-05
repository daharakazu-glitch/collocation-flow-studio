// Progress & Analytics Dashboard View

import { LEVELS_META, CATEGORIES_META } from './data/index.js';
import { store } from './storage.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ProgressDashboardView {
  constructor({ getAllItems }) {
    this.getAllItems = getAllItems;
  }

  render() {
    const all = this.getAllItems();
    const prof = store.computeProficiency(all);
    const settings = store.getSettings();
    const streak = store.getStreak();
    const todayCount = store.getTodayCount();
    const goalPct = Math.min(100, Math.round((todayCount / (settings.dailyGoal || 15)) * 100));

    // Top 4 KPIs
    const kpiEl = document.getElementById('prog-kpi-grid');
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="kpi-card highlight">
          <span class="kpi-label">総合コロケーション習熟度</span>
          <div class="kpi-val">${prof.score1000} <small>/ 1000 pt</small></div>
          <span class="kpi-sub">${escapeHtml(prof.cefr)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">習得済みコロケーション</span>
          <div class="kpi-val">${prof.mastered} <small>/ ${prof.total} 語</small></div>
          <span class="kpi-sub">練習中: ${prof.learning}語 ／ 未学習: ${prof.untouched}語</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">連続学習ストリーク</span>
          <div class="kpi-val">🔥 ${streak} <small>日連続</small></div>
          <span class="kpi-sub">今日の達成: ${todayCount} / 目標 ${settings.dailyGoal} アクション (${goalPct}%)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">4択正答率 ＆ 発声トレーニング</span>
          <div class="kpi-val">${prof.quizAccuracy}<small>%</small></div>
          <span class="kpi-sub">音声再生 ${prof.totalPlays}回 ・ シャドウ録音 ${prof.totalShadows}回</span>
        </div>
      `;
    }

    // Level-by-level stacked bars
    const lvEl = document.getElementById('prog-level-bars');
    if (lvEl) {
      lvEl.innerHTML = [1, 2, 3]
        .map((lv) => {
          const items = all.filter((it) => Number(it.level) === lv);
          const tot = items.length || 1;
          let m = 0;
          let l = 0;
          items.forEach((it) => {
            const st = store.getItemProgress(it.id).status;
            if (st === 'mastered') m += 1;
            else if (st === 'learning') l += 1;
          });
          const mPct = Math.round((m / tot) * 100);
          const lPct = Math.round((l / tot) * 100);
          const meta = LEVELS_META[lv];
          return `
            <div class="prog-bar-row">
              <div class="prog-bar-head">
                <strong>${escapeHtml(meta.label)}</strong>
                <span>習得 ${m} / 練習中 ${l} / 全 ${items.length}語 (${mPct}%)</span>
              </div>
              <div class="stacked-track">
                <div class="seg-mastered" style="width:${mPct}%"></div>
                <div class="seg-learning" style="width:${lPct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Category bars
    const catEl = document.getElementById('prog-category-bars');
    if (catEl) {
      catEl.innerHTML = CATEGORIES_META.map((cat) => {
        const items = all.filter((it) => it.category === cat.id);
        const tot = items.length || 1;
        let m = 0;
        let l = 0;
        items.forEach((it) => {
          const st = store.getItemProgress(it.id).status;
          if (st === 'mastered') m += 1;
          else if (st === 'learning') l += 1;
        });
        const mPct = Math.round((m / tot) * 100);
        const lPct = Math.round((l / tot) * 100);
        return `
          <div class="prog-bar-row compact">
            <div class="prog-bar-head">
              <span>${cat.icon} ${escapeHtml(cat.label)}</span>
              <span>${m}/${items.length} 習得 (${mPct}%)</span>
            </div>
            <div class="stacked-track">
              <div class="seg-mastered" style="width:${mPct}%"></div>
              <div class="seg-learning" style="width:${lPct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    // 14-Day Activity Chart
    const chartEl = document.getElementById('prog-14d-chart');
    if (chartEl) {
      const days = store.getLast14Days();
      const maxAct = Math.max(10, ...days.map((d) => d.actions));
      chartEl.innerHTML = days
        .map((d) => {
          const h = Math.max(4, Math.round((d.actions / maxAct) * 100));
          return `
            <div class="day-bar-col" title="${d.key}: ${d.actions}アクション（再生${d.plays} / シャドウ${d.shadows}）">
              <span class="day-val">${d.actions || ''}</span>
              <div class="day-track">
                <div class="day-fill ${d.actions > 0 ? 'has-val' : ''}" style="height:${h}%"></div>
              </div>
              <span class="day-lbl">${escapeHtml(d.label)}</span>
            </div>
          `;
        })
        .join('');
    }

    // Accent Balance
    const accEl = document.getElementById('prog-accent-balance');
    if (accEl) {
      const totAcc = prof.usPlays + prof.ukPlays;
      const usPct = totAcc > 0 ? Math.round((prof.usPlays / totAcc) * 100) : 50;
      const ukPct = 100 - usPct;
      accEl.innerHTML = `
        <div class="prog-bar-head">
          <span>🇺🇸 US Neural: <strong>${prof.usPlays}回 (${usPct}%)</strong></span>
          <span>🇬🇧 UK Neural: <strong>${prof.ukPlays}回 (${ukPct}%)</strong></span>
        </div>
        <div class="stacked-track accent-track">
          <div class="seg-us" style="width:${usPct}%"></div>
          <div class="seg-uk" style="width:${ukPct}%"></div>
        </div>
      `;
    }

    // Mock Exam History Table
    const histEl = document.getElementById('prog-mock-history');
    if (histEl) {
      const hist = store.getMockHistory();
      if (!hist.length) {
        histEl.innerHTML = '<p class="muted-note">模試を受験すると、ここにスコア推移とCEFR判定履歴が記録されます。</p>';
      } else {
        histEl.innerHTML = `
          <table class="hist-table">
            <thead>
              <tr>
                <th>受験日時</th>
                <th>コース</th>
                <th>正解数</th>
                <th>スコア</th>
                <th>判定ランク</th>
              </tr>
            </thead>
            <tbody>
              ${hist
                .slice(0, 10)
                .map((h) => {
                  const dt = new Date(h.date).toLocaleString('ja-JP', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return `
                    <tr>
                      <td>${escapeHtml(dt)}</td>
                      <td>${escapeHtml(h.title)}</td>
                      <td>${h.correct} / ${h.total} (${h.accuracy}%)</td>
                      <td><strong>${h.score1000} pt</strong></td>
                      <td><span class="cefr-chip">${escapeHtml(h.cefr)}</span></td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        `;
      }
    }
  }
}
