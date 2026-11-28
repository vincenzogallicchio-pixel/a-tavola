// Collegamento a Supabase, per condividere i dati tra il telefono di Vincenzo e quello di Rosangela.
// Lasciali vuoti e l'app funziona lo stesso, salvando tutto solo sul telefono.
// La "anon key" di Supabase è fatta per stare nel sito: i dati sono protetti dalle regole del database e dal login.

export const SUPABASE_URL = "https://nvznfvikwhxchmkemqur.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_Jl-XLnpk_CpIwF6ZI6O3sQ_UqQvfi2d";

// Indirizzo del menu.php della bacheca di casa (Kindle), che legge il menù vero della mensa di Rebecca.
// Esempio: "https://tuosito.it/menu.php". Se resta vuoto si usa il menù a rotazione scritto in data.js.
export const MENSA_URL = "https://www.goccediapiario.it/hub/dashboard/mensa-atavola.php";
