import { SUPABASE_URL, SUPABASE_ANON_KEY, MENSA_URL } from "./config.js";
import { SHOPPING, EVENTS } from "./data.js";

const LS_KEY = "appdieta.v1";
const listeners = new Set();

const defaultShopping = () =>
  SHOPPING.flatMap((g, gi) =>
    g.items.map((name, i) => ({ id: `base-${gi}-${i}`, name, cat: g.cat, checked: false, custom: false, pos: gi * 100 + i }))
  );

// Nella prima versione il tipo di evento stava nella nota: lo sposto nel suo campo.
function migrateMeal(m) {
  if (m && m.status === "event" && !m.event && EVENTS.includes(m.note)) return { ...m, event: m.note, note: "" };
  return m;
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_KEY));
    if (s && s.meals) {
      Object.keys(s.meals).forEach((k) => (s.meals[k] = migrateMeal(s.meals[k])));
      return { outbox: [], water: {}, weights: {}, mensa: {}, swaps: {}, ...s };
    }
  } catch (e) {}
  return { profile: null, meals: {}, water: {}, weights: {}, mensa: {}, swaps: {}, shopping: defaultShopping(), outbox: [] };
}

export const state = load();

function persist() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  listeners.forEach((fn) => fn());
}

export function onChange(fn) { listeners.add(fn); }

// ---------- Supabase (facoltativo) ----------
export const cloud = { enabled: !!(SUPABASE_URL && SUPABASE_ANON_KEY), client: null, user: null, status: "local" };

export async function initCloud() {
  if (!cloud.enabled) return;
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    cloud.client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true } });
    const { data } = await cloud.client.auth.getSession();
    cloud.user = data.session?.user || null;
    cloud.status = cloud.user ? "online" : "login";
    if (cloud.user) await sync();
  } catch (e) {
    cloud.status = "offline";
  }
  persist();
}

export async function login(email, password) {
  const { data, error } = await cloud.client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  cloud.user = data.user;
  cloud.status = "online";
  await sync();
  persist();
}

export async function logout() {
  await cloud.client?.auth.signOut();
  cloud.user = null;
  cloud.status = "login";
  persist();
}

function queue(table, row, del = false) {
  state.outbox = state.outbox.filter((o) => !(o.table === table && o.row.id === row.id));
  state.outbox.push({ table, row, del });
}

