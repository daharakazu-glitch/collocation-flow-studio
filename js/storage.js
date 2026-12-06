// LocalStorage Persistence, Typography Presets, Custom Collocations & Analytics

const STORAGE_KEY = 'collocationFlowStudio_v1';

export const FONT_PRESETS = [
  {
    id: 'system',
    label: '標準システム（Inter / ヒラギノ角ゴ）',
    short: '標準ゴシック',
    stack: "'Inter', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', system-ui, sans-serif",
  },
  {
    id: 'times',
    label: 'Times New Roman（定番セリフ・論文調）',
    short: 'Times New Roman',
    stack: "'Times New Roman', Times, 'Hiragino Mincho ProN', 'Yu Mincho', serif",
  },
  {
    id: 'arial',
    label: 'Arial（明快サンセリフ・試験標準）',
    short: 'Arial',
    stack: "Arial, 'Helvetica Neue', Helvetica, 'Hiragino Sans', sans-serif",
  },
  {
    id: 'georgia',
    label: 'Georgia（洋書リーディング調）',
    short: 'Georgia',
    stack: "Georgia, 'Times New Roman', 'Hiragino Mincho ProN', serif",
  },
  {
    id: 'verdana',
    label: 'Verdana（広めで見やすい欧文）',
    short: 'Verdana',
    stack: "Verdana, Geneva, 'Hiragino Sans', sans-serif",
  },
  {
    id: 'trebuchet',
    label: 'Trebuchet MS（モダンカジュアル）',
    short: 'Trebuchet MS',
    stack: "'Trebuchet MS', 'Lucida Sans Unicode', 'Hiragino Sans', sans-serif",
  },
  {
    id: 'mincho',
    label: '明朝体（ヒラギノ明朝 / 游明朝）',
    short: '明朝体',
    stack: "'Hiragino Mincho ProN', 'Yu Mincho', 'Times New Roman', serif",
  },
  {
    id: 'mono',
    label: '等幅フォント（Menlo / Courier）',
    short: 'Monospace',
    stack: "Menlo, Monaco, Consolas, 'Courier New', 'Hiragino Sans', monospace",
  },
];

const DEFAULT_SETTINGS = {
  accent: 'us', // 'us' | 'uk' | 'mix'
  rate: 1.0, // 0.65 .. 1.35
  slowRate: 0.78, // 0.60 .. 0.95
  practiceMode: 'flow', // 'flow' | 'shadow' | 'output' | 'autoplay'
  speakTarget: 'both', // 'both' | 'sentence' | 'collocation' (for flow/autoplay)
  shadowSpeakTarget: 'sentence', // 'sentence' | 'collocation' (default sentence-only so phrase isn't repeated twice)
  pauseSec: 2.0,
  hideEnglish: false,
  showNgTrap: true,
  showScenePhoto: true,
  dailyGoal: 15,
  theme: 'light', // 'light' | 'dark'
  fontFamily: 'system',
  fontSize: 100, // 80 .. 150 (%)
};

function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createDefaultState() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    progress: {},
    dailyStats: {},
    mockHistory: [],
    customItems: [],
  };
}

