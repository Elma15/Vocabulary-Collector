// Turns "gave up" or "looking after" into the form a dictionary lists.

const IRREGULAR = {
  be: "am are is was were been being",
  bear: "bore borne",
  beat: "beaten",
  bend: "bent",
  blow: "blew blown",
  break: "broke broken",
  bring: "brought",
  build: "built",
  burn: "burnt",
  buy: "bought",
  catch: "caught",
  cling: "clung",
  come: "came",
  creep: "crept",
  deal: "dealt",
  dig: "dug",
  do: "did done does",
  draw: "drew drawn",
  dream: "dreamt",
  drink: "drank drunk",
  drive: "drove driven",
  eat: "ate eaten",
  fall: "fell fallen",
  feed: "fed",
  feel: "felt",
  fight: "fought",
  find: "found",
  fly: "flew flown",
  freeze: "froze frozen",
  get: "got gotten",
  give: "gave given",
  go: "went gone goes",
  grind: "ground",
  grow: "grew grown",
  hang: "hung",
  have: "had has",
  hear: "heard",
  hide: "hid hidden",
  hold: "held",
  keep: "kept",
  know: "knew known",
  lay: "laid",
  lead: "led",
  lean: "leant",
  leave: "left",
  lend: "lent",
  lie: "lay lain lying",
  light: "lit",
  lose: "lost",
  make: "made",
  mean: "meant",
  meet: "met",
  pay: "paid",
  ride: "rode ridden",
  ring: "rang rung",
  rise: "rose risen",
  run: "ran",
  say: "said",
  see: "saw seen",
  seek: "sought",
  sell: "sold",
  send: "sent",
  shake: "shook shaken",
  shine: "shone",
  shoot: "shot",
  shrink: "shrank shrunk",
  sing: "sang sung",
  sink: "sank sunk",
  sit: "sat",
  sleep: "slept",
  slide: "slid",
  speak: "spoke spoken",
  speed: "sped",
  spell: "spelt",
  spend: "spent",
  spin: "spun",
  spring: "sprang sprung",
  stand: "stood",
  steal: "stole stolen",
  stick: "stuck",
  strike: "struck stricken",
  string: "strung",
  swear: "swore sworn",
  sweep: "swept",
  swim: "swam swum",
  swing: "swung",
  take: "took taken",
  teach: "taught",
  tear: "tore torn",
  tell: "told",
  think: "thought",
  throw: "threw thrown",
  tie: "tying",
  die: "dying",
  wake: "woke woken",
  wear: "wore worn",
  win: "won",
  wind: "wound",
  write: "wrote written",
};

const BASES = new Map();
for (const [base, forms] of Object.entries(IRREGULAR)) {
  for (const form of forms.split(" "))
    BASES.set(form, [...(BASES.get(form) ?? []), base]);
}

/** Possible base forms of an English verb, most likely first. */
export function baseForms(verb) {
  const v = verb.toLowerCase();
  const found = [...(BASES.get(v) ?? [])];
  const ending = /^(.{2,})(ing|ed)$/.exec(v);
  if (/ie[sd]$/.test(v)) found.push(`${v.slice(0, -3)}y`, v.slice(0, -1));
  else if (ending) {
    const stem = ending[1];
    // "setting" is from "set", but "calling" is from "call".
    if (/([^aeioulsfz])\1$/.test(stem)) found.push(stem.slice(0, -1), stem);
    else if (/([lsfz])\1$/.test(stem)) found.push(stem, stem.slice(0, -1));
    else found.push(stem, `${stem}e`);
  } else if (/[^s]s$/.test(v)) {
    found.push(v.slice(0, -1));
    if (v.endsWith("es")) found.push(v.slice(0, -2));
  }
  return [...new Set(found)].filter((b) => b !== v);
}
