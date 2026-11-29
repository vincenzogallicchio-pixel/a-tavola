import {
  PEOPLE, PORTIONS, BREAKFAST, WEEK, STATUSES, EVENTS, TIPS, RULES, SHOPPING,
  KCAL, KCAL_EXTRA, KCAL_FREE, KCAL_EVENT, MENSA, BALANCE, ALT_DINNERS,
} from "./data.js";
import * as S from "./store.js";

const $app = document.getElementById("app");
const $tabbar = document.getElementById("tabbar");
let tab = "oggi";
let confirmReset = false;
let dayOffset = 0;      // 0 = oggi, -1 = ieri…
let editing = null;     // pasto di cui si sta scrivendo la nota

// ---------- utilità ----------
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nf = (n, d = 0) => n.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d });
const today = () => new Date();
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const viewDate = () => addDays(today(), dayOffset);
const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
function weekDays(ref = today()) {
  const m = mondayOf(ref);
  return Array.from({ length: 7 }, (_, i) => addDays(m, i));
}
const MEALS = ["colazione", "pranzo", "cena"];
const MEAL_LABEL = { colazione: "Colazione", pranzo: "Pranzo", cena: "Cena" };
const MEAL_ICON = { colazione: "☕", pranzo: "🍝", cena: "🍽️" };
const getMeal = (ds, person, meal) => S.state.meals[S.mealKey(ds, person, meal)];

function primoChip(primo, p) {
  switch (primo) {
    case "pasta": return `Pasta integrale ${p.pasta}`;
    case "pane": return `Pane integrale ${p.pane}`;
    case "legumi": return `Legumi ${p.legumi} (secchi)`;
    case "patata": return `Purè: ${p.patata}`;
    case "nessuno": return "Oggi senza primo";
    default: return null;
  }
}

// ---------- calorie (stima) ----------
function mealKcal(person, meal, entry) {
  if (!entry?.status) return null;
  const base = KCAL[person][meal];
  if (entry.status === "ok") return base;
  if (entry.status === "meh") return base + KCAL_EXTRA[person];
  if (entry.status === "free") return KCAL_FREE[person];
  const ev = KCAL_EVENT[entry.event];
  if (!ev) return base + KCAL_EXTRA[person];
  return ev.add ? base + ev[person] : ev[person];
}
function dayKcal(ds, person) {
  let tot = 0, n = 0;
  MEALS.forEach((m) => { const k = mealKcal(person, m, getMeal(ds, person, m)); if (k != null) { tot += k; n++; } });
  return { tot, n };
}

// ---------- settimana ----------
function dayClass(ds, person) {
  const st = MEALS.map((m) => getMeal(ds, person, m)?.status).filter(Boolean);
  if (!st.length) return "";
  if (st.includes("free")) return "free";
  const ok = st.filter((s) => s === "ok").length;
  if (ok === st.length) return "ok";
  if (ok > 0) return "part";
  return "meh";
}
function weekStats(person) {
  const t = iso(today());
  let rec = 0, ok = 0, free = false;
  weekDays().forEach((d) => {
    const ds = iso(d);
    if (ds > t) return;
    MEALS.forEach((m) => {
      const s = getMeal(ds, person, m)?.status;
      if (!s) return;
      rec++;
      if (s === "ok") ok++;
      if (s === "free") free = true;
    });
  });
  return { rec, ok, free };
}

