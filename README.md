# A tavola

L'app del piano alimentare di Vincenzo e Rosangela: un tocco a pasto, menù della settimana, lista della spesa condivisa e consigli per i giorni veri.

## Come è fatta

- `data.js`: menù, porzioni, colazioni, consigli e lista della spesa. Per cambiare un piatto si modifica solo questo file.
- `config.js`: indirizzo e chiave di Supabase. Se restano vuoti l'app salva tutto solo sul telefono.
- `supabase.sql`: le tabelle da creare su Supabase.
- `render.yaml`: le impostazioni per pubblicarla su Render come sito statico.

## 1. Supabase (i dati condivisi)

1. Crea un account su supabase.com e un nuovo progetto (regione: Europa).
2. Apri **SQL Editor**, incolla il contenuto di `supabase.sql` e premi **Run**.
3. In **Authentication > Users** premi **Add user** e crea due utenti: uno per Vincenzo e uno per Rosangela, con email e password.
4. In **Authentication > Sign In / Providers** disattiva **Allow new users to sign up**, così nessun altro può registrarsi.
5. In **Project Settings > API** copia **Project URL** e la chiave **anon public** e incollale in `config.js`.

Nota: sul piano gratuito Supabase mette in pausa i progetti senza attività per una settimana. Usando l'app ogni giorno non succede.

## 2. Render (l'app online)

1. Su render.com scegli **New > Static Site** e collega questo repository di GitHub.
2. Lascia vuoto il comando di build e metti `.` come cartella da pubblicare (oppure usa **New > Blueprint**, che legge `render.yaml`).
3. Dopo un paio di minuti Render ti dà un indirizzo tipo `a-tavola.onrender.com`.

## 3. Sull'iPhone

Apri l'indirizzo in **Safari**, tocca **Condividi > Aggiungi alla schermata Home**. Al primo avvio scegli chi sei e, se Supabase è collegato, entra con la tua email e password.
