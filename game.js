const $ = (id) => document.getElementById(id);
const stats = [
  { key: "blade", name: "剣技", icon: "⚔", glyph: "✧" },
  { key: "magic", name: "魔力", icon: "✦", glyph: "✧" },
  { key: "swift", name: "俊敏", icon: "➶", glyph: "✧" },
  { key: "wisdom", name: "知恵", icon: "☼", glyph: "✧" },
  { key: "bond", name: "絆", icon: "♡", glyph: "✧" },
];
const classes = {
  knight: { name: "星剣士", boosts: [1.18, 0.92, 1.02, 0.94, 1.10] },
  mage: { name: "星詠み", boosts: [0.88, 1.20, 0.95, 1.14, 1.00] },
  ranger: { name: "風の斥候", boosts: [0.97, 0.91, 1.22, 1.08, 1.00] },
};
const tiers = [
  { name: "静かな星", color: "#929ab2", icon: "·", lo: 0, hi: 0, weight: 12 },
  { name: "白いきらめき", color: "#e8eaff", icon: "✧", lo: 1, hi: 2, weight: 40 },
  { name: "蒼い流星", color: "#79c8ff", icon: "✦", lo: 2, hi: 4, weight: 26 },
  { name: "若葉の魔法", color: "#7ef4c1", icon: "❋", lo: 4, hi: 6, weight: 13 },
  { name: "紅蓮の星", color: "#ff8cba", icon: "✹", lo: 7, hi: 9, weight: 6 },
  { name: "金環の奇跡", color: "#ffe286", icon: "✷", lo: 10, hi: 14, weight: 2 },
  { name: "虹星の祝福", color: "#fff", icon: "✺", lo: 16, hi: 22, weight: 1 },
];
const yearPlaces = [
  "星空ギルド見習い", "星屑の森", "月明かりの街道", "古代遺跡の入口",
  "星灯りギルド", "雲上の回廊", "蒼い湖のほとり", "竜骨渓谷",
  "忘れられた図書塔", "流星の高原", "夜明けの境界", "星冠の祭壇",
];
let selectedClass = "knight", busy = false, soundOn = true, audio = null, toastTimer = 0, game = null;
const icons = stats.map(s => s.icon);
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
function weightedTier() {
  let roll = Math.random() * tiers.reduce((sum, t) => sum + t.weight, 0);
  for (let i = 0; i < tiers.length; i++) { roll -= tiers[i].weight; if (roll < 0) return i; }
  return 0;
}
function setScreen(id) {
  document.querySelectorAll(".screen").forEach(el => el.classList.toggle("active", el.id === id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function createGame() {
  game = {
    name: $("heroName").value.trim().slice(0, 10) || pick(["ルナ", "ソラ", "アリア", "ユウ", "ノア", "ミラ"]),
    heroClass: selectedClass,
    values: stats.map(() => 4 + Math.floor(Math.random() * 5)),
    year: 0, focus: [], pathNames: [], bestTier: 0, rareCount: 0, goodRolls: 0,
  };
  setScreen("gameScreen");
  renderGame();
  $("resultLine").textContent = "星の導きを待っている…";
  burst(window.innerWidth / 2, 150, ["#c9b6ff", "#fff0bd", "#8ce8e8"], 36, 180);
  playNotes([523.25, 783.99], 0.2);
}
function renderGame() {
  const current = Math.min(game.year + 1, 12);
  $("yearTitle").textContent = game.year >= 12 ? "冒険の終わり" : "旅立ち " + current + "年目";
  $("yearNumber").textContent = String(Math.min(current, 12)).padStart(2, "0");
  $("placeTitle").textContent = game.year >= 12 ? "星が物語を記録した" : yearPlaces[Math.min(game.year, yearPlaces.length - 1)];
  $("progressFill").style.width = Math.min(100, game.year / 12 * 100) + "%";
  $("pathBadge").textContent = game.pathNames.length ? game.pathNames.join(" → ") : "旅のはじまり";
  $("totalScore").textContent = "総合 " + game.values.reduce((a, b) => a + b, 0);
  $("statGrid").innerHTML = stats.map((s, i) =>
    '<div class="stat-item"><div class="stat-top"><span class="stat-ico">' + s.icon +
    '</span><span>' + s.name + '</span></div><div class="stat-num">' + game.values[i] +
    '</div><div class="stat-bar"><i style="width:' + Math.min(100, game.values[i]) + '%"></i></div></div>'
  ).join("");
  if (!$("reels").children.length) renderReels(null);
}
function renderReels(outcomes) {
  $("reels").innerHTML = stats.map((s, i) => {
    const o = outcomes && outcomes[i], tier = o ? o.tier : 0;
    return '<div class="reel" data-tier="' + tier + '"><span class="reel-icon">' +
      (o ? tiers[tier].icon : s.glyph) + '</span><span class="reel-name">' + s.name +
      '</span><span class="reel-value">' + (o ? (o.gain ? "+" + o.gain : "—") : "·") +
      '</span></div>';
  }).join("");
}
function rollYear() {
  if (busy || !game) return;
  busy = true;
  const button = $("castBtn");
  button.disabled = true;
  document.querySelectorAll(".reel").forEach((reel, i) => {
    reel.classList.add("spinning");
    reel.querySelector(".reel-icon").textContent = icons[i];
    reel.querySelector(".reel-value").textContent = "✧";
  });
  $("guildNote").innerHTML = '<span class="note-icon">☾</span><span>星の粒が集まってくる…</span>';
  playNotes([330, 392, 494], 0.13);
  window.setTimeout(() => {
    const heroClass = classes[game.heroClass];
    const outcomes = stats.map((stat, i) => {
      const tier = weightedTier(), t = tiers[tier];
      const base = t.lo + Math.floor(Math.random() * (t.hi - t.lo + 1));
      const focusBoost = game.focus.includes(i) ? 1.22 : 1;
      const gain = Math.min(100 - game.values[i], Math.floor(base * heroClass.boosts[i] * focusBoost));
      game.values[i] = Math.min(100, game.values[i] + gain);
      if (tier > 0) game.goodRolls++;
      if (tier >= 5) game.rareCount++;
      game.bestTier = Math.max(game.bestTier, tier);
      return { tier, gain };
    });
    game.year++;
    document.querySelectorAll(".reel").forEach(reel => reel.classList.remove("spinning"));
    renderReels(outcomes);
    document.querySelectorAll(".reel").forEach((reel, i) => {
      reel.classList.add("hit");
      window.setTimeout(() => reel.classList.remove("hit"), 600 + i * 40);
    });
    renderGame();
    const topTier = Math.max(...outcomes.map(o => o.tier));
    $("resultLine").textContent = topTier >= 5 ? "✦ " + tiers[topTier].name + " ✦" : tiers[topTier].name + " — 力が宿った";
    $("guildNote").innerHTML = '<span class="note-icon">☾</span><span>' +
      (topTier >= 6 ? "虹星が降りそそぐ！伝説の気配がする。" : topTier >= 5 ? "金の光が道を照らした。" : "少しずつ、星の力が育っていく。") +
      '</span>';
    if (topTier >= 5) {
      const colors = topTier >= 6
        ? ["#ff7cc8", "#ffe286", "#7cf3e7", "#b89aff", "#fff"]
        : ["#ffe286", "#fff0bd", "#ffb078"];
      burst(window.innerWidth / 2, window.innerHeight * 0.4, colors, topTier >= 6 ? 115 : 65, topTier >= 6 ? 430 : 280);
      document.querySelector(".app-shell").classList.add("burst");
      window.setTimeout(() => document.querySelector(".app-shell").classList.remove("burst"), 800);
      playNotes(topTier >= 6 ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25], 0.15);
    } else if (topTier >= 3) burst(window.innerWidth / 2, window.innerHeight * 0.42, ["#8de8e8", "#bba7ff", "#fff"], 26, 150);
    if (game.year === 4 || game.year === 8) showChoice();
    else if (game.year >= 12) showResult();
    else finishRoll();
  }, 920);
}
function finishRoll() {
  busy = false;
  $("castBtn").disabled = false;
  $("castBtn").querySelector("span").textContent = "星を回す";
  $("tapHint").textContent = "次の年へ進もう。旅の終わりまで、あと " + (12 - game.year) + " 年。";
}
function showChoice() {
  busy = false;
  $("castBtn").disabled = true;
  const academyYear = game.year === 4;
  $("choiceTitle").textContent = academyYear ? "どの道を進む？" : "次の遠征先は？";
  $("choiceText").textContent = academyYear ? "選んだ場所で鍛えられる能力が変わる。" : "最後の大遠征。君の得意を伸ばそう。";
  const choices = academyYear ? [
    { title: "星灯りギルド", desc: "仲間と依頼をこなす。剣技と俊敏が伸びやすい。", icon: "⚔", focus: [0, 2] },
    { title: "王立魔導院", desc: "古代魔法を学ぶ。魔力と知恵が伸びやすい。", icon: "✧", focus: [1, 3] },
  ] : [
    { title: "竜骨渓谷", desc: "危険な谷で竜の足跡を追う。剣技と俊敏を磨く。", icon: "♢", focus: [0, 2] },
    { title: "天文書庫", desc: "星の古文書を解き明かす。知恵と絆を育てる。", icon: "☼", focus: [3, 4] },
  ];
  $("choiceGrid").innerHTML = choices.map((choice, i) =>
    '<button class="dest-card" data-choice="' + i + '"><b>' + choice.title +
    '</b><small>' + choice.desc + '</small><span>' + choice.icon + '</span></button>'
  ).join("");
  $("choiceGrid").onclick = e => {
    const button = e.target.closest("[data-choice]");
    if (!button) return;
    const choice = choices[Number(button.dataset.choice)];
    game.focus = Array.from(new Set(game.focus.concat(choice.focus)));
    game.pathNames.push(choice.title);
    $("choiceBackdrop").hidden = true;
    $("guildNote").innerHTML = '<span class="note-icon">✦</span><span>「' + choice.title + '」が君の新しい道になった。</span>';
    playNotes([659.25, 783.99], 0.17);
    renderGame();
    if (game.year >= 12) showResult(); else finishRoll();
  };
  $("choiceBackdrop").hidden = false;
}
function calculateRank(total) {
  return Math.max(1, Math.min(41000, Math.round(41000 * Math.exp(-total / 125))));
}
function showResult() {
  busy = false;
  const total = game.values.reduce((a, b) => a + b, 0);
  const rank = calculateRank(total);
  let title, rarity;
  if (total >= 320 || (game.bestTier === 6 && total >= 255)) { title = "虹星に選ばれし英雄"; rarity = "ur"; }
  else if (total >= 270) { title = "竜星を継ぐ者"; rarity = "ssr"; }
  else if (total >= 220) { title = "星渡りの探究者"; rarity = "sr"; }
  else if (total >= 170) { title = "名うての冒険者"; rarity = "r"; }
  else { title = "駆け出しの星見"; rarity = "n"; }
  $("resultTitle").textContent = title;
  $("resultName").textContent = game.name;
  $("resultClass").textContent = classes[game.heroClass].name;
  $("resultTotal").textContent = String(total).padStart(3, "0");
  $("resultRank").textContent = rank.toLocaleString("ja-JP");
  $("resultRarity").textContent = { n:"FIRST LIGHT", r:"STAR TRAVELER", sr:"ASTRAL SEEKER", ssr:"DRAGON STAR", ur:"LEGENDARY CONSTELLATION" }[rarity];
  $("adventurerCard").className = "adventurer-card rarity-" + rarity;
  $("resultStats").innerHTML = stats.map((stat, i) =>
    '<div class="card-stat"><span>' + stat.name + '</span><b>' + game.values[i] + '</b></div>'
  ).join("");
  $("resultPath").textContent = game.pathNames.length ? game.pathNames.join(" → ") : "星空ギルド";
  $("progressFill").style.width = "100%";
  setScreen("resultScreen");
  const colors = rarity === "ur" || rarity === "ssr"
    ? ["#fff", "#ffe286", "#ff7cc8", "#8de8e8", "#b89aff"]
    : ["#b89aff", "#8de8e8", "#fff"];
  burst(window.innerWidth / 2, window.innerHeight * .38, colors, rarity === "ur" ? 150 : 85, 420);
  playNotes(rarity === "ur" ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25], .18);
}
function copyResult() {
  if (!game) return;
  const total = game.values.reduce((a, b) => a + b, 0);
  const text = "星空ギルドで「" + $("resultTitle").textContent + "」になった！ 総合" +
    total + "・冒険者41,000人中" + calculateRank(total).toLocaleString("ja-JP") + "位 ✦";
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => { $("copyStatus").textContent = "結果をコピーしました！"; })
      .catch(() => fallbackCopy(text));
  } else fallbackCopy(text);
}
function fallbackCopy(text) {
  const field = document.createElement("textarea");
  field.value = text; document.body.appendChild(field); field.select();
  try { document.execCommand("copy"); $("copyStatus").textContent = "結果をコピーしました！"; }
  catch (_) { $("copyStatus").textContent = text; }
  field.remove();
}
function restart() {
  busy = false; game = null; $("reels").innerHTML = ""; $("choiceBackdrop").hidden = true;
  $("tapHint").textContent = "1年ごとに力が試される。結果は運と君の選択しだい。";
  $("copyStatus").textContent = "";
  setScreen("startScreen");
}
function playNotes(notes, gap) {
  if (!soundOn) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audio) audio = new AudioContextClass();
    if (audio.state === "suspended") audio.resume();
    notes.forEach((frequency, i) => {
      const start = audio.currentTime + i * gap;
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(90, frequency * .78), start + .32);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(.045, start + .025);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .38);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(start); oscillator.stop(start + .4);
    });
  } catch (_) { /* 音が使えない環境でも遊べる */ }
}