// ---------- mensa di Rebecca ----------
// Capisce dal nome del piatto che tipo di secondo è. L'ordine conta: "polpette di merluzzo" è pesce.
const KIND_RULES = [
  ["pesce", /merluzz|pesce|tonno|platessa|salmone|nasell|sogliola|orata|spigola|alici|sgombr|seppi|calamar|halibut|bastoncin|gamber|cozze|vongole/i],
  ["formaggio", /formagg|mozzarell|ricott|stracchin|caciott|scamorz|parmigian|crescenz|provol|spalmabil|grana|feta|caprino/i],
  ["uova", /\buov|frittat|omelet/i],
  ["legumi", /ceci|fagiol|lenticch|pisell|legum|hummus|fave|cicerchi/i],
  ["pizza", /\bpizz(a|e|etta|ette)\b/i],
  ["carne", /pollo|tacchin|manzo|vitell|maial|carne|hamburger|burger|polpett|arrost|scaloppin|cotolet|spezzatin|ragù|ragu|bocconcin|lonza|salsicc|prosciutt|bresaol|affettat|wurstel|coniglio|agnello/i],
];
function kindOf(text) {
  for (const [k, re] of KIND_RULES) if (re.test(text || "")) return k;
  return null;
}
const mensaStatic = MENSA.weeks.some((w) => w.length);
const mensaFilled = S.mensaLive || mensaStatic;
const KIND_LABEL = { carne: "carne", pesce: "pesce", legumi: "legumi", uova: "uova", formaggio: "formaggio", pizza: "pizza" };
function mensaFor(d) {
  const wd = d.getDay();
  if (wd < 1 || wd > 5) return null;
  if (S.mensaLive) {
    const ds = iso(d);
    S.fetchMensa(ds);
    const live = S.state.mensa[ds];
    if (live?.menu) {
      const m = live.menu;
      const piatti = ["Primo", "Secondo", "Contorno"].map((k) => m[k]).filter(Boolean).join(", ");
      const tipo = kindOf(m.Secondo) || kindOf(m.Primo);
      // un primo con i legumi (pasta e piselli…) conta anche lui
      const extra = kindOf(m.Primo) === "legumi" && tipo !== "legumi" ? ["legumi"] : [];
      return { piatti, tipo, extra, secondo: m.Secondo || "" };
    }
    if (live && !live.menu) return { piatti: live.stato === "non_pubblicato" ? "Menù non ancora pubblicato" : "Menù non disponibile", tipo: null, extra: [], missing: true };
    if (!mensaStatic) return { piatti: "Sto leggendo il menù…", tipo: null, extra: [], missing: true };
  }
  const weeks = Math.round((mondayOf(d) - fromIso(MENSA.anchor)) / (7 * 864e5));
  const idx = (((MENSA.anchorWeek - 1 + weeks) % 4) + 4) % 4;
  const day = MENSA.weeks[idx]?.[wd - 1];
  return day && day.piatti ? { ...day, extra: [] } : null;
}
function dinnerAdvice(d) {
  const m = mensaFor(d);
  if (!m) return null;
  const b = BALANCE[m.tipo];
  if (!b) return { m };
  const plan = WEEK[d.getDay()].cena;
  const evita = [...b.evita, ...(m.extra || [])];
  const conflict = evita.includes(plan.prot);
  let alt = null;
  if (conflict) {
    for (const t of b.pref) {
      if (evita.includes(t)) continue;
      const opts = ALT_DINNERS.filter((x) => x.prot === t && x.dish !== plan.dish);
      if (opts.length) { alt = opts[d.getDate() % opts.length]; break; }
    }
  }
  return { m, b, plan, conflict, alt };
}
// ---------- nuova grafica: il piatto della giornata ----------
const STATUS_LABEL = { ok: "In linea", meh: "Un po' fuori", free: "Pasto libero", event: "Evento" };
const STATUS_SHORT = { ok: "In linea", meh: "Fuori", free: "Libero", event: "Evento" };
const STATUS_COLOR = { ok: "var(--olive)", meh: "var(--lemon)", free: "var(--tropea)", event: "var(--sea)" };
let openMeal = null;
let tipOpen = 0;

