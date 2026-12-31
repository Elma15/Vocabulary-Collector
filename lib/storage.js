// Everything the extension remembers lives in chrome.storage.local.

export const DEFAULT_SETTINGS = {
  sourceLang: "en",
  showButton: true,
};

export const wordId = (word, lang) => `${lang}:${word.toLowerCase()}`;

export async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...settings };
}

export async function saveSettings(changes) {
  const settings = { ...(await getSettings()), ...changes };
  await chrome.storage.local.set({ settings });
  return settings;
}

/** All saved words, keyed by id. */
export async function getWords() {
  const { words } = await chrome.storage.local.get("words");
  return words ?? {};
}

/**
 * Read, change and write the word list as one step. The lock is shared by the
 * background worker and every extension page, so no save overwrites another.
 */
export function updateWords(change) {
  return navigator.locks.request("vocabulary-words", async () => {
    const words = await getWords();
    const result = change(words);
    await chrome.storage.local.set({ words });
    return result;
  });
}
