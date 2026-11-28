import { PEOPLE, PORTIONS, BREAKFAST, WEEK, STATUSES, EVENTS, TIPS, RULES, SHOPPING } from "./data.js";
import * as S from "./store.js";

const $app = document.getElementById("app");
const $tabbar = document.getElementById("tabbar");
let tab = "oggi";
let confirmReset = false;

// ---------- utilità ----------
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date();
function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - diff);
  return x;
}
function weekDays() {
  const m = mondayOf(today());
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(m); d.setDate(m.getDate() + i); return d; });
}
const MEALS = ["colazione", "pranzo", "cena"];
const MEAL_ICON = { colazione: "☕", pranzo: "🍝", cena: "🍽️" };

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

function dayClass(dateStr, person) {
  const st = MEALS.map((m) => S.state.meals[S.mealKey(dateStr, person, m)]?.status).filter(Boolean);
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
      const s = S.state.meals[S.mealKey(ds, person, m)]?.status;
      if (!s) return;
      rec++;
      if (s === "ok") ok++;
      if (s === "free") free = true;
    });
  });
  return { rec, ok, free };
}

// ---------- schermate ----------
function header(title, sub) {
  const p = S.state.profile;
  return `
  <header class="top">
    <div>
      <div class="eyebrow">${sub}</div>
      <h1>${title}</h1>
    </div>
    <div class="who" role="group" aria-label="Profilo">
      ${Object.entries(PEOPLE).map(([id, x]) => `<button data-act="who" data-p="${id}" class="${p === id ? "on" : ""}" aria-label="${x.name}">${x.initial}</button>`).join("")}
    </div>
  </header>`;
}

function viewToday() {
  const person = S.state.profile;
  const P = PEOPLE[person], por = PORTIONS[person];
  const now = today(), ds = iso(now), w = WEEK[now.getDay()];
  const dl = now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  const dateLabel = dl.charAt(0).toUpperCase() + dl.slice(1);

  const st = weekStats(person);
  const pct = st.rec ? st.ok / st.rec : 0;
  const C = 2 * Math.PI * 30;
  const dots = weekDays().map((d) => {
    const isT = iso(d) === ds;
    const lab = d.toLocaleDateString("it-IT", { weekday: "narrow" }).toUpperCase();
    return `<div class="dot ${isT ? "today" : ""}"><i class="${dayClass(iso(d), person)}"></i><span>${lab}</span></div>`;
  }).join("");

  const weekCard = `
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
  </section>`;

  const mealCard = (meal) => {
    const cur = S.state.meals[S.mealKey(ds, person, meal)];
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
      ? `<div class="events">${EVENTS.map((e) => `<button data-act="event" data-meal="${meal}" data-e="${e}" class="${cur.note === e ? "on" : ""}">${e}</button>`).join("")}</div>` : "";
    const label = { colazione: "Colazione", pranzo: "Pranzo", cena: "Cena" }[meal];
    return `
    <section class="card meal ${cur ? "is-" + cur.status : ""}">
      <div class="meal-head">
        <div class="meal-ico">${MEAL_ICON[meal]}</div>
        <div>
          <div class="meal-label">${label}</div>
          <div class="meal-title">${esc(title)}</div>
          ${detail ? `<div class="meal-detail">${esc(detail)}</div>` : ""}
        </div>
      </div>
      ${list}
      ${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip ${c.s ? "strong" : ""}">${esc(c.t)}</span>`).join("")}</div>` : ""}
      <div class="status">${status}</div>
      ${events}
      <div class="done-bar"></div>
    </section>`;
  };

  const wid = `${ds}|${person}`;
  const glasses = S.state.water[wid] || 0;
  const glassSvg = (i) => `<button data-act="water" data-i="${i}" aria-label="Bicchiere ${i + 1}"><svg class="glass ${i < glasses ? "full" : ""}" viewBox="0 0 20 26"><path d="M2 2h16l-2.2 20.2a2 2 0 0 1-2 1.8H6.2a2 2 0 0 1-2-1.8L2 2Z"/></svg></button>`;
  const waterCard = `
  <section class="card water">
    <div><h3>Acqua</h3><small>${(glasses * 0.25).toLocaleString("it-IT")} l di 2,5 l</small></div>
    <div class="glasses">${Array.from({ length: 10 }, (_, i) => glassSvg(i)).join("")}</div>
  </section>`;

  let tip;
  if (w.cena.primo === "libero") tip = TIPS.find((t) => t.id === "mc");
  else if (now.getDay() === 0) tip = TIPS.find((t) => t.id === "compensare");
  else tip = TIPS[now.getDate() % TIPS.length];
  const tipCard = `<section class="card tip"><div class="meal-label">Consiglio di oggi · ${esc(tip.title)}</div><p>${esc(tip.text)}</p></section>`;

  return `${header(`Ciao ${P.name}`, dateLabel)}${weekCard}${MEALS.map(mealCard).join("")}${waterCard}${tipCard}`;
}