function nextMeal(ds, person) {
  return MEALS.find((m) => !getMeal(ds, person, m)?.status) || null;
}
function arcPath(cx, cy, r, a0, a1) {
  const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function plateView(ds, person) {
  const nxt = nextMeal(ds, person);
  const slices = MEALS.map((m, i) => {
    const a0 = -90 + i * 120 + 9, a1 = a0 + 102;
    const s = getMeal(ds, person, m)?.status;
    return `<path class="slice ${s || (m === nxt ? "now" : "empty")}" d="${arcPath(134, 134, 108, a0, a1)}"/>`;
  }).join("");
  const k = dayKcal(ds, person);
  const legend = MEALS.map((m) => {
    const s = getMeal(ds, person, m)?.status;
    const c = s ? STATUS_COLOR[s] : m === nxt ? "#C3CDBF" : "var(--sunk)";
    return `<span><i style="background:${c}"></i>${MEAL_LABEL[m]}</span>`;
  }).join("");
  return `
  <div class="plate-wrap">
    <div class="plate">
      <svg viewBox="0 0 268 268" aria-hidden="true">
        <circle class="rim" cx="134" cy="134" r="134"/><circle class="well" cx="134" cy="134" r="84"/>${slices}
      </svg>
      <div class="plate-center"><div class="k">${k.n ? nf(k.tot) : "0"}</div><div class="u">kcal stimate${dayOffset === 0 ? " oggi" : ""}</div></div>
    </div>
    <div class="legend">${legend}</div>
  </div>`;
}
function weekStrip(person) {
  const t = iso(today());
  return `<div class="strip">${weekDays().map((d) => {
    const ds = iso(d), isT = ds === t, isView = ds === iso(viewDate());
    const pips = MEALS.map((m) => getMeal(ds, person, m)?.status || "");
    const off = Math.round((fromIso(ds) - fromIso(t)) / 864e5);
    return `<button class="d ${isView ? "today" : ""}" ${off <= 0 && off >= -30 ? `data-act="goto" data-off="${off}"` : "disabled"} aria-label="${cap(d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric" }))}">${d.toLocaleDateString("it-IT", { weekday: "short" }).slice(0, 3)}<b>${d.getDate()}</b><span class="pips">${pips.map((p) => `<i class="${p}"></i>`).join("")}</span></button>`;
  }).join("")}</div>`;
}

function lunchbox(d) {
  const wd = d.getDay();
  if (wd < 1 || wd > 5) return "";
  const a = dinnerAdvice(d);
  if (!a) return mensaFilled ? "" : `<div class="lunchbox missing"><div class="who-l"><span>Mensa di Rebecca</span></div><div class="swap">Il menù della scuola non è ancora collegato.</div></div>`;
  if (a.m.missing) return `<div class="lunchbox missing"><div class="who-l"><span>Rebecca a mensa</span></div><div class="swap">${esc(a.m.piatti)}</div></div>`;
  const ds = iso(d), choice = S.state.swaps[ds];
  let body = "";
  if (a.b) {
    if (a.conflict && a.alt && !choice) {
      body = `<div class="swap">A pranzo ha già mangiato ${esc(KIND_LABEL[a.m.tipo] || a.m.tipo)}. Stasera meglio <b>${esc(a.alt.dish.toLowerCase())}</b> al posto di ${esc(a.plan.dish.toLowerCase())}.</div>
        <div class="act"><button data-act="swap" data-v="${esc(a.alt.dish)}">Scambia la cena</button><button class="alt" data-act="swap" data-v="keep">Lascia così</button></div>`;
    } else if (choice && choice !== "keep") {
      body = `<div class="swap fine">Cena scambiata, così la giornata di Rebecca è equilibrata. <button class="link" data-act="swap" data-v="">Annulla</button></div>`;
    } else if (choice === "keep") {
      body = `<div class="swap">Hai lasciato la cena com'era. <button class="link" data-act="swap" data-v="">Cambia</button></div>`;
    } else {
      body = `<div class="swap fine">La cena di stasera la equilibra bene.</div>`;
    }
  }
  return `<div class="lunchbox"><div class="who-l"><span>Rebecca a mensa</span><span>${esc(KIND_LABEL[a.m.tipo] || "")}</span></div><div class="menu-l">${esc(a.m.piatti)}</div>${body}</div>`;
}

