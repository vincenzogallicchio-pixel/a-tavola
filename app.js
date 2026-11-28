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
function mensaBox(d) {
  const wd = d.getDay();
  if (wd < 1 || wd > 5) return "";
  const a = dinnerAdvice(d);
  if (!a) {
    return mensaFilled ? "" : `<div class="mensa empty"><b>🎒 Mensa di Rebecca</b><span>Il menù della scuola non è ancora inserito.</span></div>`;
  }
  let advice = "";
  if (a.b) {
    advice = a.conflict && a.alt
      ? `<p class="swap">A mensa ha già mangiato ${esc(KIND_LABEL[a.m.tipo] || a.m.tipo)}: stasera scambia ${esc(a.plan.dish.toLowerCase())} con <b>${esc(a.alt.dish.toLowerCase())}</b>.</p>`
      : `<p class="fine">La cena di stasera la equilibra bene. In generale oggi per lei meglio ${esc(a.b.consiglia)}.</p>`;
  }
  return `<div class="mensa ${a.m.missing ? "empty" : ""}"><b>🎒 Rebecca a mensa</b><span>${esc(a.m.piatti)}</span>${advice}</div>`;
}

// ---------- testata ----------
function header(title, sub, nav = false) {
  const p = S.state.profile;
  const eyebrow = nav
    ? `<div class="daynav"><button data-act="day" data-d="-1" aria-label="Giorno prima">‹</button><span>${sub}</span>${dayOffset < 0 ? `<button data-act="day" data-d="1" aria-label="Giorno dopo">›</button>` : ""}</div>`
    : `<div class="eyebrow">${sub}</div>`;
  return `
  <header class="top">
    <div>
      ${eyebrow}
      <h1>${title}</h1>
    </div>
    <div class="who" role="group" aria-label="Profilo">
      ${Object.entries(PEOPLE).map(([id, x]) => `<button data-act="who" data-p="${id}" class="${p === id ? "on" : ""}" aria-label="${x.name}">${x.initial}</button>`).join("")}
    </div>
  </header>`;
}

