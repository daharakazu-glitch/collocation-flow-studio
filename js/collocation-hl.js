// Accurate Collocation Span Matcher & Highlighter for All 120+ Example Sentences
// Produces gapless phrase underlines while preserving per-word `.w-tok` karaoke indices!

const IRREGULAR_LEMMAS = {
  makes: 'make', made: 'make', making: 'make',
  does: 'do', did: 'do', done: 'do', doing: 'do',
  takes: 'take', took: 'take', taken: 'take', taking: 'take',
  catches: 'catch', caught: 'catch', catching: 'catch',
  has: 'have', had: 'have', having: 'have',
  gets: 'get', got: 'get', gotten: 'get', getting: 'get',
  keeps: 'keep', kept: 'keep', keeping: 'keep',
  tells: 'tell', told: 'tell', telling: 'tell',
  pays: 'pay', paid: 'pay', paying: 'pay',
  runs: 'run', ran: 'run', running: 'run',
  breaks: 'break', broke: 'break', broken: 'break', breaking: 'break',
  gives: 'give', gave: 'give', given: 'give', giving: 'give',
  meets: 'meet', met: 'meet', meeting: 'meet',
  reaches: 'reach', reached: 'reach', reaching: 'reach',
  strikes: 'strike', struck: 'strike', striking: 'strike',
  bears: 'bear', bore: 'bear', borne: 'bear', bearing: 'bear',
  plays: 'play', played: 'play', playing: 'play',
  loses: 'lose', lost: 'lose', losing: 'lose',
  closes: 'close', closed: 'close', closing: 'close',
  misses: 'miss', missed: 'miss', missing: 'miss',
  jumps: 'jump', jumped: 'jump', jumping: 'jump',
  issues: 'issue', issued: 'issue', issuing: 'issue',
  draws: 'draw', drew: 'draw', drawn: 'draw', drawing: 'draw',
  places: 'place', placed: 'place', placing: 'place',
  gains: 'gain', gained: 'gain', gaining: 'gain',
  changes: 'change', changed: 'change', changing: 'change',
  covers: 'cover', covered: 'cover', covering: 'cover',
  sets: 'set', setting: 'set',
  spares: 'spare', spared: 'spare', sparing: 'spare',
  poses: 'pose', posed: 'pose', posing: 'pose',
  alleviates: 'alleviate', alleviated: 'alleviate', alleviating: 'alleviate',
  sheds: 'shed', shedding: 'shed',
  mitigates: 'mitigate', mitigated: 'mitigate', mitigating: 'mitigate',
  bridges: 'bridge', bridged: 'bridge', bridging: 'bridge',
  curbs: 'curb', curbed: 'curb', curbing: 'curb',
  exerts: 'exert', exerted: 'exert', exerting: 'exert',
  complies: 'comply', complied: 'comply', complying: 'comply',
  sparks: 'spark', sparked: 'spark', sparking: 'spark',
  forges: 'forge', forged: 'forge', forging: 'forge',
  undergoes: 'undergo', underwent: 'undergo', undergone: 'undergo', undergoing: 'undergo',
  harbors: 'harbor', harbored: 'harbor', harboring: 'harbor',
  allocates: 'allocate', allocated: 'allocate', allocating: 'allocate',
  stems: 'stem', stemmed: 'stem', stemming: 'stem',
  terminates: 'terminate', terminated: 'terminate', terminating: 'terminate',
  reaps: 'reap', reaped: 'reap', reaping: 'reap',
  boosts: 'boost', boosted: 'boost', boosting: 'boost',
  warrants: 'warrant', warranted: 'warrant', warranting: 'warrant',
  weathers: 'weather', weathered: 'weather', weathering: 'weather',
  foots: 'foot', footed: 'foot', footing: 'foot',
  casts: 'cast', casting: 'cast',
  streamlines: 'streamline', streamlined: 'streamline', streamlining: 'streamline',
  attends: 'attend', attended: 'attend', attending: 'attend',
  conducts: 'conduct', conducted: 'conduct', conducting: 'conduct',
  launches: 'launch', launched: 'launch', launching: 'launch',
  raises: 'raise', raised: 'raise', raising: 'raise',
  saves: 'save', saved: 'save', saving: 'save',
  monitors: 'monitor', monitored: 'monitor', monitoring: 'monitor',
  recommends: 'recommend', recommended: 'recommend', recommending: 'recommend',
  exceeded: 'exceed', exceeds: 'exceed',
};

