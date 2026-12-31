import { baseForms } from "./verbs.js";

// Definitions come from dictionaryapi.dev and Wiktionary. Both are free and
// need no key.

const TIMEOUT_MS = 10_000;
// dictionaryapi.dev has outages. Don't let a slow answer hold up Wiktionary's.
const DICTIONARY_TIMEOUT_MS = 4_000;
const MAX_MEANINGS = 4;
const MAX_DEFINITIONS = 3;

class NotFound extends Error {}

async function getJson(url, timeout = TIMEOUT_MS) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeout),
    credentials: "omit",
  });
  if (res.status === 404) throw new NotFound(url);
  if (!res.ok)
    throw Object.assign(new Error(`HTTP ${res.status}`), {
      status: res.status,
    });
  return res.json();
}

export const trimPunctuation = (text) =>
  text.replace(/\s+/g, " ").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** Tidy a text selection into something a dictionary can look up. */
export const cleanWord = (text) =>
  trimPunctuation(text.replace(/[\u2018\u2019]/g, "'").replace(/\u00ad/g, ""));

// "Resilient" at the start of a sentence should find "resilient", while "NASA"
// and German nouns keep their capitals. The second spelling is a fallback.
export function spellings(word, lang) {
  const lower = word.toLowerCase();
  const keepCase =
    lang === "de" || (word.length > 1 && word === word.toUpperCase());
  return [...new Set(keepCase ? [word, lower] : [lower, word])];
}

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

// Wiktionary returns HTML. A service worker has no DOM, and the result is only
// ever shown as plain text, so removing the tags is enough.
export function stripHtml(html = "") {
  return html
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16)),
    )
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all)
    .replace(/\s+/g, " ")
    .trim();
}

export function parseDictionaryApi(entries) {
  const byPart = new Map();
  for (const entry of entries) {
    for (const m of entry.meanings ?? []) {
      const list = byPart.get(m.partOfSpeech) ?? [];
      list.push(
        ...(m.definitions ?? []).map((d) => ({
          text: d.definition,
          example: d.example ?? "",
        })),
      );
      byPart.set(m.partOfSpeech, list);
    }
  }
  const phonetic = entries
    .flatMap((e) => [e.phonetic, ...(e.phonetics ?? []).map((p) => p.text)])
    .find(Boolean);
  return { phonetic: phonetic ?? "", meanings: trim(byPart) };
}

export function parseWiktionary(data, lang) {
  const byPart = new Map();
  for (const section of data[lang] ?? []) {
    const part = (section.partOfSpeech ?? "").toLowerCase();
    const list = byPart.get(part) ?? [];
    for (const d of section.definitions ?? []) {
      const text = stripHtml(d.definition);
      if (!text) continue;
      list.push({
        text,
        example: stripHtml(d.parsedExamples?.[0]?.example ?? d.examples?.[0]),
      });
    }
    byPart.set(part, list);
  }
  return { phonetic: "", meanings: trim(byPart) };
}

// Keep the card short, but show definitions that have an example first.
function trim(byPart) {
  return [...byPart]
    .filter(([, defs]) => defs.length)
    .slice(0, MAX_MEANINGS)
    .map(([partOfSpeech, defs]) => {
      const [first, ...rest] = defs;
      rest.sort((a, b) => Boolean(b.example) - Boolean(a.example));
      return {
        partOfSpeech,
        definitions: [first, ...rest].slice(0, MAX_DEFINITIONS),
      };
    });
}

const hasExample = (r) =>
  r.meanings.some((m) => m.definitions.some((d) => d.example));

// "simple past of give up" says which form it is, not what it means.
const INFLECTION = /\b(past|participle|gerund|singular)\b.*\bof\b/i;
const onlyInflections = (r) =>
  r.meanings.every((m) => m.definitions.every((d) => INFLECTION.test(d.text)));

/** Look up one exact spelling. Returns {result, failed}. */
async function find(word, lang) {
  let failed = false;
  const attempt = async (load) => {
    try {
      const result = await load();
      return result.meanings.length ? result : null;
    } catch (err) {
      if (!(err instanceof NotFound)) failed = true;
      return null;
    }
  };
  const q = encodeURIComponent(word);
  const page = encodeURIComponent(word.replace(/ /g, "_"));
  // Ask both at once: either can be down, and only one may have examples.
  const [dictionary, wiktionary] = await Promise.all([
    lang === "en"
      ? attempt(async () =>
          parseDictionaryApi(
            await getJson(
              `https://api.dictionaryapi.dev/api/v2/entries/en/${q}`,
              DICTIONARY_TIMEOUT_MS,
            ),
          ),
        )
      : null,
    attempt(async () =>
      parseWiktionary(
        await getJson(
          `https://en.wiktionary.org/api/rest_v1/page/definition/${page}`,
        ),
        lang,
      ),
    ),
  ]);
  const found = [dictionary, wiktionary].filter(Boolean);
  const best = found.find(hasExample) ?? found[0];
  const result = best && {
    status: "ok",
    word,
    meanings: best.meanings,
    phonetic: dictionary?.phonetic ?? "",
  };
  return { result, failed };
}

/**
 * Look up a word or a two-word verb such as "give up".
 * @returns {{status: 'ok'|'missing'|'error', word, phonetic, meanings}}
 */
export async function define(rawWord, lang) {
  let failed = false;
  let exact = null;
  for (const word of spellings(rawWord, lang)) {
    const attempt = await find(word, lang);
    failed ||= attempt.failed;
    exact = attempt.result;
    if (exact) break;
  }

  const [verb, particle, ...more] = rawWord.toLowerCase().split(" ");
  if (
    lang === "en" &&
    particle &&
    !more.length &&
    (!exact || onlyInflections(exact))
  ) {
    const attempts = await Promise.all(
      baseForms(verb).map((base) => find(`${base} ${particle}`, lang)),
    );
    const base = attempts.find((a) => a.result);
    if (base) return base.result;
    failed ||= attempts.some((a) => a.failed);
  }
  return (
    exact ?? {
      status: failed ? "error" : "missing",
      word: spellings(rawWord, lang)[0],
      phonetic: "",
      meanings: [],
    }
  );
}