// 星空に浮かぶ星屑と、当たり時の流星
const canvas = $("sky"), ctx = canvas.getContext("2d"), motes = [];
let cw = 0, ch = 0, dpr = 1, raf = 0;
function resizeSky() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cw = window.innerWidth; ch = window.innerHeight;
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawSky() {
  ctx.clearRect(0, 0, cw, ch);
  for (let i = motes.length - 1; i >= 0; i--) {
    const p = motes[i]; p.life -= .016; p.x += p.vx; p.y += p.vy; p.vy += p.gravity;
    if (p.life <= 0) { motes.splice(i, 1); continue; }
    ctx.globalAlpha = Math.min(1, p.life / .45);
    ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = p.glow;
    if (p.streak) {
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 5, p.y - p.vy * 5);
      ctx.lineWidth = p.size; ctx.strokeStyle = p.color; ctx.stroke();
    } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  if (motes.length) raf = requestAnimationFrame(drawSky); else raf = 0;
}
function burst(x, y, colors, count, speed) {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const amount = reduce ? Math.ceil(count / 4) : count;
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2, velocity = speed * (.25 + Math.random() * .8);
    motes.push({
      x, y, vx: Math.cos(angle) * velocity * .016, vy: Math.sin(angle) * velocity * .016,
      gravity: .045, size: 1 + Math.random() * 2.4, color: pick(colors),
      life: .6 + Math.random() * 1.3, glow: 5 + Math.random() * 10, streak: Math.random() > .76,
    });
  }
  if (!raf) raf = requestAnimationFrame(drawSky);
}
window.addEventListener("resize", resizeSky); resizeSky();
function showToast(text) {
  const element = $("toast"); element.textContent = text; element.classList.add("show");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => element.classList.remove("show"), 2000);
}
$("classGrid").addEventListener("click", e => {
  const button = e.target.closest("[data-class]"); if (!button) return;
  selectedClass = button.dataset.class;
  document.querySelectorAll(".class-card").forEach(card => card.classList.toggle("selected", card === button));
  playNotes([440, 554.37], .1);
});
$("startBtn").addEventListener("click", createGame);
$("castBtn").addEventListener("click", rollYear);
$("restartSmall").addEventListener("click", restart);
$("againBtn").addEventListener("click", restart);
$("copyBtn").addEventListener("click", copyResult);
$("soundToggle").addEventListener("click", () => {
  soundOn = !soundOn;
  $("soundToggle").setAttribute("aria-pressed", String(soundOn));
  $("soundToggle").textContent = soundOn ? "♫ 音 ON" : "♫ 音 OFF";
  if (soundOn) playNotes([659.25, 783.99], .1);
});
