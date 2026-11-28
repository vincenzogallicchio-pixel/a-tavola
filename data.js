// Contenuti dell'app: piano della dott.ssa Falvo adattato alla vita di tutti i giorni.
// Per cambiare il menù basta modificare questo file.

export const PEOPLE = {
  vincenzo: { name: "Vincenzo", initial: "V", color: "#2F6B4F" },
  rosangela: { name: "Rosangela", initial: "R", color: "#C8553D" },
};

export const PORTIONS = {
  vincenzo: { pasta: "60 g", pane: "50 g", legumi: "60 g", patata: "1 patata media", secondo: "porzione media" },
  rosangela: { pasta: "50 g", pane: "40 g", legumi: "50 g", patata: "1 patata piccola", secondo: "porzione un po' più piccola" },
};

export const BREAKFAST = {
  vincenzo: {
    title: "Tè col miele e toast",
    items: [
      "Tè con 15 g di miele (un cucchiaino colmo)",
      "Toast di pane integrale",
      "3 fette di affettato magro oppure 1 uovo",
      "1 cucchiaino di maionese oppure ¼ di avocado",
      "Un frutto, se riesci",
    ],
  },
  rosangela: {
    title: "Caffè e qualcosa di buono",
    items: [
      "Caffè senza zucchero",
      "2 fette biscottate integrali con marmellata light",
      "oppure yogurt bianco con 2 quadratini di fondente",
      "Brioche solo sabato e domenica",
    ],
  },
};

// 0 = domenica … 6 = sabato
// primo: "pasta" | "pane" | "legumi" | "patata" | "libero" | "famiglia"
export const WEEK = [
  {
    day: "Domenica",
    pranzo: { primo: "nessuno", dish: "Pranzo di famiglia", detail: "Dopo il pasto libero: per voi niente primo, solo secondo e tanta verdura", tags: [] },
    cena: { primo: "patata", dish: "Petto di pollo o tacchino", detail: "Purè al posto del pane, verdura a piacere", tags: ["bianca"] },
  },
  {
    day: "Lunedì",
    pranzo: { primo: "pasta", dish: "Pasta al pomodoro e salmone", detail: "Salmone in friggitrice ad aria, zucchine grigliate surgelate", tags: ["pesce"] },
    cena: { primo: "pane", dish: "Alette di pollo", detail: "In friggitrice ad aria. Carote e pomodorini", tags: ["bianca"] },
  },
  {
    day: "Martedì",
    pranzo: { primo: "pasta", dish: "Pasta con zucchine e pollo", detail: "Petto di pollo alla piastra, insalata in busta", tags: ["bianca"] },
    cena: { primo: "pane", dish: "Salsicce di pollo e tacchino", detail: "Broccoli surgelati", tags: ["bianca"] },
  },
  {
    day: "Mercoledì",
    pranzo: { primo: "pasta", dish: "Pasta con sgombro e pomodorini", detail: "Primo e secondo insieme. Finocchio crudo", tags: ["pesce", "scatola"] },
    cena: { primo: "pane", dish: "Fettina di pollo o tacchino", detail: "Insalata", tags: ["bianca"] },
  },
  {
    day: "Giovedì",
    pranzo: { primo: "legumi", dish: "Pasta e lenticchie, frittata", detail: "Frittata con 2 uova a testa, insalata", tags: ["uova"] },
    cena: { primo: "pane", dish: "Bastoncini di merluzzo", detail: "Al forno. Piselli surgelati", tags: ["pesce"] },
  },
  {
    day: "Venerdì",
    pranzo: { primo: "pasta", dish: "Pasta aglio, olio e pomodorini", detail: "Merluzzo surgelato in friggitrice, broccoli", tags: ["pesce"] },
    cena: { primo: "pane", dish: "Hamburger", detail: "Pomodori", tags: ["rossa"] },
  },
  {
    day: "Sabato",
    pranzo: { primo: "nessuno", dish: "Fettina di manzo e insalata", detail: "Niente pasta: stasera c'è il pasto libero", tags: ["rossa"] },
    cena: { primo: "libero", dish: "McDonald's con i bambini", detail: "Il pasto libero della settimana. Pasto prima e dopo senza primo", tags: ["libero"] },
  },
];