function viewWeek() {
  const person = S.state.profile, por = PORTIONS[person];
  const now = today();
  const order = [1, 2, 3, 4, 5, 6, 0];
  const count = (tag) => WEEK.reduce((n, d) => n + ["pranzo", "cena"].filter((m) => d[m].tags.includes(tag)).length, 0);
  const tagHtml = (tags) => tags.filter((t) => ["pesce", "rossa", "uova", "libero"].includes(t))
    .map((t) => `<span class="tag ${t}">${{ pesce: "pesce", rossa: "rossa", uova: "uova", libero: "libero" }[t]}</span>`).join("");
  const row = (k, m) => {
    const pc = primoChip(m.primo, por);
    return `<div class="row"><div class="k">${k}</div><div class="v">${esc(m.dish)}<span class="tags">${tagHtml(m.tags)}</span><small>${esc(m.detail)}${pc && m.primo !== "nessuno" ? ` · ${esc(pc)}` : ""}</small></div></div>`;
  };
  const days = order.map((i) => {
    const d = WEEK[i], isT = i === now.getDay();
    return `<section class="card day ${isT ? "today" : ""}">
      <div class="day-name"><b>${d.day}</b>${isT ? `<span class="badge">Oggi</span>` : ""}</div>
      ${row("Pranzo", d.pranzo)}${row("Cena", d.cena)}
    </section>`;
  }).join("");
  return `${header("La settimana", "Menù a rotazione")}
    <div class="summary">
      <div><b>${count("pesce")}</b><span>pesce</span></div>
      <div><b>${count("rossa")}</b><span>carne rossa</span></div>
      <div><b>${count("uova")}</b><span>uova</span></div>
      <div><b>${count("libero")}</b><span>pasto libero</span></div>
    </div>
    ${days}`;
}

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
      <small style="color:var(--muted);font-size:13px">Solo le cose in più per voi due: quelle dei bambini le sapete già.${S.cloud.enabled ? " La lista è condivisa." : ""}</small>
    </section>
    ${groups}
    <form class="add" data-act="add">
      <input name="name" placeholder="Aggiungi qualcosa…" autocomplete="off" />
      <select name="cat">${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
      <button class="btn" type="submit" aria-label="Aggiungi">+</button>
    </form>
    <button class="btn ${confirmReset ? "" : "ghost"} block" data-act="reset">${confirmReset ? "Tocca di nuovo per confermare" : "Nuova settimana: togli tutte le spunte"}</button>`;
}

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
      ${S.cloud.user ? `<p style="font-size:14px;color:var(--muted);margin:8px 0 0">Collegato come ${esc(S.cloud.user.email)}</p><button class="btn ghost block" data-act="logout">Esci</button>` : ""}
      ${S.cloud.enabled && S.cloud.status === "online" ? `<button class="btn ghost block" data-act="sync">Aggiorna adesso</button>` : ""}
    </section>
    <p style="text-align:center;color:var(--muted);font-size:12px;margin-top:20px">Basato sul piano della dott.ssa Laura Falvo, biologa nutrizionista</p>`;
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
  const p = S.state.profile;
  document.body.className = p || "";
  const needLogin = S.cloud.enabled && S.cloud.status === "login";
  $tabbar.classList.toggle("hidden", needLogin || !p);
  if (needLogin) { $app.innerHTML = viewLogin(); return; }
  if (!p) { $app.innerHTML = viewWelcome(); return; }
  const views = { oggi: viewToday, settimana: viewWeek, spesa: viewShopping, consigli: viewTips };
  $app.innerHTML = views[tab]();
  $tabbar.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
}

// ---------- eventi ----------
$tabbar.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  tab = b.dataset.tab; confirmReset = false;
  render();
  window.scrollTo({ top: 0 });
});

$app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  const ds = iso(today()), person = S.state.profile;
  if (act === "who" || act === "pick") return S.setProfile(el.dataset.p);
  if (act === "meal") { if (navigator.vibrate) navigator.vibrate(8); return S.setMeal(ds, person, el.dataset.meal, el.dataset.s); }
  if (act === "event") return S.setMeal(ds, person, el.dataset.meal, "event", el.dataset.e);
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
  if (act === "add") {
    const name = f.elements.namedItem("name").value.trim();
    if (name) S.addItem(name, f.elements.namedItem("cat").value);
  }
  if (act === "login") {
    const err = document.getElementById("err");
    err.textContent = "";
    try { await S.login(f.email.value.trim(), f.password.value); }
    catch (x) { err.textContent = "Email o password non corretti."; }
  }
});

S.onChange(render);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { S.sync(); render(); } });
render();
S.initCloud();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