function mealView(d, ds, person, meal) {
  const cur = getMeal(ds, person, meal) || {};
  const por = PORTIONS[person], w = WEEK[d.getDay()];
  const nxt = nextMeal(ds, person);
  const isOpen = editing === meal || (openMeal || nxt) === meal;
  let title, detail = "", portions = [], list = "";
  if (meal === "colazione") {
    const b = BREAKFAST[person];
    title = b.title;
    list = b.items;
  } else {
    const m = w[meal];
    const swap = meal === "cena" ? S.state.swaps[ds] : null;
    title = swap && swap !== "keep" ? swap : m.dish;
    detail = swap && swap !== "keep" ? "Scelta per equilibrare il pranzo di Rebecca" : m.detail;
    if (m.primo !== "libero") {
      const pc = primoChip(m.primo, por);
      portions = [pc && [pc, true], [`Secondo: ${por.secondo.toLowerCase()}`], ["Verdura"], ["1 frutto"], ["1 cucchiaino d'olio"]].filter(Boolean);
    }
  }
  const kc = mealKcal(person, meal, cur);
  if (!isOpen) {
    const sub = cur.status ? `${STATUS_LABEL[cur.status]}${cur.event ? `, ${cur.event.toLowerCase()}` : ""}${kc != null ? `, circa ${nf(kc)} kcal` : ""}` : "Da segnare";
    return `<button class="meal compact" data-act="open" data-meal="${meal}">
      <span class="dotbig ${cur.status || ""}">${cur.status ? "✓" : ""}</span>
      <span class="mid"><b>${MEAL_LABEL[meal]}: ${esc(title)}</b><small>${esc(sub)}${cur.note ? ` – ${esc(cur.note)}` : ""}</small></span>
      <span class="open">Apri</span>
    </button>`;
  }
  const status = STATUSES.map((s) => `<button class="${s.id} ${cur.status === s.id ? "on" : ""}" data-act="meal" data-meal="${meal}" data-s="${s.id}" aria-pressed="${cur.status === s.id}"><i></i>${STATUS_SHORT[s.id]}</button>`).join("");
  const events = cur.status === "event" ? `<div class="events">${EVENTS.map((e) => `<button class="${cur.event === e ? "on" : ""}" data-act="event" data-meal="${meal}" data-e="${e}">${e}</button>`).join("")}</div>` : "";
  let note;
  if (editing === meal) {
    note = `<form class="note-edit" data-act="note" data-meal="${meal}"><textarea name="note" rows="3" placeholder="Es. due fette di pizza e un pezzo di torta">${esc(cur.note || "")}</textarea><div class="note-act"><button type="button" class="alt" data-act="note-cancel">Annulla</button><button class="btn" type="submit">Salva</button></div></form>`;
  } else if (cur.note) {
    note = `<button class="note filled" data-act="note-edit" data-meal="${meal}"><small>Cosa hai mangiato</small>${esc(cur.note)}</button>`;
  } else {
    note = `<button class="note" data-act="note-edit" data-meal="${meal}">Scrivi cosa hai mangiato</button>`;
  }
  return `<section class="meal">
    <div class="row1"><span class="when-m">${MEAL_LABEL[meal]}</span><span class="kc">${kc != null ? `circa ${nf(kc)} kcal` : ""}</span></div>
    <h3>${esc(title)}</h3>
    ${detail ? `<p class="det">${esc(detail)}</p>` : ""}
    ${list ? `<div class="portions">${list.map((t, i) => `<span class="${i === 0 ? "main" : ""}">${esc(t)}</span>`).join("")}</div>` : ""}
    ${portions.length ? `<div class="portions">${portions.map(([t, main]) => `<span class="${main ? "main" : ""}">${esc(t)}</span>`).join("")}</div>` : ""}
    ${meal === "cena" ? lunchbox(d) : ""}
    <div class="choose" role="group" aria-label="Com'è andato il pasto">${status}</div>
    ${events}
    ${note}
  </section>`;
}

function header(title, sub, opts = {}) {
  const p = S.state.profile;
  const subHtml = opts.nav
    ? `<div class="daynav"><button data-act="day" data-d="-1" aria-label="Giorno prima">‹</button><span class="when">${sub}</span>${dayOffset < 0 ? `<button data-act="day" data-d="1" aria-label="Giorno dopo">›</button>` : ""}</div>`
    : `<div class="when">${sub}</div>`;
  const who = opts.noWho ? "" : `<div class="who"><button class="v ${p === "vincenzo" ? "on" : ""}" data-act="who" data-p="vincenzo" aria-label="Vincenzo">V</button><button class="r ${p === "rosangela" ? "on" : ""}" data-act="who" data-p="rosangela" aria-label="Rosangela">R</button></div>`;
  return `<header class="head"><div>${subHtml}<h1 class="title">${title}</h1></div>${who}</header>`;
}

// ---------- Oggi ----------
function viewToday() {
  const person = S.state.profile;
  const d = viewDate(), ds = iso(d), isToday = dayOffset === 0;
  const dateLabel = dayOffset === -1 ? "Ieri" : cap(d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }));
  const glasses = S.state.water[`${ds}|${person}`] || 0;
  const drops = Array.from({ length: 10 }, (_, i) => `<button data-act="water" data-i="${i}" class="${i < glasses ? "full" : ""}" aria-label="Bicchiere ${i + 1}"><svg viewBox="0 0 18 26"><path d="M9 1.5C6 6.5 2 11 2 16a7 7 0 0 0 14 0c0-5-4-9.5-7-14.5Z"/></svg></button>`).join("");
  const w = WEEK[d.getDay()];
  let tip;
  if (w.cena.primo === "libero") tip = TIPS.find((t) => t.id === "mc");
  else if (d.getDay() === 0) tip = TIPS.find((t) => t.id === "compensare");
  else tip = TIPS[d.getDate() % TIPS.length];
  return `${header(isToday ? `Ciao ${PEOPLE[person].name}` : PEOPLE[person].name, dateLabel, { nav: true })}
    ${isToday ? "" : `<div class="past"><span>Stai completando ${dayOffset === -1 ? "ieri" : "un giorno passato"}.</span><button data-act="day" data-d="0">Torna a oggi</button></div>`}
    ${plateView(ds, person)}
    ${weekStrip(person)}
    ${MEALS.map((m) => mealView(d, ds, person, m)).join("")}
    <div class="water"><div><b>${nf(glasses * 0.25, glasses % 4 ? 2 : 0)} l</b><small>di 2,5 litri d'acqua</small></div><div class="drops">${drops}</div></div>
    ${isToday ? `<div class="tipday"><b>${esc(tip.title)}</b><p>${esc(tip.text)}</p></div>` : ""}`;
}