// ---------- Oggi ----------
function viewToday() {
  const person = S.state.profile;
  const P = PEOPLE[person], por = PORTIONS[person];
  const d = viewDate(), ds = iso(d), w = WEEK[d.getDay()];
  const isToday = dayOffset === 0;
  const dateLabel = isToday ? cap(d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }))
    : dayOffset === -1 ? "Ieri" : cap(d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }));

  const st = weekStats(person);
  const pct = st.rec ? st.ok / st.rec : 0;
  const C = 2 * Math.PI * 30;
  const dots = weekDays().map((x) => {
    const isT = iso(x) === iso(today());
    const lab = x.toLocaleDateString("it-IT", { weekday: "narrow" }).toUpperCase();
    return `<div class="dot ${isT ? "today" : ""}"><i class="${dayClass(iso(x), person)}"></i><span>${lab}</span></div>`;
  }).join("");
  const k = dayKcal(ds, person);

  const weekCard = isToday ? `
  <section class="card week">
    <div class="ring">
      <svg viewBox="0 0 72 72"><circle class="track" cx="36" cy="36" r="30"/><circle class="val" cx="36" cy="36" r="30" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
      <b>${st.rec ? Math.round(pct * 100) + "%" : "–"}</b>
    </div>
    <div class="week-text">
      <h3>Questa settimana</h3>
      <p>${st.rec ? `${st.ok} ${st.ok === 1 ? "pasto" : "pasti"} su ${st.rec} in linea` : "Segna il primo pasto con un tocco"} · pasto libero ${st.free ? "usato" : "ancora disponibile"}</p>
      <div class="dots">${dots}</div>
    </div>
  </section>` : `<section class="card past"><h3>Stai guardando ${dayOffset === -1 ? "ieri" : esc(dateLabel.toLowerCase())}</h3><p>Puoi ancora segnare i pasti e scrivere cosa hai mangiato.</p><button class="btn ghost" data-act="day" data-d="0">Torna a oggi</button></section>`;

  const kcalCard = `
  <section class="card kcal-day">
    <div><h3>Calorie ${isToday ? "di oggi" : "del giorno"}</h3><small>Stima in base a come segni i pasti</small></div>
    <div class="kcal-num">${k.n ? `≈ ${nf(k.tot)}<span>kcal</span>` : `<span class="muted">–</span>`}</div>
  </section>`;

  const mealCard = (meal) => {
    const cur = getMeal(ds, person, meal);
    let title, detail, chips = [], list = "";
    if (meal === "colazione") {
      const b = BREAKFAST[person];
      title = b.title;
      list = `<ul class="bfast">${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
    } else {
      const m = w[meal];
      title = m.dish; detail = m.detail;
      if (m.primo === "libero") chips = [{ t: "Goditelo, senza sensi di colpa", s: true }];
      else {
        const pc = primoChip(m.primo, por);
        chips = [{ t: "1 frutto" }, pc && { t: pc, s: true }, { t: `Secondo: ${por.secondo}` }, { t: "Verdura" }, { t: "1 cucchiaino d'olio" }].filter(Boolean);
      }
    }
    const status = STATUSES.map((s) => `
      <button data-act="meal" data-meal="${meal}" data-s="${s.id}" class="${s.id} ${cur?.status === s.id ? "on" : ""}" aria-pressed="${cur?.status === s.id}">
        <span class="e">${s.emoji}</span>${s.short}
      </button>`).join("");
    const events = cur?.status === "event"
      ? `<div class="events">${EVENTS.map((e) => `<button data-act="event" data-meal="${meal}" data-e="${e}" class="${cur.event === e ? "on" : ""}">${e}</button>`).join("")}</div>` : "";
    const kc = mealKcal(person, meal, cur);
    let note;
    if (editing === meal) {
      note = `<form class="note-form" data-act="note" data-meal="${meal}">
        <textarea name="note" rows="3" placeholder="Cosa hai mangiato davvero? Es. due fette di pizza e un pezzo di torta">${esc(cur?.note)}</textarea>
        <div class="note-actions"><button type="button" class="link" data-act="note-cancel">Annulla</button><button class="btn" type="submit">Salva</button></div>
      </form>`;
    } else if (cur?.note) {
      note = `<button class="note" data-act="note-edit" data-meal="${meal}"><span class="q">${esc(cur.note)}</span><span class="link">Modifica</span></button>`;
    } else {
      note = `<button class="note-add" data-act="note-edit" data-meal="${meal}">✎ Scrivi cosa hai mangiato</button>`;
    }
    return `
    <section class="card meal ${cur?.status ? "is-" + cur.status : ""}">
      <div class="meal-head">
        <div class="meal-ico">${MEAL_ICON[meal]}</div>
        <div class="grow">
          <div class="meal-label">${MEAL_LABEL[meal]}${kc != null ? `<span class="kc">≈ ${nf(kc)} kcal</span>` : ""}</div>
          <div class="meal-title">${esc(title)}</div>
          ${detail ? `<div class="meal-detail">${esc(detail)}</div>` : ""}
        </div>
      </div>
      ${list}
      ${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip ${c.s ? "strong" : ""}">${esc(c.t)}</span>`).join("")}</div>` : ""}
      ${meal === "cena" ? mensaBox(d) : ""}
      <div class="status">${status}</div>
      ${events}
      <div class="note-wrap">${note}</div>
      <div class="done-bar"></div>
    </section>`;
  };

  const glasses = S.state.water[`${ds}|${person}`] || 0;
  const glassSvg = (i) => `<button data-act="water" data-i="${i}" aria-label="Bicchiere ${i + 1}"><svg class="glass ${i < glasses ? "full" : ""}" viewBox="0 0 20 26"><path d="M2 2h16l-2.2 20.2a2 2 0 0 1-2 1.8H6.2a2 2 0 0 1-2-1.8L2 2Z"/></svg></button>`;
  const waterCard = `
  <section class="card water">
    <div><h3>Acqua</h3><small>${nf(glasses * 0.25, glasses % 4 ? 2 : 0)} l di 2,5 l</small></div>
    <div class="glasses">${Array.from({ length: 10 }, (_, i) => glassSvg(i)).join("")}</div>
  </section>`;

  let tip;
  if (w.cena.primo === "libero") tip = TIPS.find((t) => t.id === "mc");
  else if (d.getDay() === 0) tip = TIPS.find((t) => t.id === "compensare");
  else tip = TIPS[d.getDate() % TIPS.length];
  const tipCard = isToday ? `<section class="card tip"><div class="meal-label">Consiglio di oggi · ${esc(tip.title)}</div><p>${esc(tip.text)}</p></section>` : "";

  return `${header(isToday ? `Ciao ${P.name}` : P.name, dateLabel, true)}${weekCard}${MEALS.map(mealCard).join("")}${kcalCard}${waterCard}${tipCard}`;
}

// ---------- Settimana ----------
function viewWeek() {
  const person = S.state.profile, por = PORTIONS[person];
  const days7 = weekDays();
  const count = (tag) => WEEK.reduce((n, d) => n + ["pranzo", "cena"].filter((m) => d[m].tags.includes(tag)).length, 0);
  const tagHtml = (tags) => tags.filter((t) => ["pesce", "rossa", "uova", "libero"].includes(t))
    .map((t) => `<span class="tag ${t}">${t}</span>`).join("");
  const row = (k, m, extra = "") => {
    const pc = primoChip(m.primo, por);
    return `<div class="row"><div class="k">${k}</div><div class="v">${esc(m.dish)}<span class="tags">${tagHtml(m.tags)}</span><small>${esc(m.detail)}${pc && m.primo !== "nessuno" ? ` · ${esc(pc)}` : ""}</small>${extra}</div></div>`;
  };
  const days = days7.map((date) => {
    const d = WEEK[date.getDay()], isT = iso(date) === iso(today());
    const a = dinnerAdvice(date);
    const mensaRow = a ? `<div class="row"><div class="k">Mensa</div><div class="v">${esc(a.m.piatti)}<small>Rebecca, a scuola${a.m.tipo ? ` · secondo: ${esc(KIND_LABEL[a.m.tipo])}` : ""}</small></div></div>` : "";
    const swap = a?.conflict && a.alt ? `<span class="swapnote">Per equilibrare: ${esc(a.alt.dish.toLowerCase())}</span>` : "";
    return `<section class="card day ${isT ? "today" : ""}">
      <div class="day-name"><b>${d.day} <span class="dnum">${date.getDate()}</span></b>${isT ? `<span class="badge">Oggi</span>` : ""}</div>
      ${mensaRow}${row("Pranzo", d.pranzo)}${row("Cena", d.cena, swap)}
    </section>`;
  }).join("");
  return `${header("La settimana", "Menù a rotazione")}
    <div class="summary">
      <div><b>${count("pesce")}</b><span>pesce</span></div>
      <div><b>${count("rossa")}</b><span>carne rossa</span></div>
      <div><b>${count("uova")}</b><span>uova</span></div>
      <div><b>${count("libero")}</b><span>pasto libero</span></div>
    </div>
    ${mensaFilled ? "" : `<section class="card mensa-hint"><b>🎒 Mensa di Rebecca</b><p>Quando colleghiamo il menù della scuola, qui vedrai cosa mangia a pranzo e come equilibrare la cena.</p></section>`}
    ${days}`;
}

// ---------- Diario ----------
function weightChart(points) {
  if (points.length < 2) return "";
  const W = 320, H = 130, L = 34, R = 10, T = 12, B = 22;
  const ks = points.map((p) => p.kg);
  let min = Math.min(...ks), max = Math.max(...ks);
  if (max - min < 2) { const mid = (max + min) / 2; min = mid - 1; max = mid + 1; }
  const t0 = fromIso(points[0].day).getTime(), t1 = fromIso(points[points.length - 1].day).getTime();
  const x = (p) => L + ((fromIso(p.day).getTime() - t0) / Math.max(1, t1 - t0)) * (W - L - R);
  const y = (kg) => T + (1 - (kg - min) / (max - min)) * (H - T - B);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
  const lab = (p) => fromIso(p.day).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  const last = points[points.length - 1];
  return `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento del peso">
    <line x1="${L}" x2="${W - R}" y1="${y(max)}" y2="${y(max)}" class="grid"/><line x1="${L}" x2="${W - R}" y1="${y(min)}" y2="${y(min)}" class="grid"/>
    <text x="${L - 6}" y="${y(max) + 4}" text-anchor="end">${nf(max, 1)}</text><text x="${L - 6}" y="${y(min) + 4}" text-anchor="end">${nf(min, 1)}</text>
    <path d="${path}" class="line"/>
    ${points.map((p) => `<circle cx="${x(p)}" cy="${y(p.kg)}" r="3.5" class="pt"/>`).join("")}
    <circle cx="${x(last)}" cy="${y(last.kg)}" r="5.5" class="pt last"/>
    <text x="${L}" y="${H - 4}">${lab(points[0])}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${lab(last)}</text>
  </svg>`;
}

function viewDiary() {
  const person = S.state.profile;
  const t = today(), ds = iso(t);
  const points = Object.values(S.state.weights).filter((w) => w.person === person).sort((a, b) => a.day.localeCompare(b.day));
  const last = points[points.length - 1], first = points[0];
  const todayW = S.state.weights[`${ds}|${person}`];
  let trend = "Pesati una volta a settimana, stesso giorno, al mattino.";
  if (points.length >= 2) {
    const diff = last.kg - first.kg;
    const since = fromIso(first.day).toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    trend = `${diff < 0 ? "−" : diff > 0 ? "+" : "±"}${nf(Math.abs(diff), 1)} kg dal ${since}`;
  }
  const weightCard = `
  <section class="card">
    <div class="wtop">
      <div><h3>Peso</h3><small class="${points.length >= 2 && last.kg < first.kg ? "down" : ""}">${trend}</small></div>
      <div class="kcal-num">${last ? `${nf(last.kg, 1)}<span>kg</span>` : `<span class="muted">–</span>`}</div>
    </div>
    ${weightChart(points)}
    <form class="add" data-act="weight">
      <input name="kg" type="text" inputmode="decimal" autocomplete="off" placeholder="Peso di oggi, es. 84,5" value="${todayW ? nf(todayW.kg, 1) : ""}" />
      <button class="btn" type="submit">Salva</button>
    </form>
  </section>`;

  // calorie: ultimi 7 giorni
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const vals = last7.map((d) => ({ d, ...dayKcal(iso(d), person) }));
  const recDays = vals.filter((v) => v.n === 3);
  const maxK = Math.max(2500, ...vals.map((v) => v.tot));
  const bars = vals.map((v) => `
    <div class="bar"><div class="col"><i style="height:${(v.tot / maxK) * 100}%" class="${v.n < 3 && v.n ? "partial" : ""}"></i></div>
    <b>${v.n ? nf(v.tot / 1000, 1) : ""}</b><span>${v.d.toLocaleDateString("it-IT", { weekday: "narrow" }).toUpperCase()}</span></div>`).join("");
  const avg = recDays.length ? Math.round(recDays.reduce((s, v) => s + v.tot, 0) / recDays.length / 10) * 10 : null;
  const kcalCard = `
  <section class="card">
    <h3>Calorie, ultimi 7 giorni</h3>
    <small class="muted">${avg ? `Media ≈ ${nf(avg)} kcal nei giorni con tutti e 3 i pasti segnati` : "Segna i tre pasti di un giorno per vedere la media"} · migliaia di kcal, stima</small>
    <div class="bars">${bars}</div>
  </section>`;

  // diario
  const entries = [];
  for (let i = 0; i < 30; i++) {
    const d = addDays(t, -i), dd = iso(d);
    const items = MEALS.map((m) => ({ m, e: getMeal(dd, person, m) })).filter((x) => x.e);
    if (items.length) entries.push({ d, i, items });
  }
  const stLabel = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));
  const diary = entries.length ? entries.map((x) => `
    <button class="card dday" data-act="open-day" data-off="${-x.i}">
      <div class="dday-h"><b>${x.i === 0 ? "Oggi" : x.i === 1 ? "Ieri" : cap(x.d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }))}</b><span class="muted">${dayKcal(iso(x.d), person).n ? `≈ ${nf(dayKcal(iso(x.d), person).tot)} kcal` : ""}</span></div>
      ${x.items.map(({ m, e }) => `<div class="dline"><span class="dm">${MEAL_LABEL[m]}</span><span class="dv">${e.status ? `<span class="pill ${e.status}">${esc(e.event || stLabel[e.status])}</span>` : ""}${e.note ? `<span class="dn">${esc(e.note)}</span>` : ""}</span></div>`).join("")}
    </button>`).join("") : `<section class="card"><p class="muted" style="margin:0">Il diario si riempie da solo mentre segni i pasti e scrivi le note.</p></section>`;

  return `${header("Diario", "Peso, calorie e pasti")}${weightCard}${kcalCard}<h2>Il diario</h2>${diary}`;
}

// ---------- Spesa ----------
function viewShopping() {
  const items = S.state.shopping;
  const done = items.filter((i) => i.checked).length;
  const cats = [...new Set([...SHOPPING.map((g) => g.cat), ...items.map((i) => i.cat)])];
  const check = `<svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5"/></svg>`;
  const groups = cats.map((c) => {
    const list = items.filter((i) => i.cat === c).sort((a, b) => (a.checked - b.checked) || (a.pos - b.pos));
    if (!list.length) return "";
    return `<div class="cat"><h3>${esc(c)}</h3><div class="list">${list.map((i) => `
      <div class="item ${i.checked ? "checked" : ""}" data-act="toggle" data-id="${i.id}" role="checkbox" aria-checked="${i.checked}" tabindex="0">
        <span class="check">${check}</span><span class="name">${esc(i.name)}</span>
        ${i.custom ? `<button class="x" data-act="remove" data-id="${i.id}" aria-label="Elimina">×</button>` : ""}
      </div>`).join("")}</div></div>`;
  }).join("");
  return `${header("La spesa", "Lidl ed Eurospin")}
    <section class="card">
      <h3>${done} di ${items.length} nel carrello</h3>
      <div class="progress"><i style="width:${items.length ? (done / items.length) * 100 : 0}%"></i></div>
      <small class="muted">Solo le cose in più per voi due: quelle dei bambini le sapete già.${S.cloud.enabled ? " La lista è condivisa." : ""}</small>
    </section>
    ${groups}
    <form class="add" data-act="add">
      <input name="name" placeholder="Aggiungi qualcosa…" autocomplete="off" />
      <select name="cat">${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
      <button class="btn" type="submit" aria-label="Aggiungi">+</button>
    </form>
    <button class="btn ${confirmReset ? "" : "ghost"} block" data-act="reset">${confirmReset ? "Tocca di nuovo per confermare" : "Nuova settimana: togli tutte le spunte"}</button>`;
}