let flushing = null;
async function flush() {
  if (!cloud.user || !state.outbox.length) return;
  if (flushing) return flushing;
  flushing = (async () => {
    try {
      for (const item of [...state.outbox]) {
        const op = item.del
          ? cloud.client.from(item.table).delete().eq("id", item.row.id)
          : cloud.client.from(item.table).upsert(item.row);
        const { error } = await op;
        if (error) throw error;
        state.outbox = state.outbox.filter((o) => o !== item);
      }
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

export async function sync() {
  if (!cloud.user) return;
  try {
    await flush();
    const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 120).toISOString().slice(0, 10);
    const [m, w, s, k] = await Promise.all([
      cloud.client.from("meals").select("*").gte("day", since),
      cloud.client.from("water").select("*").gte("day", since),
      cloud.client.from("shopping").select("*"),
      cloud.client.from("weights").select("*"),
    ]);
    if (m.error || w.error || s.error) throw m.error || w.error || s.error;
    const meals = {}, swaps = {};
    m.data.forEach((r) => {
      if (r.meal === "scambio") { if (r.note) swaps[r.day] = r.note; return; }
      meals[r.id] = migrateMeal({ status: r.status || null, note: r.note || "", event: r.event || "" });
    });
    state.meals = meals;
    state.swaps = swaps;
    const water = {};
    w.data.forEach((r) => (water[r.id] = r.glasses));
    state.water = water;
    if (!k.error) {
      const weights = {};
      k.data.forEach((r) => (weights[r.id] = { person: r.person, day: r.day, kg: Number(r.kg) }));
      state.weights = weights;
    }
    if (s.data.length) {
      state.shopping = s.data.map((r) => ({ id: r.id, name: r.name, cat: r.cat, checked: r.checked, custom: r.custom, pos: r.pos }));
    } else {
      state.shopping.forEach((it) => queue("shopping", it));
      await flush();
    }
    cloud.status = "online";
  } catch (e) {
    cloud.status = "offline";
  }
  persist();
}

function push(table, row, del = false) {
  if (!cloud.enabled) return;
  queue(table, row, del);
  flush().then(() => { if (cloud.user) cloud.status = "online"; persist(); }).catch(() => { cloud.status = "offline"; persist(); });
}

// ---------- Azioni ----------
export const mealKey = (day, person, meal) => `${day}|${person}|${meal}`;

export function setProfile(p) { state.profile = p; persist(); }

// changes: { status?, note?, event? }. Toccare di nuovo lo stesso stato lo toglie, ma la nota resta.
export function updateMeal(day, person, meal, changes) {
  const id = mealKey(day, person, meal);
  const cur = state.meals[id] || { status: null, note: "", event: "" };
  const next = { ...cur, ...changes };
  if ("status" in changes && changes.status === cur.status && !("event" in changes)) next.status = null;
  if (next.status !== "event") next.event = "";
  if (!next.status && !next.note) {
    delete state.meals[id];
    push("meals", { id }, true);
  } else {
    state.meals[id] = next;
    push("meals", { id, person, day, meal, status: next.status || "", note: next.note || "", event: next.event || "" });
  }
  persist();
}

export function addWater(day, person, delta) {
  const id = `${day}|${person}`;
  const n = Math.max(0, Math.min(12, (state.water[id] || 0) + delta));
  state.water[id] = n;
  push("water", { id, person, day, glasses: n });
  persist();
}

export function setWeight(day, person, kg) {
  const id = `${day}|${person}`;
  if (!kg) {
    delete state.weights[id];
    push("weights", { id }, true);
  } else {
    state.weights[id] = { person, day, kg };
    push("weights", { id, person, day, kg });
  }
  persist();
}

export function toggleItem(id) {
  const it = state.shopping.find((x) => x.id === id);
  if (!it) return;
  it.checked = !it.checked;
  push("shopping", { ...it });
  persist();
}

export function addItem(name, cat) {
  const it = { id: `c-${Date.now().toString(36)}`, name, cat, checked: false, custom: true, pos: 9999 };
  state.shopping.push(it);
  push("shopping", it);
  persist();
}

export function removeItem(id) {
  state.shopping = state.shopping.filter((x) => x.id !== id);
  push("shopping", { id }, true);
  persist();
}

export function resetShopping() {
  state.shopping.forEach((it) => {
    if (it.checked) { it.checked = false; push("shopping", { ...it }); }
  });
  persist();
}

// ---------- Mensa di Rebecca: menù vero dalla bacheca di casa ----------
// Risposta di menu.php: { data, menu: {Primo, Secondo, Contorno, ...} | null, stato, aggiornato }
export const mensaLive = !!MENSA_URL;
const mensaLoading = {};
export function fetchMensa(day) {
  if (!MENSA_URL || mensaLoading[day]) return;
  const cur = state.mensa[day];
  const age = cur ? Date.now() - cur.t : Infinity;
  if (cur && (cur.menu ? age < 6 * 3600e3 : age < 15 * 60e3)) return;
  mensaLoading[day] = true;
  fetch(`${MENSA_URL}?data=${encodeURIComponent(day)}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (j && j.data === day) {
        // non perdere un menù già salvato se ora la fonte non risponde
        if (j.menu || !cur?.menu) state.mensa[day] = { menu: j.menu || null, stato: j.stato || "", t: Date.now() };
        else state.mensa[day].t = Date.now();
        // tieni solo le ultime settimane
        const keys = Object.keys(state.mensa).sort();
        keys.slice(0, Math.max(0, keys.length - 40)).forEach((k) => delete state.mensa[k]);
        persist();
      }
    })
    .catch(() => {})
    .finally(() => { mensaLoading[day] = false; });
}

// Scambio della cena deciso guardando la mensa. value: piatto scelto, "keep" o null.
// Si salva nella tabella dei pasti come riga "famiglia", così lo vedono entrambi i telefoni.
export function setSwap(day, value) {
  const id = `${day}|famiglia|scambio`;
  if (value) {
    state.swaps[day] = value;
    push("meals", { id, person: "famiglia", day, meal: "scambio", status: "", note: value, event: "" });
  } else {
    delete state.swaps[day];
    push("meals", { id }, true);
  }
  persist();
}
