import { LANGUAGES } from "./lib/languages.js";
import {
  MIN_QUIZ_WORDS,
  TOP_LEVEL,
  blankOut,
  buildQuiz,
  isDue,
  mainDefinition,
  quizMiss,
  review,
  shuffle,
} from "./lib/practice.js";
import { linkToWord, siteName } from "./lib/source.js";
import {
  getSettings,
  getWords,
  saveSettings,
  updateWords,
} from "./lib/storage.js";

const { el, icon, speak } = globalThis.VocabCard;
const $ = (id) => document.getElementById(id);
const plural = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;

let words = [];
const loadWords = async () => {
  words = Object.values(await getWords());
};

const button = (text, onclick, primary = false) =>
  el("button", {
    type: "button",
    className: primary ? "button primary" : "button",
    textContent: text,
    onclick,
  });

function iconButton(label, paths, onclick) {
  const node = el(
    "button",
    { type: "button", className: "icon", title: label, onclick },
    icon(...paths),
  );
  node.setAttribute("aria-label", label);
  return node;
}

/** A word with the highlighter drawn as far as it has been learned. */
function marked(word) {
  const node = el("span", {
    className: "marked",
    textContent: word.word,
    lang: word.lang,
  });
  node.style.setProperty("--learned", word.level / TOP_LEVEL);
  return node;
}

/** "Found on example.com", opening the page at the word itself. */
function sourceLink(word) {
  return word.url
    ? el(
        "span",
        { className: "source" },
        "Found on ",
        el("a", {
          href: linkToWord(word),
          target: "_blank",
          rel: "noopener noreferrer",
          textContent: siteName(word.url),
          title: word.title,
        }),
      )
    : null;
}

/* ---------- Words ---------- */

let letter = "";
const firstLetter = (w) => w.word[0].normalize("NFD")[0].toUpperCase();

const SORTS = {
  new: (a, b) => b.addedAt - a.addedAt,
  az: (a, b) => a.word.localeCompare(b.word),
  weak: (a, b) => a.level - b.level || a.dueAt - b.dueAt,
};