// ---------- Consigli ----------
function viewTips() {
  const syncLabel = !S.cloud.enabled ? "Dati salvati solo su questo telefono"
    : S.cloud.status === "online" ? "Sincronizzato con Supabase"
    : S.cloud.status === "offline" ? "Senza connessione: sincronizzo appena posso" : "Da collegare";
  return `${header("Consigli", "Per i giorni veri")}
    <div class="tips">${TIPS.map((t) => `<section class="card"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></section>`).join("")}</div>
    <h2>Le regole del piano</h2>
    <section class="card" style="padding:4px 0"><ul class="rules">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>
    <h2>Le porzioni</h2>
    <section class="card">
      <table class="port">
        <tr><th></th><th>Vincenzo</th><th>Rosangela</th></tr>
        <tr><td>Pasta o riso</td><td>${PORTIONS.vincenzo.pasta}</td><td>${PORTIONS.rosangela.pasta}</td></tr>
        <tr><td>Pane</td><td>${PORTIONS.vincenzo.pane}</td><td>${PORTIONS.rosangela.pane}</td></tr>
        <tr><td>Legumi secchi</td><td>${PORTIONS.vincenzo.legumi}</td><td>${PORTIONS.rosangela.legumi}</td></tr>
        <tr><td>Patate</td><td>${PORTIONS.vincenzo.patata}</td><td>${PORTIONS.rosangela.patata}</td></tr>
      </table>
    </section>
    <h2>Impostazioni</h2>
    <section class="card">
      <div class="sync"><i class="${S.cloud.status}"></i>${syncLabel}</div>
      ${S.cloud.user ? `<p class="muted" style="font-size:14px;margin:8px 0 0">Collegato come ${esc(S.cloud.user.email)}</p><button class="btn ghost block" data-act="logout">Esci</button>` : ""}
      ${S.cloud.enabled && S.cloud.status !== "login" ? `<button class="btn ghost block" data-act="sync">Aggiorna adesso</button>` : ""}
    </section>
    <p class="muted" style="text-align:center;font-size:12px;margin-top:20px">Basato sul piano della dott.ssa Laura Falvo, biologa nutrizionista. Le calorie sono stime indicative.</p>`;
}