export const STATUSES = [
  { id: "ok", label: "In linea", short: "Ok", emoji: "✓" },
  { id: "meh", label: "Un po' fuori", short: "Fuori", emoji: "~" },
  { id: "free", label: "Pasto libero", short: "Libero", emoji: "★" },
  { id: "event", label: "Evento", short: "Evento", emoji: "◆" },
];

export const EVENTS = ["Compleanno", "Pizza", "Ospiti", "Mangiato fuori", "Sera di corsa"];

export const TIPS = [
  {
    id: "corsa",
    title: "Sera di corsa",
    text: "Alette e pastina e stop? Voi prendete alette e pane integrale, più una verdura che non si cucina: pomodorini, carote baby o finocchio. Tenetene sempre in frigo.",
  },
  {
    id: "mc",
    title: "McDonald's",
    text: "È il pasto libero che il piano concede ogni 7 giorni. Il pasto prima e quello dopo vanno senza primo.",
  },
  {
    id: "pizza",
    title: "Pizza o ospiti",
    text: "Se il pasto libero è già usato: pizza semplice (margherita o verdure), niente fritti come antipasto, un'insalata prima. Il giorno dopo si riparte normale.",
  },
  {
    id: "compleanni",
    title: "Compleanni dei bambini",
    text: "Una cosa sola: la fetta di torta oppure due pizzette. Sono tanti, non possono valere tutti come pasto libero.",
  },
  {
    id: "dolce",
    title: "Voglia di dolce",
    text: "Due quadratini di cioccolato fondente almeno al 75%. Il piano lo prevede come spuntino.",
  },
  {
    id: "fuori",
    title: "Mangiare fuori",
    text: "Un secondo con verdura, oppure un primo semplice con verdura. Il pane resta nel cestino.",
  },
  {
    id: "compensare",
    title: "Dopo uno sgarro",
    text: "Non saltare il pasto dopo per compensare. Si torna nel piano dal pasto successivo, e basta.",
  },
];

export const RULES = [
  "Ogni pasto: frutto, primo, secondo, verdura",
  "1 cucchiaino d'olio a testa per pasto",
  "Pesce almeno 4 volte a settimana",
  "Carne rossa al massimo 2 volte",
  "Uova: al massimo 6 tuorli a settimana",
  "Scatolame e affettati: al massimo 2 volte come secondo",
  "Almeno 2,5 litri d'acqua, lontano dai pasti",
  "Un'ora tra cena e letto",
];

export const SHOPPING = [
  { cat: "Frutta e verdura", items: [
    "Frutta di stagione, circa 28 pezzi",
    "Insalata in busta, 3 buste",
    "Pomodorini, 2 confezioni",
    "Carote, 1 kg",
    "Finocchi, 2",
    "Zucchine, 4",
    "Avocado, 2",
    "Limoni",
  ]},
  { cat: "Surgelati", items: [
    "Filetti di salmone, 2 porzioni",
    "Filetti di merluzzo, 2 porzioni",
    "Zucchine grigliate",
    "Broccoli",
    "Piselli",
  ]},
  { cat: "Carne, uova e affettati", items: [
    "Petto di pollo a fette, 2 confezioni",
    "Fettine di manzo, 1 confezione",
    "Uova, 6",
    "Affettato magro, 2-3 confezioni",
  ]},
  { cat: "Dispensa", items: [
    "Pasta integrale, 2 pacchi da 500 g",
    "Pane integrale in cassetta, 2 confezioni",
    "Fette biscottate integrali",
    "Lenticchie in scatola, 1 barattolo",
    "Sgombro al naturale, 2 scatolette",
    "Passata di pomodoro",
    "Olio extravergine d'oliva",
  ]},
  { cat: "Colazione", items: [
    "Tè e miele",
    "Marmellata a ridotto zucchero",
    "Yogurt bianco, 4 vasetti",
    "Cioccolato fondente 75%+",
    "Brioche, solo per il weekend",
  ]},
];
