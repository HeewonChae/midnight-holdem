const $ = (id) => document.getElementById(id);
const format = new Intl.NumberFormat("en-US");
const number = (value) => format.format(value);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

const NAMES = ["You", "Luna"];
const SEATS = ["player", "opponent"];
// U+FE0E keeps phones from drawing the suits as emoji.
const SUITS = ["♠", "♥", "♣", "♦"].map((suit) => `${suit}︎`);
const SUIT_NAMES = ["spades", "hearts", "clubs", "diamonds"];
const FACES = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const FACE_NAMES = { 11: "Jack", 12: "Queen", 13: "King", 14: "Ace" };
const LABELS = { small: "Small blind", big: "Big blind", bet: "Bet", raise: "Raise to", call: "Call", check: "Check", fold: "Fold", refund: "Returned" };
const PRESETS = ["min", "half", "pot", "max"];
const LAST_LEVEL = Poker.BLINDS.length - 1;

const LUNA_THINK_MS = 560;
const LUNA_THINK_JITTER_MS = 420;
const RUNOUT_MS = 950;
const BEAT_SHOWDOWN_MS = 4600;
const BEAT_FOLD_MS = 1900;
const TALK_MS = 2800;
const TALK_CHANCE = 0.45;
const SHOW_BLUFF_CHANCE = 0.4;
const DEAL_STAGGER_MS = 70;
const POT_TWEEN_MS = 320;
const SHAKE_MS = 420;
const SPARKS = 26;
// Keys are ignored for a moment after the title or end screen appears, so tapping Space through hands does not skip it.
const CURTAIN_GUARD_MS = 700;
const SAVE_KEY = "midnight-holdem:v1";

const LINES = {
  bet: ["A little pressure.", "Let’s make it interesting.", "The night is young."],
  raise: ["Not so fast.", "I’ll see that, and more.", "It costs more than that."],
  call: ["I’ll look.", "Show me.", "I’m not going anywhere."],
  fold: ["Take it.", "Yours. This time.", "Not worth the moonlight."],
  allin: ["All of it. Your move.", "Everything I have."],
  win: ["The moon favors me.", "Good night to that pot.", "Thank you kindly."],
  lose: ["Well played.", "Hm. Lucky stars.", "Enjoy it while it lasts."],
  split: ["We share the dark."],
  steal: ["Quietly, then.", "Wise."],
  showBluff: ["Nothing but moonlight.", "You should have looked."],
  levelUp: ["The moon is rising. So are the blinds."],
  fullMoon: ["Full moon. No more hiding."],
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const slider = $("raise-size");

let match = null;
// intro: title screen. play: a hand is running. beat: the pause that shows how a hand ended. over: end screen.
let phase = "intro";
let timer;
let talkTimer;
let lunaBluffed = false;
let lunaShows = false;
let lastHand = null;
let night = null;
let curtainShownAt = 0;
let save = { muted: false, played: 0, won: 0, fastest: null, biggestPot: 0, bestHand: null };

try {
  Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY)));
} catch {
  // Storage can be blocked or hold something unreadable. The game plays without it.
}

function store() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Same as above.
  }
}

