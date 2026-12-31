// The word card. Shown on web pages by content.js and inside popup.html.
// It lives in a shadow root, so the page's styles and the card's never mix.
(() => {
  if (globalThis.VocabCard) return;

  const CSS = `
    :host { all: initial; display: block; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }

    .card, .lookup, .notice {
      --paper: #ffffff; --ink: #18233f; --soft: #56627d; --line: #cbd4e1;
      --wash: #eef2f6; --marker: #ffe45c; --blue: #2447c8; --on-blue: #ffffff; --wrong: #b3261e;
      color: var(--ink);
      font: 14px/1.5 "Avenir Next", "Segoe UI", system-ui, sans-serif;
      text-align: left;
    }
    @media (prefers-color-scheme: dark) {
      .card, .lookup, .notice {
        --paper: #1c2742; --ink: #edf1f9; --soft: #a9b5ce; --line: #3a486a;
        --wash: #141d34; --marker: #75660a; --blue: #9db4ff; --on-blue: #141d34; --wrong: #ff9d94;
      }
    }

    button { font: inherit; color: inherit; cursor: pointer; }
    button:focus-visible, a:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }

    .lookup {
      display: block; padding: 5px 12px; font-weight: 600;
      background: var(--marker); border: 1px solid var(--ink); border-radius: 3px;
      white-space: nowrap;
    }

    .card {
      width: 340px; max-width: calc(100vw - 16px); max-height: min(440px, calc(100vh - 16px));
      display: flex; flex-direction: column;
      background: var(--paper); border: 1px solid var(--ink); border-radius: 4px;
    }
    .notice {
      margin: 0; padding: 9px 14px; width: max-content; max-width: min(100%, 340px); font-weight: 600;
      color: var(--wrong); background: var(--paper); border: 1px solid var(--wrong); border-radius: 3px;
    }

    .card.floating { box-shadow: 0 10px 28px -8px rgb(24 35 63 / .45); }
    .card.embedded { width: 100%; max-width: none; max-height: none; border-color: var(--line); }

    header { display: flex; align-items: flex-start; gap: 6px; padding: 14px 14px 8px 18px; }
    .title { flex: 1; min-width: 0; }
    h2 {
      display: inline; margin: 0; padding: 0 3px; margin-left: -3px;
      font: 600 25px/1.25 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
      overflow-wrap: anywhere;
      background: linear-gradient(var(--marker), var(--marker)) no-repeat 0 70% / 0% 62%;
      transition: background-size .35s ease-out;
    }
    .saved h2 { background-size: 100% 62%; }
    .phonetic { display: block; color: var(--soft); }
    .icon {
      flex: none; width: 32px; height: 32px; display: grid; place-items: center;
      background: none; border: 0; border-radius: 3px; color: var(--soft);
    }
    .icon:hover { background: var(--wash); color: var(--ink); }
    .icon svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

    .body { overflow-y: auto; padding: 0 18px 14px; }
    .part { margin: 10px 0 2px; font-style: italic; color: var(--soft); }
    ol { margin: 0; padding-left: 20px; }
    li { margin-bottom: 6px; overflow-wrap: anywhere; }
    .example { display: block; color: var(--soft); }
    .note { margin: 8px 0; color: var(--soft); }

    footer {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 10px 14px 12px 18px; border-top: 1px solid var(--line);
    }
    footer a { color: var(--soft); font-size: 12.5px; }
    .save {
      padding: 6px 16px; font-weight: 600; border-radius: 3px; white-space: nowrap;
      background: var(--blue); color: var(--on-blue); border: 1px solid var(--blue);
    }
    .saved .save { background: transparent; color: var(--ink); border-color: var(--line); }
    .save:disabled { opacity: .55; cursor: default; }

    @media (prefers-reduced-motion: reduce) { h2 { transition: none; } }
  `;

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);

  /** Build an element. Text is always set as text, never parsed as HTML. */
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter((c) => c != null));
    return node;
  }

  function icon(...paths) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    for (const d of paths) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }

  function speak(text, lang) {
    speechSynthesis.cancel();
    speechSynthesis.speak(
      Object.assign(new SpeechSynthesisUtterance(text), { lang, rate: 0.9 }),
    );
  }

  async function ask(message) {
    const reply = await chrome.runtime.sendMessage(message);
    if (!reply?.ok) throw new Error("Request failed");
    return reply.data;
  }

  // Hyphens and apostrophes are fine: "well-known" and "don't" are one word.
  const countWords = (text) =>
    text.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;

  const DEFINE_NOTES = {
    missing: "No dictionary entry found. Check the spelling.",
    error:
      "Couldn't reach the dictionary. Check your connection and look the word up again.",
  };
  /**
   * Look up a word and draw its card into `root`.
   * @param {ShadowRoot} root
   * @param {{word: string, context?: string, url?: string, title?: string,
   *          floating?: boolean, onClose?: () => void, onChange?: () => void}} options
   */
  async function show(
    root,
    {
      word,
      context = "",
      url = "",
      title = "",
      floating = false,
      onClose,
      onChange,
    },
  ) {
    root.adoptedStyleSheets = [sheet];

    const refuse = (reason) => {
      const notice = el("p", { className: "notice", textContent: reason });
      notice.setAttribute("role", "alert");
      root.replaceChildren(notice);
    };
    const wordCount = countWords(word);
    if (wordCount > 2)
      return refuse(
        "You can only look up one word, or a two-word verb like “give up”.",
      );

    const heading = el("h2", { textContent: word });
    const phonetic = el("span", { className: "phonetic", hidden: true });
    const listen = el(
      "button",
      { type: "button", className: "icon", title: "Listen" },
      icon("M5 9v6h4l5 4V5L9 9z", "M17.5 9a4.5 4.5 0 0 1 0 6"),
    );
    listen.setAttribute("aria-label", "Listen");
    const close =
      onClose &&
      el(
        "button",
        { type: "button", className: "icon", title: "Close", onclick: onClose },
        icon("M6 6l12 12", "M18 6L6 18"),
      );
    close?.setAttribute("aria-label", "Close");

    const definitions = el(
      "div",
      {},
      el("p", { className: "note", textContent: "Looking it up…" }),
    );
    const save = el("button", {
      type: "button",
      className: "save",
      textContent: "Save word",
      disabled: true,
    });
    const credit = el("a", {
      target: "_blank",
      rel: "noopener noreferrer",
      textContent: "See Wiktionary",
      hidden: true,
    });

    const card = el(
      "section",
      { className: `card ${floating ? "floating" : "embedded"}` },
      el(
        "header",
        {},
        el("div", { className: "title" }, heading, phonetic),
        listen,
        close,
      ),
      el("div", { className: "body" }, definitions),
      el("footer", {}, credit, save),
    );
    card.setAttribute("role", floating ? "dialog" : "region");
    card.setAttribute("aria-label", `Meaning of ${word}`);
    root.replaceChildren(card);

    const fail = () => {
      definitions.replaceChildren(
        el("p", {
          className: "note",
          textContent: chrome.runtime?.id
            ? "Something went wrong. Look the word up again."
            : "The extension was updated. Reload this page to keep using it.",
        }),
      );
    };

    let entry;
    try {
      entry = await ask({ type: "define", word });
    } catch {
      return fail();
    }
    if (entry.status === "missing" && wordCount === 2) {
      return refuse(
        `No definition found: “${entry.word}” isn’t a two-word verb. Try one word instead.`,
      );
    }

    heading.textContent = entry.word;
    phonetic.textContent = entry.phonetic;
    phonetic.hidden = !entry.phonetic;
    listen.onclick = () => speak(entry.word, entry.lang);

    if (entry.status === "ok") {
      credit.href = `https://en.wiktionary.org/wiki/${encodeURIComponent(entry.word)}`;
      credit.hidden = false;
      definitions.replaceChildren(
        ...entry.meanings.flatMap((m) => [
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
      );
    } else {
      definitions.replaceChildren(
        el("p", { className: "note", textContent: DEFINE_NOTES[entry.status] }),
      );
    }

    let saved = entry.saved;
    const paint = () => {
      card.classList.toggle("saved", saved);
      save.textContent = saved ? "Remove from list" : "Save word";
    };
    paint();

    save.onclick = async () => {
      save.disabled = true;
      try {
        if (saved) await ask({ type: "remove", id: entry.id });
        else await ask({ type: "save", word, context, url, title });
        saved = !saved;
        paint();
        onChange?.();
      } catch {
        fail();
      }
      save.disabled = false;
    };

    // Nothing to learn from a word without a meaning.
    save.disabled = !saved && entry.status !== "ok";
  }

  globalThis.VocabCard = { show, el, icon, speak, sheet };
})();