// ---------- Settimana ----------
function viewWeek() {
  const por = PORTIONS[S.state.profile];
  const count = (tag) => WEEK.reduce((n, d) => n + ["pranzo", "cena"].filter((m) => d[m].tags.includes(tag)).length, 0);
  const tag = (tags) => tags.filter((t) => ["pesce", "rossa", "libero"].includes(t)).map((t) => `<span class="tagp ${t}">${t}</span>`).join("");
  const row = (k, m, extra = "") => {
    const pc = primoChip(m.primo, por);
    return `<div class="wk-r"><div class="k">${k}</div><div class="v">${esc(m.dish)}${tag(m.tags)}<small>${esc(m.detail)}${pc && m.primo !== "nessuno" ? `, ${esc(pc.toLowerCase())}` : ""}</small>${extra}</div></div>`;
  };
  const days = weekDays().map((date) => {
    const w = WEEK[date.getDay()], isT = iso(date) === iso(today());
    const a = dinnerAdvice(date);
    const mensa = a && !a.m.missing ? `<div class="wk-r mensa"><div class="k">Mensa</div><div class="v">${esc(a.m.piatti)}<small>Rebecca a scuola${a.m.tipo ? `, secondo di ${esc(KIND_LABEL[a.m.tipo])}` : ""}</small></div></div>` : "";
    const swap = a?.conflict && a.alt ? `<span class="swapline">Per equilibrare: ${esc(a.alt.dish.toLowerCase())}</span>` : "";
    return `<section class="wk ${isT ? "today" : ""}">
      <div class="wk-h"><b>${w.day}</b><span>${isT ? "Oggi" : date.toLocaleDateString("it-IT", { day: "numeric", month: "long" })}</span></div>
      ${mensa}${row("Pranzo", w.pranzo)}${row("Cena", w.cena, swap)}
    </section>`;
  }).join("");
  return `${header("La settimana", "Menù a rotazione")}
    <div class="tally"><div><b>${count("pesce")}</b><span>pesce</span></div><div><b>${count("rossa")}</b><span>carne rossa</span></div><div><b>${count("uova")}</b><span>uova</span></div><div><b>${count("libero")}</b><span>libero</span></div></div>
    ${days}`;
}

