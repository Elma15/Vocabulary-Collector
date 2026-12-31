// Review schedule and quiz questions. Pure functions: no storage, no DOM.

const DAY = 24 * 60 * 60 * 1000;
export const TOP_LEVEL = 5;
// Days until the next review once a word reaches each level.
const INTERVALS = [0, 1, 3, 7, 16, 35];

export const isDue = (word, now = Date.now()) => word.dueAt <= now;

/**
 * Remembering a due word moves it up a level. Forgetting it starts it over.
 * Extra practice before the due date never pushes the next review further away.
 */
export function review(word, remembered, now = Date.now()) {
  if (!remembered) return { ...word, level: 0, dueAt: now };
  if (!isDue(word, now)) return word;
  const level = Math.min(word.level + 1, TOP_LEVEL);
  return { ...word, level, dueAt: now + INTERVALS[level] * DAY };
}

/** A quiz miss brings the word back to flashcards today, one level down. */
export const quizMiss = (word, now = Date.now()) => ({
  ...word,
  level: Math.max(word.level - 1, 0),
  dueAt: now,
});

export function shuffle(items, random = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const wordPattern = (word) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`,
    "giu",
  );

export const BLANK = "_____";
/** Hide a saved word in some text, in the page's spelling as well as the dictionary's. */
export const blankOut = (text, { word, seenAs }) =>
  [word, seenAs]
    .filter(Boolean)
    .reduce((t, form) => t.replace(wordPattern(form), BLANK), text);

export const mainDefinition = (w) => w.meanings[0]?.definitions[0]?.text ?? "";

const KINDS = {
  meaning: {
    ask: "Which word has this meaning?",
    prompt: (w) => blankOut(mainDefinition(w), w),
    answer: (w) => w.word,
  },
  definition: {
    ask: "What does this word mean?",
    prompt: (w) => w.word,
    answer: (w) => mainDefinition(w) && blankOut(mainDefinition(w), w),
  },
  sentence: {
    ask: "Which word completes the sentence?",
    prompt: (w) => {
      const blanked = blankOut(w.context ?? "", w);
      return blanked.includes(BLANK) && blanked.length > BLANK.length + 12
        ? blanked
        : "";
    },
    answer: (w) => w.word,
  },
};

export const MIN_QUIZ_WORDS = 4;

/** Multiple-choice questions whose wrong answers come from the user's own list. */
export function buildQuiz(words, { length = 10, random = Math.random } = {}) {
  const questions = [];
  for (const word of shuffle(words, random)) {
    if (questions.length === length) break;
    for (const kind of shuffle(Object.keys(KINDS), random)) {
      const q = makeQuestion(word, words, kind, random);
      if (q) {
        questions.push(q);
        break;
      }
    }
  }
  return questions;
}

function makeQuestion(word, words, kind, random) {
  const k = KINDS[kind];
  const prompt = k.prompt(word);
  const answer = k.answer(word);
  if (!prompt || !answer) return null;

  const part = (w) => w.meanings[0]?.partOfSpeech;
  const others = shuffle(
    words.filter((w) => w.id !== word.id && w.lang === word.lang),
    random,
  )
    // Same part of speech first, so grammar alone doesn't give the answer away.
    .sort((a, b) => (part(b) === part(word)) - (part(a) === part(word)));
  const seen = new Set([answer.toLowerCase()]);
  const wrong = [];
  for (const other of others) {
    const text = k.answer(other);
    // Two words can share a meaning. Never offer both.
    if (!text || seen.has(text.toLowerCase()) || k.prompt(other) === prompt)
      continue;
    seen.add(text.toLowerCase());
    wrong.push(text);
    if (wrong.length === 3) break;
  }
  if (wrong.length < 3) return null;
  return {
    wordId: word.id,
    kind,
    prompt,
    answer,
    ask: k.ask,
    choices: shuffle([answer, ...wrong], random),
  };
}