function span(text, className) {
  const element = document.createElement("span");
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function drawCards(id, cards, count, hidden = false) {
  const group = $(id);
  let fresh = 0;
  for (let i = 0; i < count; i++) {
    const card = cards[i];
    const key = hidden ? "back" : String(card?.id ?? "empty");
    const old = group.children[i];
    if (old?.dataset.card === key) continue;
    const tile = document.createElement("div");
    tile.dataset.card = key;
    tile.className = "card";
    if (hidden) {
      tile.classList.add("back", "dealt");
      tile.append(span("☾"));
      tile.setAttribute("role", "img");
      tile.setAttribute("aria-label", "Face-down card");
      tile.firstChild.setAttribute("aria-hidden", "true");
    } else if (card) {
      tile.classList.add(old?.dataset.card === "back" ? "flip" : "dealt");
      if (card.suit % 2) tile.classList.add("red");
      const rank = FACES[card.rank] ?? card.rank;
      tile.setAttribute("role", "img");
      tile.setAttribute("aria-label", `${FACE_NAMES[card.rank] ?? card.rank} of ${SUIT_NAMES[card.suit]}`);
      tile.append(span(rank, "corner"), span(SUITS[card.suit], "pip"));
      for (const child of tile.children) child.setAttribute("aria-hidden", "true");
    } else {
      tile.classList.add("empty");
      tile.setAttribute("aria-hidden", "true");
      tile.append(span("✧"));
    }
    if (hidden || card) tile.style.animationDelay = `${fresh++ * DEAL_STAGGER_MS}ms`;
    if (old) old.replaceWith(tile);
    else group.append(tile);
  }
}

// Lights up the five cards that won a showdown and dims the rest.
function markBest() {
  const result = match.result;
  const winning = new Set();
  if (phase === "beat" && result?.showdown) {
    const winners = result.winner === null ? [0, 1] : [result.winner];
    for (const seat of winners) {
      for (const id of Poker.bestFive([...match.holes[seat], ...match.board])) winning.add(id);
    }
  }
  for (const tile of $("table").querySelectorAll(".card")) {
    const lit = winning.has(Number(tile.dataset.card));
    tile.classList.toggle("best", lit);
    tile.classList.toggle("dim", winning.size > 0 && !lit);
  }
}

function tweenNumber(element, to) {
  const from = Number(element.dataset.value ?? to);
  element.dataset.value = to;
  cancelAnimationFrame(element.frame);
  if (from === to || reducedMotion.matches) {
    element.textContent = number(to);
    return;
  }
  const start = performance.now();
  const draw = (now) => {
    const progress = Math.min(1, (now - start) / POT_TWEEN_MS);
    element.textContent = number(Math.round(from + (to - from) * progress));
    if (progress < 1) element.frame = requestAnimationFrame(draw);
  };
  element.frame = requestAnimationFrame(draw);
}

function setMoon(level) {
  // The shade slides off the disc as the blinds rise: a thin crescent at level 0, a full moon at the last.
  const offset = 5 + 15 * level / LAST_LEVEL;
  for (const shade of document.querySelectorAll(".moon-shade")) shade.style.transform = `translateX(${offset}px)`;
}

function renderSeats() {
  const { stacks, bets, actor, result, button, runout } = match;
  for (const [seat, id] of SEATS.entries()) {
    tweenNumber($(`${id}-stack`), stacks[seat]);
    $(`${id}-dealer`).hidden = seat !== button;
    $(`${id}-seat`).classList.toggle("active", actor === seat);
    $(`${id}-seat`).classList.toggle("winner", Boolean(result) && result.winner === seat);
    $(`${id}-wager`).textContent = bets[seat] && !result ? `Bet ${number(bets[seat])}` : "";
  }
  // Each hand is named beside its seat: yours all the time, Luna's once her cards are face up.
  const lunaOpen = runout || result?.showdown || lunaShows;
  $("player-holding").textContent = capital(Poker.describe(Poker.rankHand([...match.holes[0], ...match.board])));
  $("opponent-holding").textContent = lunaOpen ? capital(Poker.describe(Poker.rankHand([...match.holes[1], ...match.board]))) : "";
  drawCards("player-cards", match.holes[0], 2);
  drawCards("opponent-cards", match.holes[1], 2, !lunaOpen);
}

function renderHistory() {
  $("last-hand").hidden = !lastHand;
  if (lastHand) {
    $("last-hand-title").textContent = `Last hand · ${lastHand.summary}`;
    $("last-hand-detail").textContent = lastHand.detail;
  }
  const rows = match.history.map((entry) => {
    const row = document.createElement("li");
    if (entry.type === "street") {
      row.className = "round";
      row.append(span(Poker.STREETS[entry.street]));
    } else {
      const amount = entry.type === "raise" ? entry.total : entry.amount;
      row.append(span(NAMES[entry.seat]), span(`${LABELS[entry.type]}${amount ? ` ${number(amount)}` : ""}`));
    }
    return row;
  });
  const history = $("history");
  history.replaceChildren(...rows.reverse());
  history.scrollTop = 0;
}

function renderTable() {
  const { handNumber, bigBlind, street, board, wins, ties, result, pot, committed, stacks, level } = match;
  const handsLeft = Poker.HANDS_PER_LEVEL - (handNumber - 1) % Poker.HANDS_PER_LEVEL;
  const blindNote = level === LAST_LEVEL ? "Full moon · final blinds" : `Blinds rise in ${handsLeft} ${handsLeft === 1 ? "hand" : "hands"}`;
  $("hand").textContent = `Hand ${handNumber}`;
  $("blind").textContent = `Blinds ${number(Math.floor(bigBlind / 2))}/${number(bigBlind)}`;
  $("level").textContent = blindNote;
  setMoon(level);
  tweenNumber($("pot"), result?.pot ?? pot);
  drawCards("board", board, 5);
  Array.from($("streets").children).forEach((item, index) => {
    if (index === street) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  // The verdict takes the pot's place while a finished hand is shown.
  $("pot-box").classList.toggle("gone", phase === "beat");
  $("verdict").hidden = phase !== "beat";
  $("player-wins").textContent = wins[0];
  $("opponent-wins").textContent = wins[1];
  const playerTotal = stacks[0] + (result ? 0 : committed[0]);
  const share = Math.round(100 * playerTotal / (Poker.STARTING_STACK * 2));
  $("meter").firstElementChild.style.width = `${share}%`;
  $("meter").setAttribute("aria-valuenow", share);
  $("match-note").textContent = ties ? `${blindNote} · Split pots ${ties}` : blindNote;
  renderSeats();
  markBest();
  renderHistory();
}

function describeResult(result) {
  const { winner, showdown, ranks, pot } = result;
  const summary = winner === null ? "Split pot" : `${winner === 0 ? "You win" : "Luna wins"} ${number(pot)}`;
  let detail;
  if (showdown) {
    const [yours, hers] = ranks.map(Poker.describe);
    if (winner === null) detail = `You both show ${yours}.`;
    else if (winner === 0) detail = `Your ${yours} beats Luna’s ${hers}.`;
    else detail = `Luna’s ${hers} beats your ${yours}.`;
  } else if (winner === 0) {
    detail = "Luna folded.";
  } else {
    detail = lunaShows ? `You folded. Luna shows a bluff: ${Poker.describe(Poker.rankHand([...match.holes[1], ...match.board]))}.` : "You folded.";
  }
  return { summary, detail };
}

function renderActions() {
  const { result, actor, runout, pot } = match;
  const legal = phase === "play" && actor === 0 ? match.legal() : null;
  $("action-buttons").hidden = phase === "beat";
  $("next").hidden = phase !== "beat";
  $("next").textContent = match.finished ? "Continue" : "Next hand";
  $("fold").disabled = !legal?.call;
  $("pass").disabled = !legal;
  $("pass").textContent = legal?.call ? `Call ${number(legal.call)}` : "Check";
  $("raise").disabled = !legal?.canRaise;
  $("raise").textContent = "Bet";
  $("bet-controls").classList.toggle("off", !legal?.canRaise);
  slider.disabled = !legal?.canRaise;
  for (const preset of document.querySelectorAll(".preset")) preset.disabled = !legal?.canRaise;

  if (legal?.canRaise) {
    slider.min = legal.min;
    slider.max = legal.max;
    slider.value = legal.min;
    $("maximum").textContent = legal.max === legal.ownLimit ? "All in" : "Max";
    updateRaiseLabel();
  }

  let message = "Your move";
  let hint = legal?.call ? `Call ${number(legal.call)} to win ${number(pot)}.` : "Check or bet.";
  if (phase === "beat") {
    const { summary } = describeResult(result);
    message = summary;
    if (lunaShows) hint = "You folded. Luna shows you a bluff.";
    else if (!result.showdown) hint = result.winner === 0 ? "Luna folded." : "You folded.";
    else hint = result.winner === null ? "Showdown. The hands are equal." : `Showdown. ${result.winner === 0 ? "Your" : "Luna’s"} hand is better.`;
    $("verdict").textContent = summary;
    $("verdict").className = `verdict ${result.winner === 0 ? "won" : result.winner === 1 ? "lost" : ""}`;
  } else if (runout) {
    message = "All in";
    hint = "No more betting. The rest of the board is coming.";
  } else if (actor === 1) {
    message = "Luna is thinking…";
    hint = "Wait for her move.";
  }
  $("message").textContent = message;
  $("hint").textContent = hint;
}

function updateRaiseLabel() {
  const legal = phase === "play" && match.actor === 0 ? match.legal() : null;
  if (!legal?.canRaise) return;
  const value = Number(slider.value);
  const action = value === legal.ownLimit ? "All in" : legal.opening ? "Bet" : "Raise";
  $("raise").textContent = `${action} ${number(value)}`;
  slider.setAttribute("aria-valuetext", `${number(value)} chips`);
  slider.style.setProperty("--fill", `${100 * (value - legal.min) / Math.max(1, legal.max - legal.min)}%`);
}

function setRaise(preset) {
  const legal = phase === "play" && match.actor === 0 ? match.legal() : null;
  if (!legal?.canRaise) return;
  // A pot-sized raise: call first, then bet what the pot holds after the call.
  const afterCall = match.pot + legal.call;
  const sized = { half: Math.round(afterCall / 2), pot: afterCall }[preset];
  const total = sized === undefined ? legal[preset] : match.bets[0] + legal.call + sized;
  slider.value = Math.max(legal.min, Math.min(legal.max, total));
  updateRaiseLabel();
}

function nudgeRaise(direction) {
  if (slider.disabled) return;
  slider.value = Number(slider.value) + direction * match.bigBlind;
  updateRaiseLabel();
}

function say(kind, always = false) {
  if (!always && Math.random() > TALK_CHANCE) return;
  const lines = LINES[kind];
  const bubble = $("says");
  bubble.textContent = `“${lines[Math.floor(Math.random() * lines.length)]}”`;
  bubble.classList.remove("show");
  void bubble.offsetWidth;
  bubble.classList.add("show");
  clearTimeout(talkTimer);
  talkTimer = setTimeout(() => {
    bubble.classList.remove("show");
    bubble.textContent = "";
  }, TALK_MS);
}

function flyChips(from, to) {
  if (reducedMotion.matches) return;
  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const dx = end.left + end.width / 2 - (start.left + start.width / 2);
  const dy = end.top + end.height / 2 - (start.top + start.height / 2);
  for (let i = 0; i < 3; i++) {
    const chip = span("", "chip fly");
    chip.style.left = `${start.left + start.width / 2}px`;
    chip.style.top = `${start.top + start.height / 2}px`;
    document.body.append(chip);
    chip.animate(
      [{ transform: "translate(-50%, -50%)" }, { transform: `translate(calc(${dx}px - 50%), calc(${dy}px - 50%))`, opacity: 0.3 }],
      { duration: 360, delay: i * 70, easing: "ease-in", fill: "backwards" },
    ).onfinish = () => chip.remove();
  }
}

function shake() {
  const table = $("table");
  table.classList.remove("shake");
  void table.offsetWidth;
  table.classList.add("shake");
  setTimeout(() => table.classList.remove("shake"), SHAKE_MS);
}

// Sounds, chips and table talk for everything the rules engine logged since `from`.
function effects(from) {
  for (const entry of match.history.slice(from)) {
    const { type, seat } = entry;
    if (type === "street") {
      Sfx.play("card");
    } else if (type === "check") {
      Sfx.play("check");
    } else if (type === "fold") {
      Sfx.play("fold");
      if (seat === 1) say("fold");
    } else if (type !== "refund") {
      const blind = type === "small" || type === "big";
      const allIn = match.stacks[seat] === 0 && !blind;
      Sfx.play(allIn ? "allin" : "chip");
      flyChips($(`${SEATS[seat]}-seat`).querySelector(".seat-info"), $("pot-box"));
      if (allIn) shake();
      if (seat === 1 && !blind) say(allIn ? "allin" : type, allIn);
    }
  }
}

function step() {
  clearTimeout(timer);
  if (match.result && phase === "play") enterBeat();
  renderTable();
  renderActions();
  if (phase !== "play") return;
  if (match.actor === 1) {
    timer = setTimeout(lunaAct, LUNA_THINK_MS + Math.random() * LUNA_THINK_JITTER_MS);
  } else if (match.runout) {
    timer = setTimeout(() => {
      const from = match.history.length;
      match.advanceRunout();
      effects(from);
      step();
    }, RUNOUT_MS);
  }
}

function lunaAct() {
  const action = Poker.chooseAI(match.aiView());
  const from = match.history.length;
  match.act(action.type, action.total);
  if (action.bluff) lunaBluffed = true;
  effects(from);
  step();
}

function playerAct(type) {
  if (phase !== "play" || match.actor !== 0) return;
  const from = match.history.length;
  if (!match.act(type, Number(slider.value))) return;
  effects(from);
  step();
}

function better(rank, best) {
  return !best || Poker.compare(rank, best) > 0 ? rank : best;
}

function enterBeat() {
  const result = match.result;
  phase = "beat";
  lunaShows = !result.showdown && result.winner === 1 && lunaBluffed && Math.random() < SHOW_BLUFF_CHANCE;
  night.biggestPot = Math.max(night.biggestPot, result.pot);
  if (result.showdown) night.bestHand = better(result.ranks[0], night.bestHand);
  if (result.winner !== null) flyChips($("pot-box"), $(`${SEATS[result.winner]}-seat`).querySelector(".seat-info"));

  if (match.finished) {
    const won = result.winner === 0;
    Sfx.play(won ? "fanfare" : "curtain");
    save.played++;
    if (won) {
      save.won++;
      save.fastest = Math.min(save.fastest ?? Infinity, match.handNumber);
    }
    save.biggestPot = Math.max(save.biggestPot, night.biggestPot);
    if (night.bestHand) save.bestHand = better(night.bestHand, save.bestHand);
    store();
  } else {
    Sfx.play(result.winner === null ? "split" : result.winner === 0 ? "win" : "lose");
  }

  if (lunaShows) say("showBluff", true);
  else if (result.winner === null) say("split", true);
  else if (result.showdown) say(result.winner === 1 ? "win" : "lose", true);
  else if (result.winner === 1) say("steal");

  timer = setTimeout(leaveBeat, result.showdown || lunaShows ? BEAT_SHOWDOWN_MS : BEAT_FOLD_MS);
}

function leaveBeat() {
  if (phase !== "beat") return;
  clearTimeout(timer);
  if (match.finished) {
    showOutro();
    return;
  }
  lastHand = describeResult(match.result);
  const level = match.level;
  phase = "play";
  lunaBluffed = false;
  lunaShows = false;
  match.deal();
  Sfx.play("card");
  effects(0);
  if (match.level > level) {
    Sfx.play("level");
    say(match.level === LAST_LEVEL ? "fullMoon" : "levelUp", true);
  }
  step();
}

function recordRows() {
  const rows = [];
  if (save.played) rows.push(["Matches won", `${save.won} of ${save.played}`]);
  if (save.fastest) rows.push(["Fastest win", `${save.fastest} hands`]);
  if (save.biggestPot) rows.push(["Biggest pot ever", number(save.biggestPot)]);
  if (save.bestHand) rows.push(["Best hand ever", capital(Poker.describe(save.bestHand))]);
  return rows;
}

function showCurtain(eyebrow, title, text, rows, button) {
  $("curtain-eyebrow").textContent = eyebrow;
  $("curtain-text").textContent = text;
  const heading = $("curtain-title");
  if (title) heading.textContent = title;
  $("curtain-stats").replaceChildren(...rows.flatMap(([name, value]) => {
    const term = document.createElement("dt");
    const data = document.createElement("dd");
    term.textContent = name;
    data.textContent = value;
    return [term, data];
  }));
  $("curtain-stats").hidden = !rows.length;
  $("deal").textContent = button;
  setCurtain(true);
  curtainShownAt = performance.now();
}

function setCurtain(shown) {
  $("curtain").hidden = !shown;
  // Keeps Tab and screen readers off the table while the title or end screen covers it.
  for (const id of ["table", "controls", "side"]) $(id).inert = shown;
  $("log").disabled = shown;
  if (shown) setLog(false);
}

function showIntro() {
  phase = "intro";
  setMoon(0);
  showCurtain(
    "Heads-up no-limit Texas hold’em",
    null,
    "One table, one opponent. Luna reads your habits and grows bolder as the moon fills. Take every chip she has before she takes yours. Play chips only.",
    recordRows(),
    "Deal me in",
  );
}

function showOutro() {
  phase = "over";
  const won = match.result.winner === 0;
  const rows = [["Hands played", String(match.handNumber)], ["Biggest pot", number(night.biggestPot)]];
  if (night.bestHand) rows.push(["Your best hand", capital(Poker.describe(night.bestHand))]);
  rows.push(...recordRows().slice(0, 2));
  showCurtain(
    won ? "You win the match" : "Luna wins the match",
    won ? "The night is yours" : "Luna takes the night",
    won
      ? `You took Luna’s last chip on hand ${match.handNumber}. “${match.level === LAST_LEVEL ? "Under a full moon, too." : "Come back tomorrow night."}”`
      : `Luna took your last chip on hand ${match.handNumber}. “Sleep well.”`,
    rows,
    "Play again",
  );
  $("curtain").classList.toggle("won", won);
  if (won && !reducedMotion.matches) sparkle();
}

function sparkle() {
  const curtain = $("curtain");
  for (let i = 0; i < SPARKS; i++) {
    const spark = span("✦", "spark");
    spark.style.left = `${Math.random() * 100}%`;
    spark.style.animationDelay = `${Math.random() * 1.6}s`;
    spark.style.fontSize = `${10 + Math.random() * 14}px`;
    curtain.append(spark);
  }
}

function startMatch() {
  clearTimeout(timer);
  for (const spark of document.querySelectorAll(".spark")) spark.remove();
  $("curtain").classList.remove("won");
  $("curtain-title").replaceChildren("Midnight ", Object.assign(document.createElement("em"), { textContent: "Hold’em" }));
  match = new Poker.Match();
  night = { biggestPot: 0, bestHand: null };
  lastHand = null;
  lunaBluffed = false;
  lunaShows = false;
  phase = "play";
  setCurtain(false);
  Sfx.play("card");
  effects(0);
  step();
}

function setLog(open) {
  $("app").classList.toggle("log-open", open);
  $("log").setAttribute("aria-expanded", open);
}

function setMuted(muted) {
  save.muted = muted;
  Sfx.muted = muted;
  $("mute").setAttribute("aria-pressed", !muted);
  $("mute").classList.toggle("muted", muted);
}

$("fold").addEventListener("click", () => playerAct("fold"));
$("pass").addEventListener("click", () => playerAct("pass"));
$("raise").addEventListener("click", () => playerAct("raise"));
$("next").addEventListener("click", leaveBeat);
$("deal").addEventListener("click", startMatch);
slider.addEventListener("input", updateRaiseLabel);
$("minimum").addEventListener("click", () => setRaise("min"));
$("half").addEventListener("click", () => setRaise("half"));
$("full").addEventListener("click", () => setRaise("pot"));
$("maximum").addEventListener("click", () => setRaise("max"));
$("help").addEventListener("click", () => $("help-dialog").showModal());
$("curtain-help").addEventListener("click", () => $("help-dialog").showModal());
$("reset").addEventListener("click", () => $("reset-dialog").showModal());
$("reset-confirm").addEventListener("click", () => {
  $("reset-dialog").close();
  startMatch();
});
$("log").addEventListener("click", () => setLog(!$("app").classList.contains("log-open")));
$("log-close").addEventListener("click", () => setLog(false));
$("mute").addEventListener("click", () => {
  setMuted(!save.muted);
  store();
});
// The page is shown in a sandboxed frame that blocks form submission, so dialogs close with plain buttons.
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

document.addEventListener("pointerdown", Sfx.unlock);
document.addEventListener("keydown", (event) => {
  Sfx.unlock();
  if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
  const key = event.key.toLowerCase();
  const onControl = event.target instanceof Element && event.target.closest("button, input");
  if (key === "m") {
    setMuted(!save.muted);
    store();
  } else if (key === "h") {
    $("help-dialog").showModal();
  } else if (key === " " || key === "enter") {
    // A focused button already answers Space and Enter by itself.
    if (onControl) return;
    event.preventDefault();
    if (phase === "beat") leaveBeat();
    else if (phase !== "play" && !event.repeat && performance.now() - curtainShownAt > CURTAIN_GUARD_MS) startMatch();
  } else if (phase !== "play") {
    return;
  } else if (key === "f") {
    playerAct("fold");
  } else if (key === "c") {
    playerAct("pass");
  } else if (key === "r" || key === "b") {
    playerAct("raise");
  } else if (PRESETS[Number(key) - 1]) {
    setRaise(PRESETS[Number(key) - 1]);
  } else if ((key === "arrowleft" || key === "arrowright") && event.target !== slider) {
    event.preventDefault();
    nudgeRaise(key === "arrowright" ? 1 : -1);
  }
});

setMuted(save.muted);
showIntro();