// ---------- Diario ----------
function weightChart(points) {
  if (points.length < 2) return "";
  const W = 340, H = 150, L = 8, R = 8, T = 14, B = 24;
  const ks = points.map((p) => p.kg);
  let min = Math.min(...ks) - 0.4, max = Math.max(...ks) + 0.4;
  const t0 = fromIso(points[0].day).getTime(), t1 = fromIso(points[points.length - 1].day).getTime();
  const x = (p) => L + ((fromIso(p.day).getTime() - t0) / Math.max(1, t1 - t0)) * (W - L - R);
  const y = (kg) => T + (1 - (kg - min) / (max - min)) * (H - T - B);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)} ${y(p.kg).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const area = `${line} L${x(last).toFixed(1)} ${H - B} L${x(points[0]).toFixed(1)} ${H - B} Z`;
  const lab = (p) => fromIso(p.day).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  return `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento del peso">
    <defs><linearGradient id="wfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--me);stop-opacity:.22"/><stop offset="1" style="stop-color:var(--me);stop-opacity:0"/></linearGradient></defs>
    <path class="area" d="${area}"/><line class="grid" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    <path class="ln" d="${line}"/>
    ${points.map((p, i) => `<circle class="pt ${i === points.length - 1 ? "last" : ""}" cx="${x(p)}" cy="${y(p.kg)}" r="${i === points.length - 1 ? 6 : 4}"/>`).join("")}
    <text x="${L}" y="${H - 6}">${lab(points[0])}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${lab(last)}</text>
  </svg>`;
}
function viewDiary() {
  const person = S.state.profile, t = today(), ds = iso(t);
  const points = Object.values(S.state.weights).filter((w) => w.person === person).sort((a, b) => a.day.localeCompare(b.day));
  const last = points[points.length - 1], first = points[0];
  const todayW = S.state.weights[`${ds}|${person}`];
  let delta = "";
  if (points.length >= 2) {
    const diff = last.kg - first.kg;
    const since = fromIso(first.day).toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    delta = `<span class="delta">${diff < 0 ? "−" : diff > 0 ? "+" : "±"}${nf(Math.abs(diff), 1)} kg dal ${since}</span>`;
  }
  const weightCard = `<section class="card">
    ${last ? `<div class="bignum"><b>${nf(last.kg, 1)}</b><span>kg${last.day === ds ? " oggi" : ""}</span></div>${delta}` : `<div class="bignum"><b>–</b><span>kg</span></div><p class="sub">Pesati una volta a settimana, stesso giorno, al mattino.</p>`}
    ${weightChart(points)}
    <form class="wform" data-act="weight"><input name="kg" inputmode="decimal" autocomplete="off" placeholder="Peso di oggi, es. 84,5" aria-label="Peso di oggi" value="${todayW ? nf(todayW.kg, 1) : ""}"/><button class="btn" type="submit">Salva</button></form>
  </section>`;

  const last7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const vals = last7.map((d) => ({ d, ...dayKcal(iso(d), person) }));
  const full = vals.filter((v) => v.n === 3);
  const avg = full.length ? Math.round(full.reduce((s, v) => s + v.tot, 0) / full.length / 10) * 10 : null;
  const maxK = Math.max(2400, ...vals.map((v) => v.tot));
  const kcalCard = `<section class="card">
    ${avg ? `<div class="bignum"><b>${nf(avg)}</b><span>kcal al giorno, media stimata</span></div>` : `<h3 class="card-t">Calorie degli ultimi 7 giorni</h3>`}
    <p class="sub">${avg ? "Ultimi 7 giorni, contando i giorni con tutti e tre i pasti segnati." : "Segna i tre pasti di un giorno per vedere la media."} In chiaro i giorni incompleti.</p>
    <div class="bars">${vals.map((v) => `<div class="b"><em>${v.n ? nf(v.tot / 1000, 1) : ""}</em><i class="${v.n && v.n < 3 ? "part" : ""}" style="height:${v.n ? Math.max(6, (v.tot / maxK) * 100) : 0}px"></i><span>${v.d.toLocaleDateString("it-IT", { weekday: "narrow" }).toUpperCase()}</span></div>`).join("")}</div>
  </section>`;

  const entries = [];
  for (let i = 0; i < 30; i++) {
    const d = addDays(t, -i), dd = iso(d);
    const items = MEALS.map((m) => ({ m, e: getMeal(dd, person, m) })).filter((x) => x.e);
    if (items.length) entries.push({ d, i, items, k: dayKcal(dd, person) });
  }
  const diary = entries.length ? entries.map((x) => `<button class="entry" data-act="goto" data-off="${-x.i}" style="display:block;width:100%;text-align:left">
      <div class="entry-h"><b>${x.i === 0 ? "Oggi" : x.i === 1 ? "Ieri" : cap(x.d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }))}</b><span>${x.k.n ? `circa ${nf(x.k.tot)} kcal` : ""}</span></div>
      ${x.items.map(({ m, e }) => `<div class="entry-r"><i class="${e.status || ""}"></i><span class="m">${MEAL_LABEL[m]}</span><span class="n">${esc([e.event || (e.status ? STATUS_LABEL[e.status] : ""), e.note].filter(Boolean).join(": "))}</span></div>`).join("")}
    </button>`).join("") : `<div class="empty-state">Il diario si riempie da solo mentre segni i pasti e scrivi cosa hai mangiato.</div>`;
  return `${header("Diario", "Peso, calorie e pasti")}${weightCard}${kcalCard}<h2 class="section-t">I pasti</h2>${diary}`;
}

