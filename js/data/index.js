import { COLLOCATIONS_LV1 } from './collocations-lv1.js';
import { COLLOCATIONS_LV2 } from './collocations-lv2.js';
import { COLLOCATIONS_LV3 } from './collocations-lv3.js';

export const LEVELS_META = {
  1: {
    level: 1,
    label: '🌱 Lv.1 初級・日常基礎',
    short: 'Lv.1 基礎',
    target: 'CEFR A2–B1 / 英検準2〜2級・TOEIC 500–600',
    cls: 'lvl-1',
  },
  2: {
    level: 2,
    label: '🚀 Lv.2 中級・ビジネス実戦',
    short: 'Lv.2 実戦',
    target: 'CEFR B2 / 英検準1級・TOEIC 700–800',
    cls: 'lvl-2',
  },
  3: {
    level: 3,
    label: '👑 Lv.3 上級・洗練表現',
    short: 'Lv.3 上級',
    target: 'CEFR C1 / 英検1級・TOEIC 860–990',
    cls: 'lvl-3',
  },
};

export const CATEGORIES_META = [
  { id: 'verb-noun', label: '動詞 ＋ 名詞', icon: '⚡', color: '#2563eb' },
  { id: 'adj-noun', label: '形容詞 ＋ 名詞', icon: '🎨', color: '#7c3aed' },
  { id: 'adv-adj', label: '副詞 ＋ 形容詞/動詞', icon: '✨', color: '#db2777' },
  { id: 'business', label: 'ビジネス実戦', icon: '💼', color: '#059669' },
  { id: 'daily-life', label: '日常・人間関係', icon: '☕', color: '#d97706' },
  { id: 'academic', label: 'ニュース・議論・論文', icon: '🌐', color: '#0891b2' },
];

export const BUILTIN_COLLOCATIONS = [
  ...COLLOCATIONS_LV1,
  ...COLLOCATIONS_LV2,
  ...COLLOCATIONS_LV3,
];

export function getCategoryMeta(catId) {
  return (
    CATEGORIES_META.find((c) => c.id === catId) || {
      id: 'custom',
      label: 'マイコロケーション',
      icon: '⭐',
      color: '#4f46e5',
    }
  );
}

export const MOCK_COURSES = [
  {
    id: 'all-30',
    title: '🎯 総合コロケーション実力診断（30問）',
    desc: 'Lv.1〜Lv.3 からバランスよく30問をランダム出題し、総合習熟度スコア（1000点満点）を判定します。',
    minutes: 15,
    count: 30,
    levelFilter: null,
  },
  {
    id: 'lv1-20',
    title: '🌱 Lv.1 初級・日常基礎テスト（20問）',
    desc: 'make / do / take / heavy / strong など、会話の土台になる必須コロケーション20問。',
    minutes: 10,
    count: 20,
    levelFilter: 1,
  },
  {
    id: 'lv2-20',
    title: '🚀 Lv.2 中級・ビジネス実戦テスト（20問）',
    desc: 'meet a deadline / reach an agreement / strike a balance など仕事で差がつく20問。',
    minutes: 12,
    count: 20,
    levelFilter: 2,
  },
  {
    id: 'lv3-20',
    title: '👑 Lv.3 上級・ハイレベルテスト（20問）',
    desc: 'pose a threat / mitigate risks / stark contrast など英検1級・TOEIC 900点帯の20問。',
    minutes: 12,
    count: 20,
    levelFilter: 3,
  },
];