function renderWords() {
  const has = words.length > 0;
  $("words-title").textContent = has
    ? plural(words.length, "saved word")
    : "My words";
  $("export").hidden = $("words-tools").hidden = !has;
  document.querySelector(".dictionary").hidden = !has;
  $("words-empty").hidden = has;
  if (!has) {
    $("words-empty").replaceChildren(
      el("p", { textContent: "Your list is empty." }),
      el("p", {
        textContent:
          "Open any web page, double-click a word, press “Look up”, then “Save word”. If a page was already open when you installed the extension, reload it first.",
      }),
    );
    return;
  }

  const letters = new Set(words.map(firstLetter));
  if (!letters.has(letter)) letter = "";
  const alphabet = [
    ...new Set([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", ...[...letters].sort()]),
  ];
  $("thumb-index").replaceChildren(
    ...alphabet.map((l) => {
      const node = el("button", {
        type: "button",
        textContent: l,
        disabled: !letters.has(l),
        onclick: () => {
          letter = letter === l ? "" : l;
          renderWords();
          [...$("thumb-index").children]
            .find((b) => b.textContent === l)
            ?.focus();
        },
      });
      node.setAttribute("aria-pressed", String(letter === l));
      return node;
    }),
  );

  const query = $("filter").value.trim().toLowerCase();
  const shown = words
    .filter((w) => !letter || firstLetter(w) === letter)
    .filter(
      (w) =>
        !query ||
        [w.word, mainDefinition(w)].some((t) =>
          t.toLowerCase().includes(query),
        ),
    )
    .sort(SORTS[$("sort").value]);
  $("word-list").replaceChildren(
    ...(shown.length
      ? shown.map(wordEntry)
      : [
          el("li", {
            className: "none",
            textContent:
              "No saved words match. Clear the search or pick another letter.",
          }),
        ]),
  );
}

function wordEntry(w) {
  const extra = w.meanings.length || w.context;
  return el(
    "li",
    {},
    el(
      "div",
      { className: "entry-head" },
      el(
        "div",
        { className: "entry-title" },
        marked(w),
        w.phonetic
          ? el("span", { className: "phonetic", textContent: w.phonetic })
          : null,
        sourceLink(w),
      ),
      el("span", {
        className: "level",
        textContent:
          w.level === TOP_LEVEL
            ? "Learned"
            : `Level ${w.level} of ${TOP_LEVEL}`,
      }),
      iconButton(
        `Listen to ${w.word}`,
        ["M5 9v6h4l5 4V5L9 9z", "M17.5 9a4.5 4.5 0 0 1 0 6"],
        () => speak(w.word, w.lang),
      ),
      iconButton(
        `Remove ${w.word}`,
        ["M5 7h14", "M10 7V4h4v3", "M7 7l1 13h8l1-13"],
        () => removeWord(w),
      ),
    ),
    el(
      "p",
      { className: "meanings" },
      w.meanings[0]
        ? el("span", {
            className: "part",
            textContent: `${w.meanings[0].partOfSpeech} `,
          })
        : null,
      mainDefinition(w),
    ),
    extra
      ? el(
          "details",
          {},
          el("summary", { textContent: "All meanings and examples" }),
          ...w.meanings.flatMap((m) => [
            el("p", { className: "part", textContent: m.partOfSpeech }),
            el(
              "ol",
              {},
              ...m.definitions.map((d) =>
                el(
                  "li",
                  { textContent: d.text },
                  d.example
                    ? el("span", {
                        className: "example",
                        textContent: `“${d.example}”`,
                      })
                    : null,
                ),
              ),
            ),
          ]),
          w.context
            ? el("p", {
                className: "found",
                textContent: `From the page: “${w.context}”`,
              })
            : null,
        )
      : null,
  );
}

let toastTimer;
async function removeWord(word) {
  await updateWords((all) => {
    delete all[word.id];
  });
  const toast = $("toast");
  toast.querySelector("span").textContent = `Removed “${word.word}”`;
  toast.querySelector("button").onclick = async () => {
    toast.hidden = true;
    await updateWords((all) => {
      all[word.id] ??= word;
    });
  };
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 8000);
}

function exportCsv() {
  const cell = (value) => {
    let text = String(value ?? "");
    // Page text could start with "=": stop spreadsheets reading it as a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = [
    [
      "Word",
      "Pronunciation",
      "Part of speech",
      "Definition",
      "Example",
      "Found in",
      "Page",
      "Saved on",
      "Level",
    ],
    ...[...words]
      .sort(SORTS.az)
      .map((w) => [
        w.word,
        w.phonetic,
        w.meanings[0]?.partOfSpeech,
        mainDefinition(w),
        w.meanings.flatMap((m) => m.definitions).find((d) => d.example)
          ?.example,
        w.context,
        w.url,
        new Date(w.addedAt).toISOString().slice(0, 10),
        w.level,
      ]),
  ];
  // The first character marks the file as UTF-8, which Excel needs for accents.
  const blob = new Blob(
    ["\ufeff", rows.map((r) => r.map(cell).join(",")).join("\r\n")],
    { type: "text/csv" },
  );
  const url = URL.createObjectURL(blob);
  el("a", { href: url, download: "my-vocabulary.csv" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("filter").addEventListener("input", renderWords);
$("sort").addEventListener("change", renderWords);
$("export").addEventListener("click", exportCsv);

/* ---------- Flashcards ---------- */

let session = null;

function startFlashcards(everything = false) {
  const chosen = words.filter((w) => everything || isDue(w));
  session = {
    queue: shuffle(chosen).map((w) => w.id),
    total: chosen.length,
    done: 0,
    flipped: false,
  };
  renderFlashcard();
}

function renderFlashcard() {
  const box = $("flashcards");
  const word = words.find((w) => w.id === session.queue[0]);

  if (!words.length)
    return box.replaceChildren(
      emptyNote("Save some words first, then come back to practise them."),
    );
  if (!word) {
    const next = Math.min(...words.map((w) => w.dueAt));
    const when = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(next);
    const note = emptyNote(
      session.done
        ? `Done: ${plural(session.done, "word")} reviewed.`
        : "Nothing to review right now.",
      next > Date.now() ? `Your next review is on ${when}.` : "",
    );
    note.append(
      button("Practise all words anyway", () => startFlashcards(true)),
    );
    return box.replaceChildren(note);
  }

  const meaningFirst = $("front").value === "meaning";
  const wordSide = el(
    "p",
    { className: "big" },
    marked(word),
    word.phonetic && (!meaningFirst || session.flipped)
      ? el("span", {
          className: "phonetic",
          textContent: word.phonetic,
          style: "font: 17px var(--sans)",
        })
      : null,
  );
  const source = sourceLink(word);
  const wordPart = source ? [wordSide, el("p", {}, source)] : [wordSide];
  const example = word.meanings
    .flatMap((m) => m.definitions)
    .find((d) => d.example)?.example;
  const hide = (text) =>
    meaningFirst && !session.flipped ? blankOut(text, word) : text;
  const meaningSide = [
    mainDefinition(word)
      ? el(
          "p",
          { className: "prompt" },
          el("span", {
            className: "part",
            textContent: `${word.meanings[0].partOfSpeech} `,
          }),
          hide(mainDefinition(word)),
        )
      : null,
    example
      ? el("p", { className: "quiet", textContent: `“${hide(example)}”` })
      : null,
    word.context
      ? el("p", {
          className: "quiet",
          textContent: `From the page: “${hide(word.context)}”`,
        })
      : null,
  ].filter(Boolean);

  const card = el("div", { className: "flashcard" });
  const back = (...nodes) => el("div", { className: "answer" }, ...nodes);
  if (meaningFirst)
    card.append(
      ...meaningSide,
      ...(session.flipped ? [back(...wordPart)] : []),
    );
  else
    card.append(
      ...wordPart,
      ...(session.flipped ? [back(...meaningSide)] : []),
    );

  const actions = el("div", { className: "actions" });
  if (session.flipped) {
    actions.append(
      button("Forgot it", () => answerFlashcard(false)),
      button("Knew it", () => answerFlashcard(true), true),
      el("span", { className: "keys", textContent: "Press 1 or 2" }),
    );
  } else {
    actions.append(
      button("Show answer", flip, true),
      el("span", { className: "keys", textContent: "Press Space" }),
    );
  }
  box.replaceChildren(
    el("p", {
      className: "progress",
      textContent: `${plural(session.queue.length, "card")} left`,
    }),
    card,
    actions,
  );
}

function flip() {
  session.flipped = true;
  renderFlashcard();
}

async function answerFlashcard(remembered) {
  if (!session?.flipped) return;
  const [id, ...rest] = session.queue;
  // A forgotten card comes round again before the session ends.
  session.queue = remembered ? rest : [...rest, id];
  if (remembered) session.done++;
  session.flipped = false;
  await updateWords((all) => {
    if (all[id]) all[id] = review(all[id], remembered);
  });
  await loadWords();
  renderFlashcard();
}

$("front").addEventListener("change", () => {
  session.flipped = false;
  renderFlashcard();
});

/* ---------- Quiz ---------- */

let quiz = null;

function startQuiz() {
  quiz = { questions: buildQuiz(words), at: 0, chosen: null, missed: [] };
  renderQuiz();
}

function renderQuiz() {
  const box = $("quiz");
  if (!quiz.questions.length) {
    const need = MIN_QUIZ_WORDS - words.length;
    return box.replaceChildren(
      emptyNote(
        need > 0
          ? `Save ${plural(need, "more word")} to unlock the quiz. The wrong answers come from your own list, so it needs at least ${MIN_QUIZ_WORDS}.`
          : "Your saved words are not enough for a quiz yet. Save a few more.",
      ),
    );
  }

  const q = quiz.questions[quiz.at];
  if (!q) {
    const total = quiz.questions.length;
    const missed = quiz.missed
      .map((id) => words.find((w) => w.id === id))
      .filter(Boolean);
    return box.replaceChildren(
      ...[
        el("p", {
          className: "score",
          textContent: `You got ${total - quiz.missed.length} of ${total} right.`,
        }),
        missed.length
          ? el("p", {
              textContent: "These words are back in your flashcards for today:",
            })
          : null,
        missed.length
          ? el(
              "ul",
              { className: "missed" },
              ...missed.map((w) =>
                el(
                  "li",
                  {},
                  el("b", { textContent: w.word }),
                  `: ${mainDefinition(w)}`,
                ),
              ),
            )
          : null,
        el(
          "div",
          { className: "actions" },
          button("Take another quiz", startQuiz, true),
          missed.length
            ? button("Go to flashcards", () => {
                location.hash = "flashcards";
              })
            : null,
        ),
      ].filter(Boolean),
    );
  }

  const answered = quiz.chosen !== null;
  box.replaceChildren(
    ...[
      el("p", {
        className: "progress",
        textContent: `Question ${quiz.at + 1} of ${quiz.questions.length}`,
      }),
      el("p", { className: "ask", textContent: q.ask }),
      el("p", {
        className: q.prompt.length > 60 ? "question long" : "question",
        textContent: q.prompt,
      }),
      el(
        "div",
        { className: "choices" },
        ...q.choices.map((choice) => {
          const verdict =
            answered &&
            (choice === q.answer
              ? "right"
              : choice === quiz.chosen
                ? "wrong"
                : "");
          return el(
            "button",
            {
              type: "button",
              className: `choice ${verdict || ""}`,
              disabled: answered,
              onclick: () => answerQuiz(choice),
            },
            el("span", { textContent: choice, dir: "auto" }),
            verdict
              ? el("b", {
                  textContent:
                    verdict === "right" ? "Correct answer" : "Your answer",
                })
              : null,
          );
        }),
      ),
      answered
        ? el(
            "div",
            { className: "actions" },
            button(
              quiz.at + 1 < quiz.questions.length
                ? "Next question"
                : "See your score",
              nextQuestion,
              true,
            ),
          )
        : null,
    ].filter(Boolean),
  );
  if (answered) box.querySelector(".actions .button").focus();
}

async function answerQuiz(choice) {
  const q = quiz.questions[quiz.at];
  if (quiz.chosen !== null) return;
  quiz.chosen = choice;
  if (choice !== q.answer) {
    quiz.missed.push(q.wordId);
    await updateWords((all) => {
      if (all[q.wordId]) all[q.wordId] = quizMiss(all[q.wordId]);
    });
  }
  renderQuiz();
}

function nextQuestion() {
  quiz.at++;
  quiz.chosen = null;
  renderQuiz();
}

/* ---------- Settings ---------- */

async function renderSettings() {
  const settings = await getSettings();
  $("source").replaceChildren(
    ...LANGUAGES.map(([code, name]) =>
      el("option", {
        value: code,
        textContent: name,
        selected: code === settings.sourceLang,
      }),
    ),
  );
  $("show-button").checked = settings.showButton;
}

$("settings").addEventListener("change", () =>
  saveSettings({
    sourceLang: $("source").value,
    showButton: $("show-button").checked,
  }),
);
$("settings").addEventListener("submit", (event) => event.preventDefault());

/* ---------- Shared ---------- */

function emptyNote(...lines) {
  return el(
    "div",
    { className: "empty" },
    ...lines.filter(Boolean).map((textContent) => el("p", { textContent })),
  );
}

const VIEWS = {
  words: renderWords,
  flashcards: () => startFlashcards(),
  quiz: startQuiz,
  settings: renderSettings,
};
const currentView = () =>
  Object.hasOwn(VIEWS, location.hash.slice(1))
    ? location.hash.slice(1)
    : "words";

async function showView() {
  await loadWords();
  const view = currentView();
  for (const name of Object.keys(VIEWS))
    $(`view-${name}`).hidden = name !== view;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${view}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  VIEWS[view]();
}

document.addEventListener("keydown", (event) => {
  if (currentView() !== "flashcards" || !session?.queue.length) return;
  if (event.target.closest("select, a, button") && event.key === " ") return;
  if (event.key === " " && !session.flipped) {
    event.preventDefault();
    flip();
  } else if (event.key === "1") answerFlashcard(false);
  else if (event.key === "2") answerFlashcard(true);
});

// Words saved from another tab appear without a reload.
chrome.storage.onChanged.addListener(async ({ words: changed }) => {
  if (!changed) return;
  await loadWords();
  if (currentView() === "words") renderWords();
});

addEventListener("hashchange", showView);
showView();
