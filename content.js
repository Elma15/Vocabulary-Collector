// Watches for a selected word and shows a "Look up" button, then the card.
(() => {
  const { show, el, sheet } = globalThis.VocabCard;
  // Longer selections are for copying, so the button stays out of the way.
  const MAX_BUTTON_LENGTH = 200;
  const GAP = 8;

  let host = null;
  let root = null;
  let anchor = null; // The selection's position in the document.
  let showButton = true;

  chrome.storage.local.get("settings").then(({ settings }) => {
    showButton = settings?.showButton ?? true;
  });
  chrome.storage.onChanged.addListener(({ settings }) => {
    if (settings) showButton = settings.newValue?.showButton ?? true;
  });

  function readSelection() {
    const selection = getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const word = selection.toString().trim();
    if (!word || !/\p{L}/u.test(word)) return null;
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return null;
    return { word, context: sentenceAround(range), rect };
  }

  /** The sentence the word was found in, kept as an example. */
  function sentenceAround(range) {
    const start = range.startContainer;
    const element =
      start.nodeType === Node.TEXT_NODE ? start.parentElement : start;
    const block = element?.closest?.(
      "p, li, td, th, dd, blockquote, figcaption, h1, h2, h3, h4, h5, h6, div, article, section",
    );
    if (!block || block.textContent.length > 20_000) return "";
    const before = document.createRange();
    before.selectNodeContents(block);
    before.setEnd(range.startContainer, range.startOffset);
    const offset = before.toString().length;

    const segments = new Intl.Segmenter(undefined, {
      granularity: "sentence",
    }).segment(block.textContent);
    const found = segments.containing(offset);
    if (!found) return "";
    let text = found.segment;
    const at = offset - found.index;
    if (text.length > 280) {
      const from = Math.max(0, at - 120);
      const to = Math.min(text.length, at + 160);
      text =
        (from ? "…" : "") +
        text
          .slice(from, to)
          .replace(from ? /^\S*\s/ : /^/, "")
          .replace(to < text.length ? /\s\S*$/ : /$/, "") +
        (to < text.length ? "…" : "");
    }
    return text.replace(/\s+/g, " ").trim();
  }

  function open(rect) {
    dismiss();
    host = document.createElement("vocabulary-collector");
    host.style.cssText =
      "all: initial; position: absolute; top: 0; left: 0; z-index: 2147483647;";
    root = host.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [sheet];
    document.documentElement.append(host);
    anchor = {
      top: rect.top + scrollY,
      bottom: rect.bottom + scrollY,
      left: rect.left + scrollX,
      right: rect.right + scrollX,
    };
  }

  /** Below the selection if there is room, otherwise above it. */
  function place() {
    if (!host) return;
    host.style.transform = "none";
    const base = host.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = root.firstElementChild;
    const top = anchor.top - scrollY;
    const bottom = anchor.bottom - scrollY;
    const width = document.documentElement.clientWidth;
    let y = bottom + GAP;
    if (y + h > innerHeight - GAP && top - GAP - h >= GAP) y = top - GAP - h;
    else if (y + h > innerHeight - GAP)
      y = Math.max(GAP, innerHeight - GAP - h);
    const x = Math.max(GAP, Math.min(anchor.left - scrollX, width - w - GAP));
    host.style.transform = `translate(${Math.round(x - base.left)}px, ${Math.round(y - base.top)}px)`;
  }

  function dismiss() {
    host?.remove();
    host = root = null;
  }

  function showLookupButton(selected) {
    open(selected.rect);
    const button = el("button", {
      type: "button",
      className: "lookup",
      textContent: "Look up",
    });
    // Keep the text selected while the button is pressed.
    button.addEventListener("mousedown", (e) => e.preventDefault());
    button.addEventListener("click", () => showCard(selected));
    root.append(button);
    place();
  }

  function showCard({ word, context, rect }) {
    if (!host) open(rect);
    const current = root;
    show(current, {
      word,
      context,
      url: location.href,
      title: document.title,
      floating: true,
      onClose: dismiss,
    });
    place();
    // The card grows as results arrive.
    const resized = new ResizeObserver(() =>
      root === current ? place() : resized.disconnect(),
    );
    resized.observe(current.firstElementChild);
  }

  const inside = (event) => host && event.composedPath().includes(host);

  document.addEventListener(
    "mouseup",
    (event) => {
      if (inside(event) || event.button !== 0) return;
      // Let the browser finish updating the selection first.
      setTimeout(() => {
        if (!showButton || !chrome.runtime?.id) return;
        if (
          event.target.closest?.(
            'input, textarea, [contenteditable=""], [contenteditable="true"]',
          )
        )
          return;
        const selected = readSelection();
        if (selected && selected.word.length <= MAX_BUTTON_LENGTH)
          showLookupButton(selected);
      });
    },
    true,
  );

  document.addEventListener(
    "mousedown",
    (event) => {
      if (!inside(event)) dismiss();
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") dismiss();
    },
    true,
  );

  // The right-click menu item. Answering tells the background a card is open.
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type !== "show-card") return;
    const selected = readSelection();
    if (!selected) return;
    dismiss();
    showCard(selected);
    respond(true);
  });
})();