// ---------- Spesa ----------
function viewShopping() {
  const items = S.state.shopping;
  const done = items.filter((i) => i.checked).length;
  const cats = [...new Set([...SHOPPING.map((g) => g.cat), ...items.map((i) => i.cat)])];
  const check = `<svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5"/></svg>`;
  const split = (name) => { const k = name.lastIndexOf(", "); return k > 0 ? [name.slice(0, k), name.slice(k + 2)] : [name, ""]; };
  const groups = cats.map((c) => {
    const list = items.filter((i) => i.cat === c).sort((a, b) => (a.checked - b.checked) || (a.pos - b.pos));
    if (!list.length) return "";
    return `<div class="grp"><div class="grp-h">${esc(c)}<span>${list.filter((i) => i.checked).length} di ${list.length}</span></div><div class="list">
      ${list.map((i) => { const [n, q] = split(i.name); return `<div class="it ${i.checked ? "done" : ""}" data-act="toggle" data-id="${i.id}" role="checkbox" aria-checked="${i.checked}" tabindex="0"><span class="bx">${check}</span><span class="nm">${esc(n)}</span>${q ? `<span class="q">${esc(q)}</span>` : ""}${i.custom ? `<button class="x" data-act="remove" data-id="${i.id}" aria-label="Elimina">×</button>` : ""}</div>`; }).join("")}
    </div></div>`;
  }).join("");
  return `${header("La spesa", "Lidl ed Eurospin", { noWho: true })}
    <section class="cart"><b>${done} di ${items.length}</b> <span>nel carrello${S.cloud.enabled ? ", lista condivisa" : ""}</span><div class="track"><i style="width:${items.length ? (done / items.length) * 100 : 0}%"></i></div></section>
    <form class="add" data-act="add"><input name="name" placeholder="Aggiungi qualcosa" autocomplete="off" aria-label="Cosa aggiungere"/><select name="cat" aria-label="Reparto">${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select><button class="btn" type="submit" aria-label="Aggiungi">+</button></form>
    ${groups}
    <button class="btn ${confirmReset ? "" : "ghost"} block" data-act="reset">${confirmReset ? "Tocca di nuovo per confermare" : "Nuova settimana: togli tutte le spunte"}</button>`;
}

// ---------- Consigli ----------
function viewTips() {
  const chev = `<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`;
  const syncLabel = !S.cloud.enabled ? "Dati salvati solo su questo telefono"
    : S.cloud.status === "online" ? "Sincronizzato con Supabase"
    : S.cloud.status === "offline" ? "Senza connessione: sincronizzo appena posso" : "Da collegare";
  return `${header("Consigli", "Per i giorni veri", { noWho: true })}
    ${TIPS.map((t, i) => `<div class="tip ${tipOpen === i ? "open" : ""}"><button data-act="tip" data-i="${i}" aria-expanded="${tipOpen === i}">${esc(t.title)}${chev}</button><p>${esc(t.text)}</p></div>`).join("")}
    <h2 class="section-t">Il piano in breve</h2>
    <section class="rules"><h3>Dott.ssa Falvo</h3><ul>${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>
    <h2 class="section-t">Le porzioni</h2>
    <section class="card"><table class="port">
      <tr><th></th><th>Vincenzo</th><th>Rosangela</th></tr>
      <tr><td>Pasta o riso</td><td>${PORTIONS.vincenzo.pasta}</td><td>${PORTIONS.rosangela.pasta}</td></tr>
      <tr><td>Pane</td><td>${PORTIONS.vincenzo.pane}</td><td>${PORTIONS.rosangela.pane}</td></tr>
      <tr><td>Legumi secchi</td><td>${PORTIONS.vincenzo.legumi}</td><td>${PORTIONS.rosangela.legumi}</td></tr>
      <tr><td>Patate</td><td>${PORTIONS.vincenzo.patata}</td><td>${PORTIONS.rosangela.patata}</td></tr>
    </table></section>
    <h2 class="section-t">Impostazioni</h2>
    <section class="card">
      <div class="sync"><i class="${S.cloud.status}"></i>${syncLabel}</div>
      ${S.cloud.user ? `<p class="sub">Collegato come ${esc(S.cloud.user.email)}</p>` : ""}
      ${S.cloud.enabled && S.cloud.status !== "login" ? `<button class="btn ghost block" data-act="sync">Aggiorna adesso</button>` : ""}
      ${S.cloud.user ? `<button class="btn ghost block" data-act="logout">Esci</button>` : ""}
    </section>
    <p class="foot">Basato sul piano della dott.ssa Laura Falvo, biologa nutrizionista. Le calorie sono stime indicative.</p>`;
}

function viewWelcome() {
  return `<div class="welcome"><h1 class="title">A tavola</h1><p>Il vostro piano, un tocco a pasto. Chi usa questo telefono?</p>
    <div class="pick">${Object.entries(PEOPLE).map(([id, x]) => `<button data-act="pick" data-p="${id}"><span class="avatar" style="background:${id === "vincenzo" ? "#3E6B48" : "#A23B5B"}">${x.initial}</span>${x.name}</button>`).join("")}</div></div>`;
}
function viewLogin() {
  return `<div class="welcome"><h1 class="title">A tavola</h1><p>Entra con l'email e la password che hai creato su Supabase.</p>
    <form class="form" data-act="login">
      <input name="email" type="email" placeholder="Email" autocomplete="username" required />
      <input name="password" type="password" placeholder="Password" autocomplete="current-password" required />
      <div class="err" id="err"></div>
      <button class="btn" type="submit">Entra</button>
    </form></div>`;
}

