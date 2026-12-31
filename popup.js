import { isDue } from "./lib/practice.js";
import { getWords } from "./lib/storage.js";

const $ = (id) => document.getElementById(id);
const cardRoot = $("card").attachShadow({ mode: "open" });

async function refreshCounts() {
  const words = Object.values(await getWords());
  const due = words.filter((w) => isDue(w)).length;
  $("list").textContent = words.length
    ? `My words (${words.length})`
    : "My words";
  $("practise").textContent = due ? `Flashcards (${due})` : "Flashcards";
}

function lookUp(word) {
  if (!word.trim()) return;
  $("card").hidden = false;
  $("hint").hidden = true;
  globalThis.VocabCard.show(cardRoot, {
    word: word.trim(),
    onChange: refreshCounts,
  });
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  lookUp($("word").value);
});

// Opened from the right-click menu on pages that can't show a card.
const word = new URLSearchParams(location.search).get("word");
if (word) {
  $("word").value = word;
  lookUp(word);
}
refreshCounts();