class StudioStore {
  constructor() {
    this.state = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
        dailyStats: parsed.dailyStats && typeof parsed.dailyStats === 'object' ? parsed.dailyStats : {},
        mockHistory: Array.isArray(parsed.mockHistory) ? parsed.mockHistory : [],
        customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
      };
    } catch {
      return createDefaultState();
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors
    }
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch {}
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getSettings() {
    return this.state.settings;
  }

  updateSettings(patch) {
    this.state.settings = { ...this.state.settings, ...patch };
    this._save();
    return this.state.settings;
  }

  getFontPreset(fontId = this.state.settings.fontFamily) {
    return FONT_PRESETS.find((f) => f.id === fontId) || FONT_PRESETS[0];
  }

  getAllItems(builtinItems) {
    return [...builtinItems, ...this.state.customItems];
  }

  getCustomItems() {
    return this.state.customItems;
  }

  addCustomItem(input) {
    const maxCustomId = this.state.customItems.reduce((m, it) => Math.max(m, Number(it.id) || 1000), 1000);
    const id = maxCustomId + 1;
    const collocation = String(input.collocation || '').trim();
    const sentence = String(input.sentence || '').trim() || `Let's practice using "${collocation}" naturally in a sentence.`;
    const firstWord = collocation.split(/\s+/)[0] || collocation;
    const escaped = firstWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const autoStem = new RegExp(`\\b${escaped}\\b`, 'i').test(sentence)
      ? sentence.replace(new RegExp(`\\b${escaped}\\b`, 'i'), '-------')
      : `${sentence} (-------: ${collocation})`;

    const distractors = Array.isArray(input.distractors) && input.distractors.length === 3
      ? input.distractors
      : ['do', 'make', 'take'].filter((w) => w.toLowerCase() !== firstWord.toLowerCase()).slice(0, 3);
    while (distractors.length < 3) distractors.push(`option ${distractors.length + 1}`);

    const rawChoices = [firstWord, ...distractors.slice(0, 3)];
    const prefixes = ['(A)', '(B)', '(C)', '(D)'];
    const choices = rawChoices.map((c, idx) => `${prefixes[idx]} ${c}`);

    const newItem = {
      id,
      isCustom: true,
      level: Number(input.level) || 2,
      category: input.category || 'daily-life',
      collocation,
      ngTrap: String(input.ngTrap || '').trim() || '直訳表現に注意',
      ja: String(input.ja || '').trim(),
      sentence,
      sentenceJa: String(input.sentenceJa || '').trim() || String(input.ja || '').trim(),
      quizStem: String(input.quizStem || '').trim() || autoStem,
      choices,
      answer: 0,
      tip: String(input.tip || '').trim() || 'マイコロケーション登録アイテム（ブラウザ音声フォールバック対応）',
    };
    this.state.customItems.push(newItem);
    this._save();
    return newItem;
  }

  deleteCustomItem(id) {
    const numId = Number(id);
    this.state.customItems = this.state.customItems.filter((it) => Number(it.id) !== numId);
    delete this.state.progress[numId];
    this._save();
  }

  _ensureItem(id) {
    const key = String(id);
    if (!this.state.progress[key]) {
      this.state.progress[key] = {
        status: 'new', // 'new' | 'learning' | 'mastered'
        favorite: false,
        plays: 0,
        usPlays: 0,
        ukPlays: 0,
        shadows: 0,
        quizAttempts: 0,
        quizCorrect: 0,
        bestPronScore: 0,
        lastPracticedAt: null,
      };
    }
    return this.state.progress[key];
  }

  getItemProgress(id) {
    return (
      this.state.progress[String(id)] || {
        status: 'new',
        favorite: false,
        plays: 0,
        usPlays: 0,
        ukPlays: 0,
        shadows: 0,
        quizAttempts: 0,
        quizCorrect: 0,
        bestPronScore: 0,
        lastPracticedAt: null,
      }
    );
  }

  _bumpDaily(field = 'actions', amount = 1) {
    const tk = todayKey();
    if (!this.state.dailyStats[tk]) {
      this.state.dailyStats[tk] = {
        actions: 0,
        plays: 0,
        shadows: 0,
        quizCorrect: 0,
      };
    }
    this.state.dailyStats[tk].actions += 1;
    if (field !== 'actions' && typeof this.state.dailyStats[tk][field] === 'number') {
      this.state.dailyStats[tk][field] += amount;
    }
  }

  setItemStatus(id, status) {
    const p = this._ensureItem(id);
    p.status = status;
    p.lastPracticedAt = new Date().toISOString();
    this._bumpDaily('actions', 1);
    this._save();
    return p;
  }

  toggleFavorite(id) {
    const p = this._ensureItem(id);
    p.favorite = !p.favorite;
    this._save();
    return p.favorite;
  }

  recordPlay(id, accent = 'us') {
    const p = this._ensureItem(id);
    p.plays += 1;
    if (accent === 'uk') p.ukPlays += 1;
    else p.usPlays += 1;
    if (p.status === 'new') p.status = 'learning';
    p.lastPracticedAt = new Date().toISOString();
    this._bumpDaily('plays', 1);
    this._save();
    return p;
  }

  recordShadow(id, pronScore = null) {
    const p = this._ensureItem(id);
    p.shadows += 1;
    if (typeof pronScore === 'number' && pronScore > p.bestPronScore) {
      p.bestPronScore = pronScore;
    }
    if (p.status === 'new') p.status = 'learning';
    if (pronScore !== null && pronScore >= 88 && p.plays >= 2) {
      p.status = 'mastered';
    }
    p.lastPracticedAt = new Date().toISOString();
    this._bumpDaily('shadows', 1);
    this._save();
    return p;
  }

  recordQuizResult(id, isCorrect) {
    const p = this._ensureItem(id);
    p.quizAttempts += 1;
    if (isCorrect) {
      p.quizCorrect += 1;
      if (p.status === 'new') p.status = 'learning';
      if (p.quizCorrect >= 2 && p.plays >= 1) p.status = 'mastered';
      this._bumpDaily('quizCorrect', 1);
    } else {
      if (p.status === 'mastered') p.status = 'learning';
      this._bumpDaily('actions', 1);
    }
    p.lastPracticedAt = new Date().toISOString();
    this._save();
    return p;
  }

  recordMockExam(summary) {
    const entry = {
      id: `mock_${Date.now()}`,
      date: new Date().toISOString(),
      ...summary,
    };
    this.state.mockHistory.unshift(entry);
    if (this.state.mockHistory.length > 30) {
      this.state.mockHistory = this.state.mockHistory.slice(0, 30);
    }
    this._save();
    return entry;
  }

  getMockHistory() {
    return this.state.mockHistory;
  }

  getTodayCount() {
    const tk = todayKey();
    return this.state.dailyStats[tk]?.actions || 0;
  }

  getStreak() {
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 365; i++) {
      const k = todayKey(d);
      const count = this.state.dailyStats[k]?.actions || 0;
      if (count > 0) {
        streak += 1;
      } else if (i > 0) {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }

  getLast14Days() {
    const days = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const k = todayKey(d);
      const st = this.state.dailyStats[k] || { actions: 0, plays: 0, shadows: 0, quizCorrect: 0 };
      days.push({
        key: k,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        ...st,
      });
    }
    return days;
  }

  computeProficiency(allItems) {
    const total = allItems.length || 1;
    let mastered = 0;
    let learning = 0;
    let untouched = 0;
    let quizAttempts = 0;
    let quizCorrect = 0;
    let usPlays = 0;
    let ukPlays = 0;
    let totalPlays = 0;
    let totalShadows = 0;

    for (const item of allItems) {
      const p = this.getItemProgress(item.id);
      if (p.status === 'mastered') mastered += 1;
      else if (p.status === 'learning') learning += 1;
      else untouched += 1;

      quizAttempts += p.quizAttempts || 0;
      quizCorrect += p.quizCorrect || 0;
      usPlays += p.usPlays || 0;
      ukPlays += p.ukPlays || 0;
      totalPlays += p.plays || 0;
      totalShadows += p.shadows || 0;
    }

    const coveragePts = ((mastered * 1.0 + learning * 0.45) / total) * 650;
    const quizAcc = quizAttempts > 0 ? quizCorrect / quizAttempts : 0;
    const quizPts = quizAttempts > 0 ? quizAcc * 250 : 0;
    const latestMock = this.state.mockHistory[0];
    const mockPts = latestMock ? (latestMock.accuracy / 100) * 100 : Math.min(100, totalShadows * 4);
    const score1000 = Math.min(1000, Math.round(coveragePts + quizPts + mockPts));

    let cefr = 'A2 初級スタート';
    if (score1000 >= 860) cefr = 'C1 ネイティブ級の自然な語感';
    else if (score1000 >= 680) cefr = 'B2+ ビジネス・上級実戦圏';
    else if (score1000 >= 480) cefr = 'B2 中級コロケーション定着圏';
    else if (score1000 >= 250) cefr = 'B1 基礎コロケーション習得中';

    return {
      score1000,
      cefr,
      mastered,
      learning,
      untouched,
      total: allItems.length,
      quizAttempts,
      quizCorrect,
      quizAccuracy: quizAttempts > 0 ? Math.round(quizAcc * 100) : 0,
      usPlays,
      ukPlays,
      totalPlays,
      totalShadows,
    };
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importJSON(rawText) {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('無効なバックアップJSONファイルです。');
    }
    this.state = {
      version: 1,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
      dailyStats: parsed.dailyStats && typeof parsed.dailyStats === 'object' ? parsed.dailyStats : {},
      mockHistory: Array.isArray(parsed.mockHistory) ? parsed.mockHistory : [],
      customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
    };
    this._save();
  }

  resetAll() {
    const keepFont = this.state.settings.fontFamily;
    const keepSize = this.state.settings.fontSize;
    const keepTheme = this.state.settings.theme;
    this.state = createDefaultState();
    this.state.settings.fontFamily = keepFont;
    this.state.settings.fontSize = keepSize;
    this.state.settings.theme = keepTheme;
    this._save();
  }
}

export const store = new StudioStore();