const DETERMINER_SET = new Set([
  'a', 'an', 'the', 'my', 'your', 'his', 'her', 'our', 'their', 'its',
  'some', 'any', 'no', 'this', 'that', 'these', 'those', "one's",
]);

const PRONOUN_OBJ_SET = new Set(['me', 'you', 'him', 'her', 'us', 'them', 'someone', 'somebody']);

const EXPLICIT_SPANS_BY_ID = {
  29: ['a', 'hard', 'habit', 'to', 'break'],
  45: ['takes', 'into', 'account'],
  61: ['exceeded', 'customer', 'expectations'],
  76: ['running', 'a', 'small', 'café'],
  78: ['spare', 'ten', 'minutes'],
  115: ['weather', 'the', 'economic', 'downturn'],
};

function tokenizeWords(text) {
  return String(text || '').split(/\s+/).filter(Boolean);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanToken(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9'é]+|[^a-z0-9'é]+$/g, '');
}

export function lemmatizeWord(raw) {
  let w = cleanToken(raw);
  if (!w) return '';
  if (w.endsWith("'s")) w = w.slice(0, -2);
  if (IRREGULAR_LEMMAS[w]) return IRREGULAR_LEMMAS[w];
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith('ing')) {
    const base = w.slice(0, -3);
    if (base.length >= 3 && base.at(-1) === base.at(-2)) return base.slice(0, -1);
    return base;
  }
  if (w.length > 4 && w.endsWith('ed')) {
    const base = w.slice(0, -2);
    if (base.length >= 3 && base.at(-1) === base.at(-2)) return base.slice(0, -1);
    return base;
  }
  if (w.length > 4 && w.endsWith('es') && /(sh|ch|x|z|ss)es$/.test(w)) {
    return w.slice(0, -2);
  }
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
    return w.slice(0, -1);
  }
  return w;
}

function tokensMatch(sentRaw, colRaw) {
  const sClean = cleanToken(sentRaw);
  const cClean = cleanToken(colRaw);
  if (!sClean || !cClean) return false;
  if (sClean === cClean) return true;

  if (DETERMINER_SET.has(cClean) && DETERMINER_SET.has(sClean)) return true;
  if ((cClean === 'someone' || cClean === 'somebody') && PRONOUN_OBJ_SET.has(sClean)) return true;

  const sLemma = lemmatizeWord(sClean);
  const cLemma = lemmatizeWord(cClean);
  if (sLemma && sLemma === cLemma) return true;

  if (cLemma.length >= 4 && cLemma.endsWith('e') && sLemma === cLemma.slice(0, -1)) return true;
  if (sLemma.length >= 4 && sLemma.endsWith('e') && cLemma === sLemma.slice(0, -1)) return true;

  return false;
}

/**
 * Checks if a whitespace token (which might contain an em-dash like "noise—the")
 * matches `colWord`, returning `'full'`, `'left'` (before em-dash), `'right'` (after em-dash), or `null`.
 */
function matchTokenPart(sentWord, colWord) {
  if (String(sentWord).includes('—')) {
    const [left, right] = String(sentWord).split('—', 2);
    if (tokensMatch(left, colWord)) return 'left';
    if (tokensMatch(right, colWord)) return 'right';
    return null;
  }
  return tokensMatch(sentWord, colWord) ? 'full' : null;
}

/**
 * Returns a Map<wordIdx, 'full' | 'left' | 'right'> of matched collocation tokens in `item.sentence`.
 */
