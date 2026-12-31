# Vocabulary Collector

A Chrome extension: select a word on any page, see its meaning, save it, and practise it later. Plain HTML, CSS and JavaScript with no build step.

## Install

1. Unzip the folder somewhere it can stay.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Press **Load unpacked** and choose the `vocabulary-collector` folder.
4. Reload any tabs that were already open.

It also loads in other Chromium browsers, such as Edge and Brave.

## Use

- Double-click a word, then press **Look up**. Or select it, right-click and choose **Look up**.
- Look up one word, or a two-word verb such as "give up". Forms like "gave up" find "give up". Hyphenated words count as one.
- Press **Save word** to add it to your list, along with the sentence you found it in.
- Click the toolbar icon to look up a typed word or open your words, flashcards and quiz.
- Press the website name beside a saved word to open that page at the word.
- Under **Settings**, choose the language of the words you look up. Definitions are always in English.

## Files

| File | What it does |
| --- | --- |
| `manifest.json` | Permissions and entry points |
| `background.js` | Lookups, saving, right-click menu |
| `content.js` | Notices a selected word and positions the card |
| `card.js` | The word card and its styles, shared by pages and the popup |
| `popup.html`, `.css`, `.js` | Toolbar popup |
| `app.html`, `.css`, `.js` | Words, flashcards, quiz and settings |
| `theme.css` | Colours and controls shared by the popup and the app |
| `lib/lookup.js` | Dictionary requests |
| `lib/practice.js` | Review schedule and quiz questions |
| `lib/verbs.js` | Base forms of verbs, so "gave up" finds "give up" |
| `lib/source.js` | Links back to the word on its page |
| `lib/storage.js` | Saved words and settings |
| `lib/languages.js` | Language list |

## Good to know

- **Services:** definitions come from [dictionaryapi.dev](https://dictionaryapi.dev) and [Wiktionary](https://en.wiktionary.org) (text under CC BY-SA). Neither needs a key.
- **Privacy:** only the word you look up is sent to those services. Your list, the sentences and the page addresses stay in your browser.
- **Backup:** removing the extension deletes your list. Export it as CSV first.
- **Schedule:** a word you know comes back after 1, 3, 7, 16, then 35 days. Forgetting it starts it over.
- **PDFs:** the card can't appear inside Chrome's PDF viewer. Use the right-click menu, which opens a small window instead.
