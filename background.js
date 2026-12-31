import { cleanWord, define, trimPunctuation } from "./lib/lookup.js";
import { getSettings, getWords, updateWords, wordId } from "./lib/storage.js";

const MENU_ID = "look-up";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Look up "%s"',
    contexts: ["selection"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  try {
    await chrome.tabs.sendMessage(
      tab.id,
      { type: "show-card" },
      { frameId: 0 },
    );
  } catch {
    // PDFs, the Web Store and tabs opened before installing have no card.
    const url = `popup.html?word=${encodeURIComponent(info.selectionText.slice(0, 80))}`;
    chrome.windows.create({ url, type: "popup", width: 420, height: 620 });
  }
});

// Remember successful lookups until the browser closes.
async function cached(key, load) {
  const hit = (await chrome.storage.session.get(key))[key];
  if (hit) return hit;
  const result = await load();
  if (result.status === "ok")
    await chrome.storage.session.set({ [key]: result }).catch(() => {});
  return result;
}

const defineCached = (word, lang) =>
  cached(`define:${lang}:${word}`, () => define(word, lang));

const handlers = {
  async define({ word }) {
    const { sourceLang } = await getSettings();
    const result = await defineCached(cleanWord(word), sourceLang);
    const id = wordId(result.word, sourceLang);
    return { ...result, lang: sourceLang, id, saved: id in (await getWords()) };
  },

  async save({ word, context, url, title }) {
    const { sourceLang } = await getSettings();
    const entry = await defineCached(cleanWord(word), sourceLang);
    if (entry.status !== "ok") throw new Error("No definition to save");
    const id = wordId(entry.word, sourceLang);
    await updateWords((words) => {
      words[id] ??= {
        id,
        word: entry.word,
        // How the page spelled it, such as "gave up" for "give up".
        seenAs: trimPunctuation(word),
        lang: sourceLang,
        phonetic: entry.phonetic,
        meanings: entry.meanings,
        context: context ?? "",
        url: /^https?:/.test(url ?? "") ? url : "",
        title: title ?? "",
        addedAt: Date.now(),
        level: 0,
        dueAt: Date.now(),
      };
    });
    return { id };
  },

  async remove({ id }) {
    await updateWords((words) => {
      delete words[id];
    });
    return {};
  },
};

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  const handler =
    Object.hasOwn(handlers, message?.type) && handlers[message.type];
  if (!handler) return false;
  handler(message).then(
    (data) => respond({ ok: true, data }),
    (err) => {
      console.error(message.type, err);
      respond({ ok: false });
    },
  );
  return true; // The response comes later.
});