// ---------- render ----------
let plateAnimated = false;
function render() {
  if (editing && document.activeElement?.tagName === "TEXTAREA") return;
  const p = S.state.profile;
  document.body.className = p || "";
  const needLogin = S.cloud.enabled && S.cloud.status === "login";
  $tabbar.classList.toggle("hidden", needLogin || !p);
  if (needLogin) { $app.innerHTML = viewLogin(); return; }
  if (!p) { $app.innerHTML = viewWelcome(); return; }
  const views = { oggi: viewToday, settimana: viewWeek, diario: viewDiary, spesa: viewShopping, consigli: viewTips };
  $app.innerHTML = views[tab]();
  $tabbar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  if (!plateAnimated && tab === "oggi") { $app.querySelector(".plate")?.classList.add("enter"); plateAnimated = true; }
}
function goTab(t) {
  tab = t; confirmReset = false; editing = null; openMeal = null;
  render();
  window.scrollTo({ top: 0 });
}

// ---------- eventi ----------
$tabbar.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  if (b.dataset.tab === "oggi") dayOffset = 0;
  goTab(b.dataset.tab);
});

$app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  const ds = iso(viewDate()), person = S.state.profile;
  if (act === "who" || act === "pick") { editing = null; openMeal = null; return S.setProfile(el.dataset.p); }
  if (act === "open") { openMeal = el.dataset.meal; return render(); }
  if (act === "meal") {
    if (navigator.vibrate) navigator.vibrate(8);
    const meal = el.dataset.meal;
    const was = getMeal(ds, person, meal)?.status;
    // dopo aver segnato, si apre il pasto successivo (tranne per "Evento", che chiede il tipo)
    openMeal = el.dataset.s === "event" || was === el.dataset.s ? meal : null;
    return S.updateMeal(ds, person, meal, { status: el.dataset.s });
  }
  if (act === "event") { openMeal = null; return S.updateMeal(ds, person, el.dataset.meal, { status: "event", event: el.dataset.e }); }
  if (act === "note-edit") {
    editing = el.dataset.meal; openMeal = el.dataset.meal; render();
    const ta = $app.querySelector(".note-edit textarea");
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    return;
  }
  if (act === "note-cancel") { editing = null; return render(); }
  if (act === "swap") { return S.setSwap(ds, el.dataset.v || null); }
  if (act === "day") {
    const v = +el.dataset.d;
    dayOffset = v === 0 ? 0 : Math.min(0, Math.max(-30, dayOffset + v));
    editing = null; openMeal = null; render(); return window.scrollTo({ top: 0 });
  }
  if (act === "goto") { dayOffset = +el.dataset.off; editing = null; openMeal = null; if (tab !== "oggi") return goTab("oggi"); return render(); }
  if (act === "water") {
    const i = +el.dataset.i, cur = S.state.water[`${ds}|${person}`] || 0;
    return S.addWater(ds, person, (i + 1 === cur ? i : i + 1) - cur);
  }
  if (act === "remove") { e.stopPropagation(); return S.removeItem(el.dataset.id); }
  if (act === "toggle") return S.toggleItem(el.dataset.id);
  if (act === "reset") {
    if (!confirmReset) { confirmReset = true; return render(); }
    confirmReset = false; return S.resetShopping();
  }
  if (act === "tip") { const i = +el.dataset.i; tipOpen = tipOpen === i ? -1 : i; return render(); }
  if (act === "logout") return S.logout();
  if (act === "sync") return S.sync();
});

$app.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".it[data-act=toggle]")) { e.preventDefault(); S.toggleItem(e.target.dataset.id); }
});

$app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, act = f.dataset.act;
  const field = (n) => f.elements.namedItem(n);
  if (act === "add") {
    const name = field("name").value.trim();
    if (name) S.addItem(name, field("cat").value);
  }
  if (act === "note") {
    const meal = f.dataset.meal, note = field("note").value.trim();
    editing = null;
    document.activeElement?.blur();
    S.updateMeal(iso(viewDate()), S.state.profile, meal, { note });
  }
  if (act === "weight") {
    const kg = parseFloat(String(field("kg").value).replace(",", "."));
    document.activeElement?.blur();
    S.setWeight(iso(today()), S.state.profile, kg >= 30 && kg <= 250 ? Math.round(kg * 10) / 10 : 0);
  }
  if (act === "login") {
    const err = document.getElementById("err");
    err.textContent = "";
    try { await S.login(field("email").value.trim(), field("password").value); }
    catch (x) { err.textContent = "Email o password non corretti."; }
  }
});

S.onChange(render);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { S.sync(); render(); } });
render();
S.initCloud();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