export function getCollocationTokenMap(item) {
  const sentWords = tokenizeWords(item.sentence);
  const matched = new Map();
  if (!sentWords.length || !item.collocation) return matched;

  const explicit = item.id ? EXPLICIT_SPANS_BY_ID[Number(item.id)] : null;
  if (explicit) {
    if (Number(item.id) === 45) {
      sentWords.forEach((sw, idx) => {
        const cl = cleanToken(sw);
        if (cl === 'takes' || cl === 'into' || cl === 'account') matched.set(idx, 'full');
      });
      return matched;
    }
    for (let i = 0; i <= sentWords.length - explicit.length; i++) {
      let ok = true;
      for (let k = 0; k < explicit.length; k++) {
        if (cleanToken(sentWords[i + k]) !== explicit[k]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        for (let k = 0; k < explicit.length; k++) matched.set(i + k, 'full');
        return matched;
      }
    }
  }

  const colWords = tokenizeWords(item.collocation);
  const colSpecs = colWords.map((cw) => ({
    raw: cw,
    optional: DETERMINER_SET.has(cleanToken(cw)),
  }));

  let bestSpan = null; // { start, end, partMap, hits, spanLen }

  for (let start = 0; start < sentWords.length; start++) {
    const firstPart = matchTokenPart(sentWords[start], colSpecs[0].raw);
    if (!firstPart) continue;

    let cursor = start + 1;
    const hits = [start];
    const partMap = new Map([[start, firstPart]]);
    let ok = true;

    for (let c = 1; c < colSpecs.length; c++) {
      const spec = colSpecs[c];
      let foundIdx = -1;
      let foundPart = null;
      // Determiners only match immediately adjacent (+0 or +1); content words allow up to 4 modifier words
      const lookAhead = spec.optional ? 2 : 5;
      const maxLook = Math.min(sentWords.length, cursor + lookAhead);
      for (let j = cursor; j < maxLook; j++) {
        const p = matchTokenPart(sentWords[j], spec.raw);
        if (p) {
          foundIdx = j;
          foundPart = p;
          break;
        }
      }
      if (foundIdx !== -1) {
        hits.push(foundIdx);
        partMap.set(foundIdx, foundPart);
        cursor = foundIdx + 1;
      } else if (!spec.optional) {
        ok = false;
        break;
      }
    }

    if (ok && hits.length >= 1) {
      const end = hits[hits.length - 1];
      const spanLen = end - start + 1;
      if (!bestSpan || spanLen < bestSpan.spanLen) {
        bestSpan = { start, end, hits, partMap, spanLen };
      }
    }
  }

  if (bestSpan) {
    const gap = bestSpan.end - bestSpan.start + 1 - bestSpan.hits.length;
    if (gap <= 4) {
      for (let i = bestSpan.start; i <= bestSpan.end; i++) {
        matched.set(i, bestSpan.partMap.get(i) || 'full');
      }
    } else {
      bestSpan.hits.forEach((idx) => matched.set(idx, bestSpan.partMap.get(idx) || 'full'));
    }
    return matched;
  }

  // Fallback for custom user-added items with unusual word order
  const reqLemmas = colWords
    .filter((cw) => !DETERMINER_SET.has(cleanToken(cw)))
    .map(lemmatizeWord)
    .filter(Boolean);
  sentWords.forEach((sw, idx) => {
    const sl = lemmatizeWord(sw);
    if (sl && reqLemmas.includes(sl)) matched.set(idx, 'full');
  });
  return matched;
}

function splitTrailingPunct(word) {
  const m = String(word).match(/^(.+?)([.,!?;:]+)$/);
  if (m) return [m[1], m[2]];
  return [String(word), ''];
}

/**
 * Renders Practice Studio `#prac-sentence-words` HTML:
 * - Preserves exact `<span class="w-tok" data-widx="i">...</span>` count & order for karaoke sync
 * - Wraps contiguous collocation spans in `<span class="col-phrase-ul">...</span>` for a clean, gapless underline!
 */
export function renderKaraokeSentenceHtml(item) {
  const words = tokenizeWords(item.sentence);
  const matchMap = getCollocationTokenMap(item);
  if (!words.length) return '';

  const parts = [];
  let i = 0;
  while (i < words.length) {
    const mode = matchMap.get(i);
    if (!mode) {
      parts.push(`<span class="w-tok" data-widx="${i}">${escapeHtml(words[i])}</span>`);
      i += 1;
      continue;
    }

    // Handle rare em-dash split token (e.g., "noise—the" where only "noise" is part of collocation)
    if (mode === 'right' && words[i].includes('—')) {
      const [left, right] = words[i].split('—', 2);
      const [core, punct] = splitTrailingPunct(right);
      parts.push(
        `<span class="w-tok" data-widx="${i}">${escapeHtml(left)}—<span class="col-phrase-ul">${escapeHtml(core)}</span>${escapeHtml(punct)}</span>`
      );
      i += 1;
      continue;
    }

    // Collect contiguous matched tokens
    const groupTokens = [];
    let trailingOutside = '';
    while (i < words.length && matchMap.has(i)) {
      const m = matchMap.get(i);
      const raw = words[i];
      if (m === 'left' && raw.includes('—')) {
        const [left, right] = raw.split('—', 2);
        groupTokens.push({ idx: i, inside: left, afterUl: `—${right}` });
        i += 1;
        break;
      }
      // If last token in contiguous run has trailing sentence punctuation (.,!?), keep punctuation outside underline
      const isLastInRun = !matchMap.has(i + 1);
      if (isLastInRun) {
        const [core, punct] = splitTrailingPunct(raw);
        groupTokens.push({ idx: i, inside: core, afterUl: punct });
      } else {
        groupTokens.push({ idx: i, inside: raw, afterUl: '' });
      }
      i += 1;
    }

    // Render all inside parts within one continuous `.col-phrase-ul`, keeping `.w-tok[data-widx]` intact!
    const lastTok = groupTokens[groupTokens.length - 1];
    if (lastTok.afterUl) {
      trailingOutside = lastTok.afterUl;
    }
    const innerHtml = groupTokens
      .map((t, k) => {
        if (k === groupTokens.length - 1 && trailingOutside) {
          return `<span class="w-tok key-col" data-widx="${t.idx}">${escapeHtml(t.inside)}</span>`;
        }
        return `<span class="w-tok key-col" data-widx="${t.idx}">${escapeHtml(t.inside)}</span>`;
      })
      .join(' ');

    parts.push(`<span class="col-phrase-ul">${innerHtml}</span>${escapeHtml(trailingOutside)}`);
  }

  return parts.join(' ');
}

/**
 * Renders clean static HTML with `<span class="col-phrase-ul">...</span>` for Library, Mock Review, and PDF Print.
 */
export function renderSentenceWithUnderline(item) {
  const words = tokenizeWords(item.sentence);
  const matchMap = getCollocationTokenMap(item);
  if (!words.length) return '';

  const parts = [];
  let i = 0;
  while (i < words.length) {
    const mode = matchMap.get(i);
    if (!mode) {
      parts.push(escapeHtml(words[i]));
      i += 1;
      continue;
    }
    if (mode === 'right' && words[i].includes('—')) {
      const [left, right] = words[i].split('—', 2);
      const [core, punct] = splitTrailingPunct(right);
      parts.push(`${escapeHtml(left)}—<span class="col-phrase-ul">${escapeHtml(core)}</span>${escapeHtml(punct)}`);
      i += 1;
      continue;
    }

    const insideWords = [];
    let afterUl = '';
    while (i < words.length && matchMap.has(i)) {
      const m = matchMap.get(i);
      const raw = words[i];
      if (m === 'left' && raw.includes('—')) {
        const [left, right] = raw.split('—', 2);
        insideWords.push(escapeHtml(left));
        afterUl = `—${escapeHtml(right)}`;
        i += 1;
        break;
      }
      const isLastInRun = !matchMap.has(i + 1);
      if (isLastInRun) {
        const [core, punct] = splitTrailingPunct(raw);
        insideWords.push(escapeHtml(core));
        afterUl = escapeHtml(punct);
      } else {
        insideWords.push(escapeHtml(raw));
      }
      i += 1;
    }
    parts.push(`<span class="col-phrase-ul">${insideWords.join(' ')}</span>${afterUl}`);
  }
  return parts.join(' ');
}
