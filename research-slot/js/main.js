import { Sound } from "./audio.js";
import { createFx, RAINBOW, GOLDS } from "./fx.js";

const $ = id => document.getElementById(id);
const fx = createFx($("fx"));
const names = ["知力", "体力", "お金", "酒癖", "性欲"];
const icons = ["✧", "✚", "◇", "◌", "♡"];
const risk = new Set([3, 4]);
const MAX_STATS = [100, 100, 100, 50, 50];
const RISK_GROWTH = .55;
const subjects = ["物理・化学・生物", "衛生", "薬理", "薬剤", "病態・薬物治療", "法規・制度・倫理", "実務"];
const subjectOffset = [0, .018, -.012, .012, 0, .01, .025];
const ranges = [[0, 0], [1, 2], [3, 4], [5, 6], [7, 9], [10, 13], [15, 20]];
const weights = [10, 42, 28, 13, 5, 1.7, .3];
const gradeColors = ["#91a5a1", "#ecf5e9", "#9ad9ff", "#8af0ce", "#ff9eac", "#ffe083", "#ffffff"];
const firstNames = ["凛", "陽菜", "結衣", "美月", "葵", "湊", "悠真", "蓮", "千夏", "蒼", "ひかり", "航"];
let S = null, busy = false, toastTimer = 0, examRun = null;
let fastForward = false, activeWait = null;

