// Light Q&A search: normalization, stemming, domain synonyms, prefix and typo matching.
// No dependencies. The optional embedding tier (see qaSemantic.ts) blends on top of this score.

export interface SearchableQa {
  id: string;
  question: string;
  answer_summary: string;
  lecture_title: string;
}

const SYNONYM_GROUPS: string[][] = [
  ['moksha', 'liberation', 'mukti', 'salvation', 'freedom'],
  ['bhakti', 'devotion', 'devotional'],
  ['guru', 'teacher', 'master', 'acharya'],
  ['krishna', 'bhagavan', 'bhagawan', 'god', 'lord', 'ishwar', 'ishvara'],
  ['japa', 'chanting', 'chant', 'harinama', 'name'],
  ['kirtan', 'kirtana', 'singing', 'sankirtana'],
  ['grihastha', 'householder', 'married', 'marriage', 'spouse', 'wife', 'husband'],
  ['brahmachari', 'brahmacharya', 'celibate', 'celibacy', 'student'],
  ['sannyasa', 'sannyasi', 'sanyas', 'renunciation', 'renounce', 'vairagya', 'tyaga'],
  ['desire', 'kama', 'lust', 'craving', 'want'],
  ['sadhana', 'practice', 'discipline', 'regulation'],
  ['rasa', 'mellow', 'relationship', 'taste'],
  ['prema', 'love', 'affection'],
  ['soul', 'atma', 'atman', 'jiva', 'self'],
  ['suffering', 'dukha', 'misery', 'pain', 'distress'],
  ['humility', 'humble', 'meek'],
  ['mercy', 'kripa', 'grace', 'compassion'],
  ['debt', 'rina', 'obligation', 'duty'],
  ['hear', 'shravana', 'listen', 'hearing'],
  ['sin', 'offense', 'aparadha', 'fault', 'mistake'],
  ['ego', 'pride', 'ahankara', 'arrogance'],
  ['mind', 'chitta', 'manas', 'consciousness'],
  ['karma', 'action', 'reaction', 'fruit'],
  ['maya', 'illusion', 'delusion', 'material'],
  ['death', 'die', 'dying', 'rebirth', 'birth', 'reincarnation'],
  ['heaven', 'swarga', 'svarga', 'demigod', 'deva'],
  ['jnana', 'knowledge', 'wisdom', 'impersonal', 'brahman'],
  ['varnashram', 'varna', 'ashram', 'ashrama', 'dharma'],
  ['samadhi', 'trance', 'meditation', 'yoga'],
];

const SYNONYM_INDEX = new Map<string, number>();

export function stem(word: string): string {
  let w = word;
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith('ly')) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith('es')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
}

export function tokenize(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1)
    .map(stem);
}

SYNONYM_GROUPS.forEach((group, i) => group.forEach((w) => SYNONYM_INDEX.set(stem(w), i)));

const STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'what', 'why', 'how', 'who', 'does', 'do', 'did', 'can', 'could',
  'should', 'would', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'it', 'this', 'that', 'be', 'a', 'an',
  'about', 'from', 'at', 'as', 'by', 'me', 'my', 'we', 'our', 'i', 'you', 'your',
  'people', 'person', 'one', 'someone', 'anyone', 'there', 'they', 'have', 'has', 'get', 'happen', 'mean', 'means',
].map(stem));

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    // One adjacent swap (e.g. 'devotoin' vs 'devotion') counts as one typo.
    let first = -1;
    let diffs = 0;
    for (let k = 0; k < a.length; k++) {
      if (a[k] !== b[k]) {
        if (first < 0) first = k;
        diffs++;
      }
    }
    if (diffs === 2 && a[first] === b[first + 1] && a[first + 1] === b[first]) return true;
  }
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

// Best match strength of one query token against a document's token list (0 when nothing matches).
function tokenScore(q: string, docTokens: string[], docGroups: Set<number>): number {
  const group = SYNONYM_INDEX.get(q);
  if (docTokens.includes(q)) return 1;
  if (group !== undefined && docGroups.has(group)) return 0.7;
  if (q.length >= 3 && docTokens.some((d) => d.startsWith(q))) return 0.55;
  if (q.length >= 5 && docTokens.some((d) => d.length >= 5 && withinOneEdit(q, d))) return 0.4;
  return 0;
}

interface Indexed {
  q: { tokens: string[]; groups: Set<number> };
  a: { tokens: string[]; groups: Set<number> };
  t: { tokens: string[]; groups: Set<number> };
}

function indexField(text: string) {
  const tokens = tokenize(text);
  const groups = new Set<number>();
  tokens.forEach((tok) => {
    const g = SYNONYM_INDEX.get(tok);
    if (g !== undefined) groups.add(g);
  });
  return { tokens, groups };
}

export interface QaIndex {
  docs: Map<string, Indexed>;
  idf: Map<string, number>;
}

export function buildIndex(items: SearchableQa[]): QaIndex {
  const docs = new Map<string, Indexed>();
  const df = new Map<string, number>();
  items.forEach((it) => {
    const doc = {
      q: indexField(it.question),
      a: indexField(it.answer_summary),
      t: indexField(it.lecture_title),
    };
    docs.set(it.id, doc);
    new Set([...doc.q.tokens, ...doc.a.tokens]).forEach((tok) => df.set(tok, (df.get(tok) ?? 0) + 1));
  });
  const idf = new Map<string, number>();
  df.forEach((n, tok) => idf.set(tok, Math.log(1 + items.length / n)));
  return { docs, idf };
}

// Returns a lexical score per item id (0..1). Items with no relevant tokens are omitted.
export function lexicalScores(query: string, index: QaIndex): Map<string, number> {
  const qTokens = tokenize(query).filter((t) => !STOPWORDS.has(t));
  const scores = new Map<string, number>();
  if (qTokens.length === 0) return scores;
  const weight = (t: string) => index.idf.get(t) ?? Math.log(1 + index.docs.size);
  const maxTotal = qTokens.reduce((n, t) => n + weight(t), 0);
  index.docs.forEach((doc, id) => {
    let total = 0;
    let matched = 0;
    for (const q of qTokens) {
      const s = Math.max(
        tokenScore(q, doc.q.tokens, doc.q.groups) * 1,
        tokenScore(q, doc.a.tokens, doc.a.groups) * 0.7,
        tokenScore(q, doc.t.tokens, doc.t.groups) * 0.3
      );
      if (s > 0) matched++;
      total += s * weight(q);
    }
    if (matched * 2 >= qTokens.length && total > 0) scores.set(id, total / maxTotal);
  });
  return scores;
}