function viewWelcome() {
  return `<div class="welcome fade">
    <div class="eyebrow">Benvenuti</div>
    <h1>A tavola</h1>
    <p>Il vostro piano, un tocco a pasto. Chi usa questo telefono?</p>
    <div class="pick">${Object.entries(PEOPLE).map(([id, x]) => `
      <button data-act="pick" data-p="${id}"><span class="avatar" style="background:${x.color}">${x.initial}</span>${x.name}</button>`).join("")}
    </div>
  </div>`;
}

function viewLogin() {
  return `<div class="welcome fade">
    <h1>A tavola</h1>
    <p>Entra con l'email e la password che hai creato su Supabase.</p>
    <form class="form" data-act="login">
      <input name="email" type="email" placeholder="Email" autocomplete="username" required />
      <input name="password" type="password" placeholder="Password" autocomplete="current-password" required />
      <div class="err" id="err"></div>
      <button class="btn" type="submit">Entra</button>
    </form>
  </div>`;
}

// ---------- render ----------
function render() {
  // non ridisegnare mentre si scrive una nota
  if (editing && document.activeElement?.tagName === "TEXTAREA") return;
  const p = S.state.profile;
  document.body.className = p || "";
  const needLogin = S.cloud.enabled && S.cloud.status === "login";
  $tabbar.classList.toggle("hidden", needLogin || !p);
  if (needLogin) { $app.innerHTML = viewLogin(); return; }
  if (!p) { $app.innerHTML = viewWelcome(); return; }
  const views = { oggi: viewToday, settimana: viewWeek, diario: viewDiary, spesa: viewShopping, consigli: viewTips };
  $app.innerHTML = views[tab]();
  $tabbar.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
}

function goTab(t) {
  tab = t; confirmReset = false; editing = null;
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
  if (act === "who" || act === "pick") { editing = null; return S.setProfile(el.dataset.p); }
  if (act === "meal") { if (navigator.vibrate) navigator.vibrate(8); return S.updateMeal(ds, person, el.dataset.meal, { status: el.dataset.s }); }
  if (act === "event") return S.updateMeal(ds, person, el.dataset.meal, { status: "event", event: el.dataset.e });
  if (act === "note-edit") {
    editing = el.dataset.meal; render();
    const ta = $app.querySelector(".note-form textarea");
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    return;
  }
  if (act === "note-cancel") { editing = null; return render(); }
  if (act === "day") {
    const v = +el.dataset.d;
    dayOffset = v === 0 ? 0 : Math.min(0, Math.max(-30, dayOffset + v));
    editing = null; render(); return window.scrollTo({ top: 0 });
  }
  if (act === "open-day") { dayOffset = +el.dataset.off; return goTab("oggi"); }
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
  if (act === "logout") return S.logout();
  if (act === "sync") return S.sync();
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
    const meal = f.dataset.meal;
    const note = field("note").value.trim();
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