function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function rand(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
function wait(ms) {
  return new Promise(resolve => {
    let timer;
    const finish = () => {
      clearTimeout(timer);
      if (activeWait?.finish === finish) activeWait = null;
      resolve();
    };
    timer = setTimeout(finish, fastForward ? Math.min(ms, 35) : ms);
    activeWait = { finish, timer };
  });
}
function fastForwardNow() {
  if (!busy || fastForward) return;
  fastForward = true;
  activeWait?.finish();
  showToast("演出を早送り中");
}
function showToast(text) { const el = $("toast"); el.textContent = text; el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2200); }
const retrigger = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const at = el => { const a = el.getBoundingClientRect(), b = $("app").getBoundingClientRect(); return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }; };
const cellHTML = (tier, gain, mid = false) => `<div class="cell t${tier}${mid ? " mid" : ""}"><b>${mid && gain < 0 ? "—" : `+${Math.max(0, gain)}`}</b></div>`;
function randomCell() { let r = Math.random() * weights.reduce((a, b) => a + b, 0), tier = 0; for (; tier < weights.length - 1; tier++) { r -= weights[tier]; if (r < 0) break; } return cellHTML(tier, rand(...ranges[tier])); }
function statTier(value, index) { const score = risk.has(index) ? 100 - value / MAX_STATS[index] * 100 : value; return score < 20 ? 0 : score < 35 ? 1 : score < 50 ? 2 : score < 65 ? 3 : score < 80 ? 4 : score < 93 ? 5 : 6; }
function buildRail() {
  const groups = [["薬学部前半", 4], ["薬学部後半", 8], ["キャリア", 3]];
  $("rail").innerHTML = groups.map(([label, count]) => `<div class="grp"><div class="lamps">${Array.from({ length: count }, () => '<i class="lamp"><i class="lf"></i><i class="lr"></i></i>').join("")}</div><span class="glabel">${label}</span></div>`).join("");
}
function paintRail() {
  [...document.querySelectorAll(".rail .lamp")].forEach((el, i) => {
    const record = S.history[i];
    el.className = "lamp" + (i === S.spins ? " now" : "") + (record?.rush ? " rush" : "");
    if (record) el.dataset.t = record.tier; else delete el.dataset.t;
  });
}
function setMarquee(text, mode = "info") { const el = $("marquee"); el.dataset.mode = ""; void el.offsetWidth; el.dataset.mode = mode; $("turnMessage").textContent = text; }
function paintReel(i, animate = false) {
  const reel = $("reels").children[i], value = Math.round(S.stats[i]), tier = statTier(value, i);
  const stat = reel.querySelector(".val"), gauge = reel.querySelector(".gauge i");
  const changed = reel.dataset.tier != null && reel.dataset.tier !== String(tier);
  reel.dataset.tier = tier;
  stat.textContent = value; gauge.style.width = `${clamp(value / MAX_STATS[i] * 100, 0, 100)}%`; gauge.style.background = gradeColors[tier];
  if (animate) retrigger(stat, "bump");
  return changed;
}
function pop(x, y, tier) {
  const colors = tier === 6 ? RAINBOW : tier >= 5 ? GOLDS : [gradeColors[tier], "#ffffff"];
  const amount = tier === 6 ? 90 : tier === 5 ? 48 : tier >= 4 ? 24 : 12;
  fx.burst(x, y, { n: amount, colors, speed: tier >= 5 ? 560 : 280, life: tier >= 5 ? 1.1 : .65, size: tier >= 5 ? 4 : 2.5 });
  if (tier >= 5) fx.ring(x, y, colors[0], tier === 6 ? 280 : 180, tier === 6 ? 13 : 9);
}
function emblemBurst() {
  const box = $("app").getBoundingClientRect();
  fx.burst(box.width / 2, Math.min(240, box.height * .3), { n: 150, colors: [...GOLDS, ...RAINBOW], speed: 670, life: 1.4, size: 4 });
  fx.ring(box.width / 2, Math.min(240, box.height * .3), "#fff0bb", 350, 16);
  $("app").classList.remove("big-hit"); void $("app").offsetWidth; $("app").classList.add("big-hit");
}
function clearOverlays() { ["ovWord", "ovFlash", "ovEdge", "ovCut"].forEach(id => $(id).classList.remove("go")); }
function flash(kind = "", long = false) { const el = $("ovFlash"); el.className = `ov-flash ${kind}${long ? " long" : ""}`; retrigger(el, "go"); }
function edge(tier) { const el = $("ovEdge"); el.dataset.c = tier; retrigger(el, "go"); }
function word(text, sub = "", tier = 5, long = false) {
  const el = $("ovWord"), len = Math.max(...text.split("\n").map(line => line.length));
  el.dataset.c = tier; el.classList.toggle("long", long);
  el.querySelectorAll(".w i").forEach(layer => { layer.textContent = text; });
  el.style.setProperty("--fs", `${Math.min(30, 62 / Math.max(1, len))}cqw`);
  $("ovWordSub").textContent = sub; retrigger(el, "go"); Sound.word();
}
function cutIn(tier) {
  const phrases = { 4: "これだから女は", 5: "お前は１研だ", 6: "10年を共にしよう" };
  const el = $("ovCut"), art = $("ovCutImage");
  const image = tier === 4 ? "assets/cutin-red.jpg" : tier === 5 ? "assets/cutin-gold.jpg" : tier === 6 ? "assets/cutin-rainbow.jpg" : "";
  el.dataset.c = tier; $("ovCutText").textContent = phrases[tier] || "好機到来";
  art.hidden = !image; art.onerror = () => { art.hidden = true; }; if (image) { art.hidden = false; art.src = image; } else art.removeAttribute("src");
  retrigger(el, "go"); Sound.cutIn();
}
$("ovWord").addEventListener("animationend", e => { if (e.target.id === "ovWord" && e.animationName === "wordIn") e.target.classList.remove("go"); });
$("ovCut").addEventListener("animationend", e => { if (e.target.id === "ovCut" && e.animationName === "cutIn") e.target.classList.remove("go"); });
$("ovFlash").addEventListener("animationend", e => { if (e.target.id === "ovFlash") e.target.classList.remove("go"); });
function shake(level = "") { const app = $("app"); app.classList.remove("shake", "shake-l", "shake-xl"); retrigger(app, level === "xl" ? "shake-xl" : level ? "shake-l" : "shake"); }
let glowTimer = 0;
function glow(kind, ms) { const app = $("app"); app.classList.remove("fx-gold", "fx-rainbow"); app.classList.add(kind); clearTimeout(glowTimer); glowTimer = setTimeout(() => app.classList.remove(kind), ms); }
function startSpin(i) {
  const win = $("reels").children[i].querySelector(".win"), six = Array.from({ length: 6 }, randomCell).join("");
  win.classList.remove("land", "slow", "reach", "dying"); delete win.dataset.t;
  win.querySelector(".strip").innerHTML = six + six; win.classList.add("spinning");
}
function stopReel(i, tier, gain, quiet = false) {
  const reel = $("reels").children[i], win = reel.querySelector(".win");
  win.classList.remove("spinning", "slow", "reach", "dying");
  win.querySelector(".strip").innerHTML = randomCell() + cellHTML(tier, gain, true) + randomCell();
  win.dataset.t = tier; retrigger(win, "land");
  if (gain > 0) S.stats[i] = clamp(S.stats[i] + gain, 0, MAX_STATS[i]);
  const up = paintReel(i, gain > 0);
  if (!quiet) Sound.stop(tier, i);
  if (up) setTimeout(() => Sound.gradeUp(i), quiet ? 300 : 120);
  const c = at(win);
  if (quiet) { fx.burst(c.x, c.y, { n: 48, colors: RAINBOW, speed: 560, life: 1.1, size: 3.5 }); if (i === 0) { const m = at($("slotShell")); fx.ring(m.x, m.y, "#fff", 390, 16); } return; }
  if (up) { const g = at(reel.querySelector(".val")); fx.burst(g.x, g.y, { n: 12, colors: [gradeColors[statTier(S.stats[i], i)], "#fff"], speed: 200, life: .55, gravity: 200, kind: "star", size: 5 }); }
  if (tier === 3) fx.burst(c.x, c.y, { n: 12, colors: ["#27e07c", "#b9ffd9"], speed: 220, life: .5 });
  if (tier === 4) { fx.burst(c.x, c.y, { n: 30, colors: ["#ff6b78", "#ffc5bf", "#fff"], speed: 420, life: .7 }); fx.ring(c.x, c.y, "#ff6b78", 120, 8); shake(); }
  if (tier === 5) { fx.burst(c.x, c.y, { n: 80, colors: GOLDS, speed: 620, life: 1, size: 3.6 }); fx.burst(c.x, c.y, { n: 16, colors: GOLDS, speed: 300, life: .9, kind: "star", size: 9, gravity: 200 }); fx.ring(c.x, c.y, "#ffc93c", 220, 12); flash("gold"); shake(); glow("fx-gold", 2400); }
  if (tier === 6) { fx.burst(c.x, c.y, { n: 130, colors: RAINBOW, speed: 760, life: 1.2, size: 4 }); fx.burst(c.x, c.y, { n: 26, colors: RAINBOW, speed: 340, life: 1.1, kind: "star", size: 11, gravity: 160 }); fx.ring(c.x, c.y, "#fff", 300, 14); fx.ring(c.x, c.y, "#9a6bff", 200, 10); flash("rainbow"); shake(true); glow("fx-rainbow", 3300); fx.rain(RAINBOW, 90); }
}
async function reviveSeq(i, gain) {
  const win = $("reels").children[i].querySelector(".win");
  await wait(520); win.classList.add("dying"); Sound.yokoku(3); await wait(560);
  Sound.cut(); retrigger($("ovCrt"), "on"); await wait(1350);
  $("ovCrt").classList.remove("on"); win.classList.remove("dying");
  flash("rainbow", true); Sound.boom(6); shake("xl"); edge(6); glow("fx-rainbow", 4300);
  win.querySelector(".strip").innerHTML = randomCell() + cellHTML(6, gain, true) + randomCell(); win.dataset.t = 6; retrigger(win, "land");
  S.stats[i] = clamp(S.stats[i] + gain, 0, MAX_STATS[i]); paintReel(i, true); setTimeout(() => Sound.gradeUp(i), 300);
  const c = at(win);
  fx.burst(c.x, c.y, { n: 240, colors: RAINBOW, speed: 1150, life: 1.5, size: 4.4, gravity: 520 });
  fx.burst(c.x, c.y, { n: 60, colors: ["#fff", "#fff7c9"], speed: 1500, life: .7, size: 3, gravity: 0 });
  fx.burst(c.x, c.y, { n: 40, colors: RAINBOW, speed: 420, life: 1.4, kind: "star", size: 12, gravity: 140 });
  fx.ring(c.x, c.y, "#fff", 520, 22); setTimeout(() => fx.ring(c.x, c.y, RAINBOW[0], 420, 16), 110); setTimeout(() => fx.ring(c.x, c.y, RAINBOW[1], 320, 12), 230);
  fx.rain(RAINBOW, 150); word("大逆転", `${names[i]} +${gain}`, 6, true); await wait(2300);
}
function statChance() {
  const [k, b, m, d, s] = S.stats;
  return clamp(.28 + k * .0042 + b * .0013 + m * .0012 - d * .0016 - s * .0014, .08, .92);
}
function researchChance() {
  const [k, b, m, d, s] = S.stats;
  return clamp(.12 + k * .0044 + b * .0013 + m * .0015 - d * .0017 - s * .0012, .08, .78);
}
function careerChance() {
  // 経験値と隠し評価が高いほど、国家試験後の研究職ルートに入りやすい。
  const exp = experience(), rating = progressRating();
  return clamp(.05 + (exp - 150) * .0002 + (rating - 100) * .0003, .01, .22);
}
function promotionChance(stage) {
  const [k, b, m, d, s] = S.stats;
  // Together these steps succeed about 6% of the time; with a ~5% route entry,
  // department-head endings land near 0.3% overall.
  const stageBase = [.55, .34, .32][stage] ?? .32;
  return clamp(stageBase + (k - 45) * .0008 + (b - 35) * .00025 + (m - 35) * .00035 - (d - 8) * .0002 - (s - 8) * .0002, .12, .72);
}
function experience() { return Math.round(S.stats.reduce((sum, value) => sum + value, 0)); }
// 正の能力から酒癖・性欲を差し引いた内部評価値。GPAと国家試験後ルートに使う。
function progressRating() { return S.stats[0] + S.stats[1] + S.stats[2] - S.stats[3] - S.stats[4]; }
function gpa() {
  // 30段階(1.0〜4.0)。内部評価35を平均点としてGPA 2.0付近が最頻になる。
  const center = clamp(2 + (progressRating() - 35) / 70, 1.05, 3.15);
  const grades = Array.from({ length: 30 }, (_, i) => 1 + 3 * i / 29);
  const weights = grades.map(value => Math.exp(-0.5 * ((value - center) / .34) ** 2));
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < grades.length; i++) { roll -= weights[i]; if (roll <= 0) return grades[i]; }
  return grades.at(-1);
}
function gpaLabel(value) { return value >= 3.5 ? "最優秀評価" : value >= 3 ? "優秀評価" : value >= 2 ? "標準評価" : "基礎強化"; }
function currentTerm() {
  if (S.spins < 12) return `大学${Math.floor(S.spins / 2) + 1}年・${S.spins % 2 === 0 ? "前期" : "後期"}`;
  return `社会人${S.spins - 11}年目`;
}
function statusMessage() {
  const [knowledge, stamina, money, drinking, desire] = S.stats;
  if (drinking >= 18 && desire >= 18) return "酒癖と性欲が上昇中。どちらも進級と試験に響く。";
  if (drinking >= 18) return "酒癖が試験の足を引っ張りそう。今期は節度を。";
  if (desire >= 18) return "気の緩みは禁物。性欲の上昇は試験に響く。";
  if (knowledge < 25) return "知力が不足気味。授業と復習で試験に備えよう。";
  if (stamina < 25) return "体力が不足気味。実務試験に向けて整えよう。";
  if (money < 20) return "お金に余裕がない。無理のない学生生活を。";
  return "富大薬学部での学びが、薬剤部部長への道をひらく。";
}
function renderStats(rebuild = true) {
  $("experienceValue").textContent = experience();
  $("experienceLabel").textContent = `能力の合計値`;
  $("gpaValue").textContent = `GPA ${S.gpa.toFixed(2)}`;
  $("gpaLabel").textContent = gpaLabel(S.gpa);
  $("spinCount").textContent = S.spins;
  $("semesterLabel").textContent = currentTerm();
  $("trackLabel").textContent = S.spins < 12 ? "PHARMACY SCHOOL" : `CAREER · ${S.careerRank || "薬剤師"}`;
  $("labBadge").textContent = S.lab === "white" ? "✦ ホワイト研究室" : S.lab === "normal" ? "ノーマル研究室" : "一般課程";
  $("spinButtonLabel").textContent = "回す";
  $("rushBadge").hidden = S.rushTurns <= 0;
  $("slotShell").classList.toggle("rush", S.rushTurns > 0);
  $("app").dataset.rush = S.rushTurns > 0 ? "1" : "0";
  if (!$("rail").children.length) buildRail();
  paintRail();
  if (rebuild) $("reels").innerHTML = names.map((name, i) => {
    const tier = S.lastTiers?.[i] ?? 1, gain = S.lastTiers ? (S.lastGains?.[i] ?? 0) : -1, valueTier = statTier(S.stats[i], i);
    const apt = i === S.good ? "得意" : i === S.bad ? "苦手" : risk.has(i) ? "RISK" : "GROW";
    const marks = tier >= 5 ? ` ${tier === 6 ? "rainbow" : "gold"}` : "";
    return `<div class="reel${risk.has(i) ? " risk" : ""}${i === S.good ? " aptitude-good" : ""}${i === S.bad ? " aptitude-bad" : ""}${marks}" data-reel="${i}" data-tier="${valueTier}">
      <div class="rhead"><span class="rname">${icons[i]} ${name}</span><span class="pl-main"><strong class="val">${Math.round(S.stats[i])}</strong></span></div>
      <div class="win" data-t="${tier}"><div class="strip">${randomCell()}${cellHTML(tier, gain, true)}${randomCell()}</div><i class="win-ring"></i></div>
      <div class="gauge"><i style="width:${clamp(S.stats[i] / MAX_STATS[i] * 100, 0, 100)}%;background:${gradeColors[valueTier]}"></i></div><div class="rfoot"><span class="aptitude">${apt}</span><span>${risk.has(i) ? "RISK" : "GROW"}</span></div>
    </div>`;
  }).join("");
  $("spinBtn").disabled = busy || S.finished || S.spins >= 15;
}
function begin() {
  const inputName = $("playerName").value.trim();
  const good = rand(0, 4), bad = (good + rand(1, 4)) % 5;
  S = { name: inputName || `${firstNames[rand(0, firstNames.length - 1)]}さん`, stats: [rand(10, 18), rand(10, 18), rand(7, 14), rand(1, 3), rand(1, 3)], gpa: 2, spins: 0, rushTurns: 0, lab: null, career: false, careerRank: null, careerStage: 0, good, bad, history: [], lastGain: 0, rushRevived: false, lastTiers: null, lastGains: null, finished: false };
  const app = $("app"), shell = $("slotShell");
  clearTimeout(glowTimer); fx.clear(); clearOverlays();
  app.classList.remove("fx-gold", "fx-rainbow", "big-hit", "shake", "shake-l", "shake-xl");
  app.dataset.rush = "0"; shell.classList.remove("rush"); delete shell.dataset.edge;
  shell.getAnimations().forEach(animation => animation.cancel());
  $("studentName").textContent = S.name;
  $("startScreen").hidden = true; $("startScreen").classList.remove("active");
  $("gameScreen").hidden = false; $("gameScreen").classList.add("active");
  Sound.init(); Sound.start(); renderStats(); setMarquee(statusMessage(), "info"); showToast("富大薬学部へようこそ");
  busy = true; renderStats(false); void runResearchSequence();
}
function drawTier(index) {
  const baseValue = S.stats[index];
  let mult = 1 + (S.stats[0] - 40) * .002 + (S.stats[1] - 40) * .001 + (S.stats[2] - 40) * .001 - (S.stats[3] - 12) * .001 - (S.stats[4] - 12) * .0007;
  if (S.rushTurns > 0) mult *= 1.6;
  if (S.lab === "white") mult *= 1.3;
  if (index === S.good) mult *= 1.25;
  if (index === S.bad) mult *= .8;
  if (index === 0 && baseValue < 70) mult *= 1.12;
  if (index === 2 && baseValue < 70) mult *= 1.08;
  if (baseValue >= 85) mult *= .6; else if (baseValue >= 70) mult *= .8;
  const ws = weights.map((w, t) => w * Math.pow(clamp(mult, .55, 2.5), t));
  const sum = ws.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let t = 0; t < ws.length; t++) { r -= ws[t]; if (r <= 0) return t; }
  return 0;
}
function checkGate() {
  if (S.spins === 4) return "year2";
  if (S.spins === 8) return "year4";
  if (S.spins === 12) return "national";
  return null;
}
const researchSetsBeforeFirstReach = [[1, 4, 7], [5, 2, 6], [3, 7, 1], [6, 2, 4], [2, 5, 7]];
const researchSetsAfterFirstReach = [[1, 6, 3], [7, 2, 5], [3, 5, 6], [2, 7, 4]];
const researchLabels = ["1研", "2研", "3研", "延期"];
function paintResearchNumber(reelIndex, number) {
  const reel = $("rsReels").children[reelIndex];
  const image = reel.querySelector("img"), digit = reel.querySelector("b");
  image.src = `assets/reel-num-${number}.jpg`;
  image.alt = `数字${number}の絵柄`;
  digit.textContent = number;
  reel.dataset.number = number;
}
async function researchShowcaseSpin(values, reach = false) {
  const reels = [...$("rsReels").children];
  $("rsCall").hidden = true; $("rsMiss").hidden = true;
  reels.forEach(reel => { reel.classList.remove("stopped"); reel.classList.add("spinning"); });
  Sound.spinStart(false);
  const animation = setInterval(() => reels.forEach((_, i) => paintResearchNumber(i, rand(1, 7))), 85);
  await wait(reach ? 760 : 570);
  clearInterval(animation);
  for (let i = 0; i < reels.length; i++) {
    paintResearchNumber(i, values[i]);
    reels[i].classList.remove("spinning"); reels[i].classList.add("stopped");
    Sound.stop(reach && i < 2 ? 4 : 2, i);
    await wait(reach && i < 2 ? 240 : 155);
    if (reach && i === 1) {
      $("rsCall").hidden = false;
      $("rsMessage").textContent = "リーチ！";
      Sound.reachStart(false); await wait(920); Sound.reachStop();
    }
  }
  Sound.spinStop(); Sound.reachStop();
  if (reach) {
    $("rsCall").hidden = true; $("rsMiss").hidden = false;
    $("rsMessage").textContent = "あと一つが届かない…";
    Sound.lose(); await wait(680); $("rsMiss").hidden = true;
  } else await wait(145);
}
function paintResearchRoulette(index) {
  $("rsPrev").textContent = researchLabels[(index + researchLabels.length - 1) % researchLabels.length];
  $("rsCurrent").textContent = researchLabels[index];
  $("rsNext").textContent = researchLabels[(index + 1) % researchLabels.length];
}
async function runResearchSequence() {
  const overlay = $("researchSequence"), goldCutin = $("rsGoldCutin"), revival = $("rsRevival"), bigSlot = $("rsBigSlot");
  overlay.hidden = false;
  let heartbeat = 0;
  try {
    $("rsKicker").textContent = "研究室配属・運命の演出";
    $("rsMessage").textContent = "1〜7の数字が回り出す…";
    for (let i = 0; i < researchSetsBeforeFirstReach.length; i++) {
      $("rsKicker").textContent = `通常回転 ${i + 1} / 5`;
      $("rsMessage").textContent = "まだ数字は揃わない…";
      await researchShowcaseSpin(researchSetsBeforeFirstReach[i]);
    }
    $("rsKicker").textContent = "6回目";
    $("rsMessage").textContent = "二つの数字が揃うか…";
    await researchShowcaseSpin([4, 4, 1], true);
    for (let i = 0; i < researchSetsAfterFirstReach.length; i++) {
      $("rsKicker").textContent = `再挑戦 ${i + 1} / 4`;
      $("rsMessage").textContent = "リールが再び回り出す…";
      await researchShowcaseSpin(researchSetsAfterFirstReach[i]);
    }
    $("rsKicker").textContent = "金カットイン";
    $("rsMessage").textContent = "真面目にやってるか？";
    goldCutin.hidden = false; Sound.cutIn(); await wait(1350); goldCutin.hidden = true;
    $("rsKicker").textContent = "もう一度のリーチ";
    $("rsMessage").textContent = "二つ揃って、再びリーチ！";
    await researchShowcaseSpin([6, 6, 2], true);
    Sound.cut(); $("rsBlackout").hidden = false; await wait(760);
    $("rsBlackout").hidden = true; revival.hidden = false;
    $("rsStopLabel").hidden = true; bigSlot.classList.add("rolling");
    $("rsMessage").textContent = "復活！心音が高まる…";
    Sound.drum(); heartbeat = setInterval(() => Sound.drum(), 680);
    let cursor = 0, delay = 35;
    paintResearchRoulette(cursor);
    for (let step = 0; step < 26; step++) {
      cursor = (cursor + 1) % researchLabels.length;
      paintResearchRoulette(cursor); Sound.cupTick();
      await wait(delay); delay += 9.5;
    }
    cursor = 2; paintResearchRoulette(cursor);
    bigSlot.classList.remove("rolling"); bigSlot.classList.add("locked");
    $("rsStopLabel").hidden = false; Sound.stop(6, 0); Sound.boom(6);
    await wait(1000);
    $("rsVerdict").hidden = false; Sound.word();
    await wait(2600);
  } finally {
    clearInterval(heartbeat); Sound.spinStop(); Sound.reachStop();
    overlay.hidden = true; revival.hidden = true; goldCutin.hidden = true;
    $("rsBlackout").hidden = true; $("rsCall").hidden = true; $("rsMiss").hidden = true; $("rsVerdict").hidden = true;
    bigSlot.classList.remove("rolling", "locked");
    busy = false; renderStats(false);
    setMarquee("研究室の物語が始まる。今期を回そう。", "info");
  }
}
async function spin() {
  if (busy || !S || S.finished || S.spins >= 15) return;
  fastForward = false; busy = true; renderStats(false); Sound.init(); Sound.press(); clearOverlays(); delete $("slotShell").dataset.edge;
  let rushJustStarted = false;
  // Original slot has talent/year dependent rates and a 60% continuation chance (max 4 turns).
  // Use its average college/career entry-rate scale for this 2-semester career model.
  const rushChance = S.spins < 12 ? .038 : .055;
  if (S.rushTurns === 0 && Math.random() < rushChance) { S.rushTurns = 1; rushJustStarted = true; Sound.rushIn(); }
  const rushThisSpin = S.rushTurns > 0;
  let tiers = names.map((_, i) => drawTier(i));
  let bestTier = Math.max(...tiers);
  const freeze = Math.random() < .00008;
  let revive = !freeze && Math.random() < .33 ? tiers.indexOf(6) : -1;
  let gains = tiers.map((tier, i) => {
    const [lo, hi] = ranges[tier]; let boost = rushThisSpin ? 1.6 : 1;
    if (S.lab === "white") boost *= 1.3;
    if (risk.has(i) && S.lab === "white") boost *= 1.12;
    const riskScale = risk.has(i) ? RISK_GROWTH : 1;
    return Math.min(MAX_STATS[i] - S.stats[i], Math.round(rand(lo, hi) * boost * riskScale));
  });
  if (freeze) { tiers = names.map(() => 6); gains = S.stats.map((v, i) => Math.min(MAX_STATS[i] - v, risk.has(i) ? 8 : 15)); bestTier = 6; revive = -1; }
  const shown = tiers.slice(); if (revive >= 0) shown[revive] = 0;
  if (bestTier >= 2) $("slotShell").dataset.edge = bestTier;
  if (rushJustStarted) {
    $("slotShell").classList.add("rush"); $("rushBadge").hidden = false; $("app").dataset.rush = "1"; setMarquee("徹夜RUSH突入！ 金と虹の確率が上昇", "rush");
    word("徹夜\nRUSH", "金と虹が出やすくなる", 6, true); flash("rainbow"); shake(true); fx.rain(RAINBOW, 120); await wait(1700);
  } else if (rushThisSpin) {
    setMarquee("徹夜RUSH 継続中", "rush"); word("継続", "成長ボーナス継続", 6); flash("rainbow"); Sound.rushKeep(); await wait(1000);
  } else setMarquee(statusMessage(), "info");
  for (let i = 0; i < names.length; i++) startSpin(i);
  Sound.spinStart(false);
  if (freeze) {
    Sound.cut(); $("ovBlack").classList.add("on");
    document.querySelectorAll(".win.spinning .strip").forEach(strip => { strip.style.animationPlayState = "paused"; });
    await wait(1700); $("ovBlack").classList.remove("on");
    flash("rainbow", true); Sound.boom(6); word("全能力覚醒", "5つの能力が一斉に成長", 6, true); shake("xl"); glow("fx-rainbow", 4500); fx.rain(RAINBOW, 170);
    for (let i = 0; i < names.length; i++) stopReel(i, 6, gains[i], true);
    await wait(2400);
  } else {
    // 元ゲームの予告抽選。表示上の最高役(bestShown)ごとに予告段階を決める。
    const bestShown = Math.max(...shown);
    const noticeRoll = Math.random();
    let hint = 0;
    if (bestShown === 6) hint = 6;
    else if (bestShown === 5) hint = noticeRoll < .75 ? 5 : noticeRoll < .88 ? 4 : 0;
    else if (bestShown === 4) hint = noticeRoll < .50 ? 4 : noticeRoll < .70 ? 3 : 0;
    else if (bestShown === 3) hint = noticeRoll < .30 ? 3 : noticeRoll < .45 ? 2 : 0;
    else hint = noticeRoll < .04 ? 4 : noticeRoll < .12 ? 2 : 0;
    if (hint) {
      Sound.yokoku(hint);
      if (hint === 6) glow("fx-rainbow", 3000);
      // 元ゲーム最新版のカットイン抽選: 虹は確定、金は60%、赤は35%。
      const showCut = hint === 6 || (hint === 5 && Math.random() < .60) || (hint === 4 && Math.random() < .35);
      if (showCut) { cutIn(hint); await wait(1050); }
      else await wait(hint >= 4 ? 520 : 260);
    }
    await wait(420);
    const order = [...names.keys()].filter(i => shown[i] < 5).concat([...names.keys()].filter(i => shown[i] >= 5));
    for (const i of order) {
      const tier = shown[i];
      if (tier >= 5) {
        Sound.spinStop(); const win = $("reels").children[i].querySelector(".win"); win.classList.add("slow", "reach");
        Sound.reachStart(tier === 6); await wait(tier === 6 ? 1250 : 950); Sound.reachStop();
      }
      stopReel(i, tier, i === revive ? 0 : gains[i]);
      if (tier === 6) { word("覚醒", `${names[i]} +${gains[i]}`, 6); await wait(1500); }
      else if (tier === 5) await wait(700);
      else await wait(tier === 4 ? 230 : 135);
    }
    Sound.spinStop(); Sound.reachStop();
    if (revive >= 0) await reviveSeq(revive, gains[revive]);
    else if (tiers.every(t => t >= 4)) {
      word("全開花", "すべての能力が大きく伸びた", 5, true); flash("gold"); shake(true); glow("fx-gold", 3000); fx.rain(GOLDS, 120); Sound.gold(); await wait(1600);
    }
  }
  if (bestTier === 6) { Sound.rainbow(); emblemBurst(); }
  else if (bestTier === 5) { Sound.gold(); const c = at($("slotShell")); fx.ring(c.x, c.y, "#ffe394", 270, 15); }
  if (rushThisSpin) {
    if (S.rushTurns < 4 && Math.random() < .6) {
      S.rushTurns++;
      setMarquee("徹夜RUSH継続！", "rush");
    } else {
      S.rushTurns = 0; Sound.rushEnd(); $("slotShell").classList.remove("rush"); setMarquee("徹夜RUSH終了", "info"); await wait(500);
      // RUSH終了後に3%で復活。復活時は新しいRUSHとして最大4回の継続判定を始める。
      if (Math.random() < .03) {
        S.rushTurns = 1; S.rushRevived = true;
        setMarquee("終わらない夜… 徹夜RUSH復活！", "rush");
        Sound.rushIn(); flash("rainbow", true); shake(true); glow("fx-rainbow", 2200); fx.rain(RAINBOW, 70);
        word("徹夜RUSH\n復活", "まだ終わらない", 6, true); await wait(1450);
      }
    }
  }
  S.spins++;
  S.gpa = gpa();
  const sum = gains.reduce((a, b) => a + b, 0);
  S.lastGain = sum; S.lastTiers = tiers; S.lastGains = gains; S.history.push({ tier: bestTier, rush: rushThisSpin });
  setMarquee(bestTier === 6 ? "虹の大当たり！ 薬学人生が大きく動いた。" : bestTier === 5 ? "金の大当たり！ 大きな成長を獲得。" : `今期の成長 +${sum}。次の目標へ。`, bestTier >= 5 ? "rush" : "info");
  Sound.step(bestTier); renderStats(false); await wait(420);
  const gate = checkGate();
  if (gate) { busy = false; startGate(gate); return; }
  if (S.career && S.spins > 12) { await socialPromotion(); if (S.finished) { busy = false; return; } }
  if (S.spins === 15 && !S.finished) { endCareer(S.careerRank || "薬剤師", "3年間のキャリアルートを走りきった。"); busy = false; return; }
  busy = false; renderStats(false);
}
function gateLabel(gate) { return gate === "year2" ? "2年次・進級試験" : gate === "year4" ? "4年次・進級試験" : "6年次・薬剤師国家試験"; }
function chanceForSubject(i) {
  const [k, b, m, d, s] = S.stats;
  const riskShift = i === 6 ? -.004 * d - .002 * s : -.0016 * d - .0014 * s;
  const bodyShift = i === 6 ? .0025 * b : .0011 * b;
  const moneyShift = [0, 3, 5].includes(i) ? .0018 * m : .001 * m;
  const labShift = S.lab === "white" ? .025 : 0;
  const nationalPenalty = examRun?.gate === "national" ? -.08 : 0;
  return clamp(.60 + .0042 * k + bodyShift + moneyShift + riskShift + subjectOffset[i] + labShift + nationalPenalty, .15, .97);
}
function effectivePassChance(i) {
  const p = chanceForSubject(i);
  return p + (1 - p) * .09;
}
function startGate(gate) {
  examRun = { gate, index: 0, results: [] };
  fastForward = false;
  busy = true;
  const national = gate === "national";
  $("examOverlay").hidden = !national;
  Sound.init();
  if (national) { Sound.drum(); void runExamSequence(); }
  else void runBatchGate();
}
function drawExamResult(i) {
  const p = chanceForSubject(i);
  let passed = Math.random() < p, comeback = false;
  if (examRun?.gate !== "national" && !passed && Math.random() < .09) { comeback = true; passed = true; }
  const reward = passed ? (comeback ? rand(2, 4) : rand(1, 3)) : 0;
  if (reward) S.stats[0] = clamp(S.stats[0] + reward, 0, MAX_STATS[0]);
  return { subject: subjects[i], passed, comeback, reward };
}
function showExam() {
  const i = examRun.index, card = $("examCard");
  card.className = "exam-card";
  $("examGate").textContent = gateLabel(examRun.gate);
  $("examIndex").textContent = `${String(i + 1).padStart(2, "0")} / 07`;
  $("examSubject").textContent = subjects[i];
  const chance = examRun.gate === "national" ? chanceForSubject(i) : effectivePassChance(i);
  $("examChance").textContent = `${Math.round(chance * 100)}%`;
  $("examOutcome").textContent = "";
  $("examHint").textContent = "能力と運が、今日の結果を決める。";
  $("examAutoStatus").textContent = "採点しています…";
}
async function revealExam() {
  const i = examRun.index, card = $("examCard"), p = chanceForSubject(i);
  card.classList.add("cracking"); Sound.yokoku(5); Sound.drum(); Sound.spinStart(true);
  await wait(Math.random() < .22 ? 3100 : 2200); Sound.spinStop();
  const result = drawExamResult(i);
  let { passed, comeback } = result;
  if (comeback) {
    card.classList.remove("cracking"); card.classList.add("fail");
    $("examOutcome").textContent = "不可"; $("examHint").textContent = "まだ終わらない……成績開示。";
    Sound.lose(); await wait(850);
    card.classList.remove("fail"); card.classList.add("comeback");
    Sound.cutIn(); await wait(620); Sound.rainbow(); Sound.role(true); emblemBurst();
    $("examOutcome").textContent = "突破"; $("examHint").textContent = "得点上昇！ 採点が見直され、突破へ逆転。";
    passed = true;
  } else if (passed) {
    card.classList.remove("cracking"); card.classList.add("shattered", "pass");
    $("examOutcome").textContent = "突破"; $("examHint").textContent = "壁を打ち破った。科目ボーナスを獲得。";
    Sound.boom(4); Sound.role(true); flash("gold"); shake();
    const rect = card.getBoundingClientRect(), appRect = $("app").getBoundingClientRect();
    pop(rect.left - appRect.left + rect.width / 2, rect.top - appRect.top + rect.height / 2, 5);
  } else {
    card.classList.remove("cracking"); card.classList.add("fail");
    $("examOutcome").textContent = "不可"; $("examHint").textContent = examRun.gate === "national" ? "国家試験はここで終了。" : "次の科目へ判定が続く。";
    Sound.lose();
  }
  examRun.results.push(result);
  $("examAutoStatus").textContent = examRun.gate === "national" && !passed ? "不可が確定。試験終了…" : "判定を表示しました。自動で次へ進みます…";
  await wait(examRun.gate === "national" && !passed ? 2300 : comeback ? 900 : 760);
  return result;
}
async function runBatchGate() {
  for (let i = 0; i < subjects.length; i++) {
    examRun.index = i;
    examRun.results.push(drawExamResult(i));
    await wait(90);
  }
  await closeGate();
}
async function runExamSequence() {
  for (examRun.index = 0; examRun.index < subjects.length; examRun.index++) {
    showExam(); await wait(400);
    const result = await revealExam();
    if (!result.passed) {
      $("examOverlay").hidden = true;
      endCareer("国家試験で足止め", `${result.subject}で不可。国家試験は1科目でも不可が出た時点で終了。`);
      return;
    }
  }
  await closeGate();
}
function waitForSummaryNext() {
  const button = $("summaryNext");
  return new Promise(resolve => button.addEventListener("click", resolve, { once: true }));
}
async function closeGate() {
  const passed = examRun.results.filter(r => r.passed).length;
  $("examOverlay").hidden = true;
  $("summaryOverlay").hidden = false;
  const isNational = examRun.gate === "national";
  $("summaryKicker").textContent = isNational ? "NATIONAL EXAM" : "SEMESTER GATE";
  $("summaryTitle").textContent = isNational ? "国家試験 結果発表" : "進級試験 結果発表";
  $("summaryLine").textContent = `${passed} / 7 科目突破${isNational ? "。国家試験を全科目突破。" : passed >= 4 ? "。次のステージへ進める。" : "。4科目に届かなかった。"}`;
  $("subjectList").innerHTML = examRun.results.map((r, i) => `<li class="${r.passed ? "pass" : "fail"} batch-pending"><span class="subject-name"><span class="mini-seal">${r.passed ? "✣" : "·"}</span>${r.subject}</span><b>${r.passed ? "突破" : "不可"}${r.comeback ? " ✦" : ""}</b></li>`).join("");
  const bonus = examRun.results.reduce((a, r) => a + r.reward, 0);
  $("summaryBonus").textContent = bonus ? `科目ボーナス　知力 +${bonus}` : "今回の科目ボーナスはなし";
  const canContinue = isNational ? passed === 7 : passed >= 4;
  const next = $("summaryNext"); next.hidden = true;
  next.querySelector("span").textContent = canContinue ? "次へ" : "結果を見る";
  if (isNational) {
    Sound.yokoku(6); await wait(240); Sound.rainbow(); word("合格", "薬剤師国家試験 全科目突破", 6, true); emblemBurst(); await wait(1900);
  } else Sound.call();
  const rows = [...$("subjectList").children];
  for (let i = 0; i < rows.length; i++) {
    $("summaryAutoStatus").textContent = `${i + 1} / ${rows.length} 科目を発表中…`;
    await wait(isNational ? 640 : 620);
    rows[i].classList.remove("batch-pending"); rows[i].classList.add("batch-reveal");
    examRun.results[i].passed ? Sound.role(true) : Sound.lose();
  }
  $("summaryAutoStatus").textContent = canContinue ? "すべての結果が出ました。次へ進めます。" : "今回はここで終了です。結果を確認してください。";
  next.hidden = false;
  await waitForSummaryNext();
  next.hidden = true; $("summaryOverlay").hidden = true;
  if (!canContinue) { endCareer(isNational ? "国家試験で足止め" : "進級試験で足止め", "科目の壁を越えきれず、今回はここで終了。次の挑戦で巻き返そう。"); return; }
  if (examRun.gate === "year2") await showLabAssignment();
  else if (examRun.gate === "national") await decideCareer();
  else { showToast("進級決定！ 次の学年へ"); await wait(500); }
  busy = false; renderStats();
}
async function showLabAssignment() {
  const p = researchChance(), white = Math.random() < p;
  S.lab = white ? "white" : "normal";
  renderStats();
  if (!white) { await wait(450); return; }
  $("choiceOverlay").hidden = false;
  $("choiceKicker").textContent = "LABORATORY ASSIGNMENT";
  $("choiceTitle").textContent = "ホワイト研究室へ配属";
  $("choiceCopy").textContent = `現在のステータスから配属先を判定。ホワイト研究室の目安 ${Math.round(p * 100)}%。`;
  const card = $("choiceCard"); card.className = "choice-card white";
  card.innerHTML = `<b>✦ ホワイト研究室 ✦</b><span>研究も生活も、すべてが濃くなる環境。<br>良い能力が伸びやすく、酒癖・性欲も上がりやすい。ハイリスク・ハイリターン。</span>`;
  Sound.forkIn(); emblemBurst();
  $("choiceAutoStatus").textContent = "配属が決定。次の学期へ進みます…";
  await wait(2100); $("choiceOverlay").hidden = true;
}
async function decideCareer() {
  const p = careerChance(), opens = Math.random() < p;
  if (!opens) { endCareer("薬剤師として卒業", "国家試験を突破。薬剤師としての道へ。学び続けた6年間が、これからの仕事を支える。"); return; }
  S.career = true; S.careerRank = "助教授"; S.spins = 12;
  $("choiceOverlay").hidden = false;
  $("choiceKicker").textContent = "CAREER PATH UNLOCKED";
  $("choiceTitle").textContent = "研究職ルートへ";
  $("choiceCopy").textContent = `国家試験後の能力で追加ルートが開いた。進出期待度 ${Math.round(p * 100)}%。`;
  const card = $("choiceCard"); card.className = "choice-card white";
  card.innerHTML = `<b>助教授からスタート</b><span>社会人3年間、能力と運で昇進を目指す。<br>助教授 → 准教授 → 教授 → 薬剤部部長</span>`;
  Sound.forkIn(); emblemBurst();
  $("choiceAutoStatus").textContent = "研究職ルートへ進みます…";
  await wait(1900); $("choiceOverlay").hidden = true; renderStats();
}
async function socialPromotion() {
  const stage = S.spins - 13;
  const p = promotionChance(stage);
  await wait(360);
  const next = ["准教授", "教授", "薬剤部部長"][stage];
  if (Math.random() < p) {
    S.careerRank = next; Sound.rainbow(); Sound.call(); emblemBurst();
    showToast(`${next}へ昇進！`);
    if (next === "薬剤部部長") { endCareer(next, "教授からさらに一歩。薬剤部部長として、薬剤師人生のゴールへ到達！"); return; }
    await wait(420);
    const card = $("choiceCard"); card.className = "choice-card white";
    $("choiceOverlay").hidden = false;
    $("choiceKicker").textContent = "PROMOTION RECORD";
    $("choiceTitle").textContent = "昇進決定";
    $("choiceCopy").textContent = `昇進確率 ${Math.round(p * 100)}%。社会人${S.spins - 12}年目の記録。`;
    card.innerHTML = `<b>✦ ${next} ✦</b><span>次のキャリアステップへ。<br>昇進するほど、求められる力も大きくなる。</span>`;
    $("choiceAutoStatus").textContent = "社会人の次の年へ進みます…";
    await wait(1450); $("choiceOverlay").hidden = true;
  } else {
    Sound.lose(); endCareer(S.careerRank, `昇進確率 ${Math.round(p * 100)}%の壁に届かなかった。それでも${S.careerRank}まで歩んだキャリアは、立派なゴール。`);
  }
}
function endCareer(title, copy) {
  if (!S || S.finished) return;
  S.finished = true; busy = false; Sound.stopAll();
  $("gameScreen").hidden = true; $("gameScreen").classList.remove("active");
  $("resultScreen").hidden = false; $("resultScreen").classList.add("active");
  $("endTitle").textContent = title; $("endCopy").textContent = copy;
  $("careerCard").innerHTML = `<span class="micro">${S.name} · ${S.spins} SPINS</span><br>${title}`;
  $("finalStats").innerHTML = names.map((n, i) => `<div><small>${n}</small><b>${Math.round(S.stats[i])}</b></div>`).join("");
  $("endMark").textContent = title === "薬剤部部長" ? "✣" : title.includes("足止め") ? "…" : "Rx";
  if (!title.includes("足止め")) { Sound.retire(); if (title === "薬剤部部長") emblemBurst(); }
}
function onSound() { Sound.init(); const muted = Sound.toggle(); $("soundBtn").innerHTML = muted ? "♫ <span>音 OFF</span>" : "♫ <span>音 ON</span>"; }

$("startBtn").addEventListener("click", begin);
$("spinBtn").addEventListener("click", spin);
$("gameScreen").addEventListener("pointerdown", event => {
  if (event.target.closest("button, input, a")) return;
  fastForwardNow();
});
$("examOverlay").addEventListener("pointerdown", fastForwardNow);
$("summaryOverlay").addEventListener("pointerdown", event => {
  if (event.target.closest("#summaryNext")) return;
  fastForwardNow();
});
$("soundBtn").addEventListener("click", onSound);
$("restartBtn").addEventListener("click", () => { Sound.stopAll(); $("resultScreen").hidden = true; $("resultScreen").classList.remove("active"); $("startScreen").hidden = false; $("startScreen").classList.add("active"); $("playerName").value = ""; });
$("startBtn").addEventListener("pointerdown", () => Sound.init(), { once: true });
$("spinBtn").addEventListener("pointerdown", () => Sound.init(), { once: true });
window.addEventListener("resize", () => fx.resize());

