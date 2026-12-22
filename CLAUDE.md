# Meal Planner – istruzioni per l'inserimento ricette

Questo file descrive come trasformare un libro, un ricettario, una pagina web o un testo incollato in una ricetta pronta da inserire nel database dell'app (PostgreSQL su Neon; le tabelle hanno lo stesso schema dei fogli di `mock/mock.xlsx`, che è lo storico dell'ex Google Sheet, usato solo da `server/import_xlsx.py`).
Per il resto del progetto (stack, avvio, deploy) vedi [README.md](README.md). Nel database i fogli sono tabelle: `Ricette`→`ricette`, `Ingredienti_Ricetta`→`ingredienti_ricetta`, `Impostazioni_Ingredienti`→`impostazioni_ingredienti`, `Impostazioni_Categorie`→`impostazioni_categorie`, `Impostazioni_TipiPasto`→`impostazioni_tipipasto` (colonne con gli stessi nomi, camelCase tra virgolette: `"ricettaId"`, `"fotoStep"`). Rispondi in italiano.

## Cosa produrre

Per ogni ricetta servono **righe in due tabelle**, collegate da `id` / `ricettaId`:

### Tabella `Ricette` (una riga)

| colonna | contenuto |
|---|---|
| `id` | identificativo univoco della ricetta (vedi "Identificativi") |
| `titolo` | titolo della ricetta, senza virgolette né punto finale |
| `tipo` | **uno dei nomi in `Impostazioni_TipiPasto`** (nel mock: Colazione, Antipasto, Primo, Secondo, Contorno, Zuppa, Dolce, Cocktail). Se nessuno calza, scegli il più vicino e segnalalo |
| `porzioni` | numero intero di persone per cui sono scritte le quantità |
| `procedimento` | un passaggio per riga (vedi "Procedimento") |
| `foto` | lascia vuoto (le foto si caricano dall'app) |
| `fonte` | URL se la ricetta viene da un link; altrimenti `Titolo libro, Autore, p. N` o una descrizione breve |
| `fotoStep` | lascia vuoto |
| `base` | `false` per le ricette, `true` per le preparazioni base (vedi sotto) |

### Tabella `Ingredienti_Ricetta` (una riga per ingrediente)

| colonna | contenuto |
|---|---|
| `id` | identificativo univoco della riga |
| `ricettaId` | l'`id` della ricetta sopra |
| `ingrediente` | solo il nome (vedi "Nomi ingredienti") |
| `quantita` | numero; vuoto se "q.b." o non quantificabile |
| `unita` | **solo** `gr`, `kg`, `ml`, `lt`, `num.` |
| `nota` | dettagli: "a cubetti", "sciolto", "q.b.", "facoltativo", misura originale |
| `preparazioneId` | vuoto per un ingrediente normale; `id` della preparazione base se la riga è una preparazione (vedi sotto) |

Non toccare le altre tabelle (`Spesa`, `Planner`, `Storico_Ingredienti`, `Impostazioni_*`, `Supermercati`, `users`, `photos`): le gestisce l'app.

## Preparazioni base

Una preparazione base (ragù, besciamella, pasta frolla…) è una riga di `Ricette` con `base` = `true`: ha ingredienti e procedimento propri, `tipo` vuoto, e non compare nel Planner. Una ricetta la usa con una riga in `Ingredienti_Ricetta` che ha `preparazioneId` = `id` della preparazione, `ingrediente` = titolo della preparazione, `unita` = `num.` e `quantita` = **dosi** (1 = la preparazione così com'è scritta, 0.5 = metà, 2 = doppia). La lista della spesa usa gli ingredienti della preparazione, non la voce "Ragù".

- Se la fonte contiene una preparazione di base (anche descritta nella stessa pagina), produci prima la preparazione (`base` = `true`), poi la ricetta che la richiama. Se la preparazione esiste già nel database (chiedi `select id, titolo from ricette where base`), non duplicarla: collegala.
- Le `porzioni` della preparazione sono quelle per cui sono scritte le sue quantità; se la ricetta ne usa una quantità diversa, esprimila in dosi (es. serve metà ragù → `quantita` = 0.5).
- Le preparazioni vanno inserite prima delle ricette che le usano; nell'SQL usa id espliciti per poterle referenziare.

## Regole

### Nomi ingredienti
- Usa il nome già presente in `Impostazioni_Ingredienti` (confronto senza maiuscole/minuscole): così la voce eredita categoria ed emoji e si **unisce** alle voci uguali nella Lista della Spesa. Il dato aggiornato è nel database; `mock/mock.xlsx` può essere obsoleto. Non hai accesso al database: chiedi all'utente la lista (`select nome, categoria from impostazioni_ingredienti`) e, se non può, usa `mock/mock.xlsx` dichiarando che potrebbe non essere aggiornato.
- Una sola forma per ingrediente (es. "Pomodori", non "Pomodoro" in una ricetta e "Pomodori" in un'altra), coerente con quelle esistenti.
- Il nome non contiene quantità, unità o preparazione: "cipolla tritata" → `ingrediente` = `Cipolla`, `nota` = `tritata`.
- Ingredienti nuovi (assenti da `Impostazioni_Ingredienti`): scrivili comunque, ma elencali a parte nel report finale con una categoria proposta presa da `Impostazioni_Categorie`, così l'utente li aggiunge alle impostazioni (nel report includi anche le `insert into impostazioni_ingredienti (id, nome, categoria, emoji) values (gen_random_uuid()::text, ...)` pronte).

### Quantità e unità
- Converti tutto in `gr`, `kg`, `ml`, `lt` o `num.` (pezzi). Il sistema unisce solo unità della stessa famiglia (gr/kg, ml/lt, num.).
- Conversioni di riferimento: 1 cucchiaio = 15 ml (liquidi); 1 cucchiaino = 5 ml; 1 bicchiere = 200 ml; 1 tazza = 240 ml; 1 cl = 10 ml; 1 dl = 100 ml; 1 oz ≈ 28 gr; 1 lb ≈ 454 gr. Per solidi misurati a cucchiai/tazze usa una stima ragionevole in `gr` e scrivi la misura originale in `nota` (es. `1 cucchiaio`).
- "q.b.", "un pizzico", "a piacere": `quantita` vuota, `unita` = `num.`, `nota` = il testo originale.
- Frazioni in decimali ("1/2" → 0.5). Nelle tabelle e nell'SQL usa il punto come separatore decimale (`0.5`).
- Non inventare quantità mancanti: se la fonte non le dà, lascia vuoto e segnalalo nel report.

### Porzioni
- `porzioni` = persone indicate dalla fonte. Se la fonte dà una resa diversa (es. "12 biscotti", "una teglia"), stima le persone, scrivilo nel report e **non** nascondere la stima.
- Se non c'è alcuna indicazione, usa 4 e segnalalo.

### Procedimento
- Un passaggio per riga, **nessuna riga vuota**, nessuna numerazione ("1.", "Step 1") né elenchi puntati: l'app numera da sola.
- Ogni passaggio su **una sola riga** (niente a capo interni).
- Italiano, forma imperativa o infinito, frasi brevi ma complete: includi tempi, temperature e indicazioni di cottura della fonte.
- Raggruppa operazioni banali consecutive; separa i momenti distinti (preparazione, cottura, riposo, impiattamento).
- Riscrivi con parole tue: non copiare lunghi brani testuali da libri o siti. Gli elenchi di ingredienti e quantità sono dati e si riportano fedelmente.

### Fonte
- Link: scrivi l'URL completo (l'app lo rende cliccabile).
- Libro/ricettario: `Titolo, Autore, p. N`. Se l'utente ha dato un nome per la raccolta, usa quello.

### Identificativi
- `id` ricetta e `id` ingredienti devono essere univoci rispetto ai valori già presenti nel database: chiedi all'utente il massimo esistente (es. `select max(substring(id from 2)::int) from ricette where id ~ '^r[0-9]+$'`, idem per `i` su `ingredienti_ricetta`) prima di sceglierli.
- Convenzione del mock: ricette `r1, r2, …` e ingredienti `i1, i2, …`. Continua la numerazione dal massimo esistente (non riempire buchi, non riusare id).
- Le righe create dall'app (o via API `create`) ricevono un UUID automatico; gli id `r`/`i` valgono solo per gli inserimenti via SQL e non collidono con gli UUID.

## Se la fonte non è leggibile

- **Link**: scaricalo e leggi solo il contenuto della ricetta (ignora commenti, pubblicità, storia dell'autore). Se la pagina è bloccata o non contiene la ricetta, **chiedi** all'utente di incollare il testo; non ricostruire la ricetta a memoria.
- **Foto/PDF di un libro**: trascrivi solo ciò che leggi. Parole illeggibili o quantità incerte vanno nel report come "da verificare", non indovinate.
- Più ricette nella stessa fonte: produci una ricetta per volta, con id consecutivi, e chiedi quali inserire se non è chiaro.

## Formato della risposta

Consegna, nell'ordine:

1. **Ricette** – tabella con le colonne della tabella `Ricette`, per controllo. Il campo `procedimento` ha i passaggi separati da a capo.
2. **Ingredienti_Ricetta** – tabella con le colonne della tabella omonima, una riga per ingrediente.
3. **SQL** – blocco unico, in una transazione (`begin; ... commit;`), pronto da incollare nello SQL Editor di Neon: una `insert` in `ricette` e una in `ingredienti_ricetta`. Stringhe tra apici singoli (apice interno raddoppiato `''`), `procedimento` con i passaggi separati da a capo reali, valori vuoti come `null`, `quantita` e `porzioni` con il punto decimale, `foto`/`"fotoStep"` a `null`. Colonne camelCase tra virgolette doppie.
4. **Report** – brevi punti su: ingredienti nuovi da aggiungere a `Impostazioni_Ingredienti` (con categoria proposta), stime fatte (porzioni, conversioni di misura), dati mancanti o incerti, scelta del `tipo` se ambigua.

Non scrivere sul database reale senza richiesta esplicita dell'utente: prepara i dati e fermati.

## Controllo finale (prima di consegnare)

- [ ] `tipo` presente in `Impostazioni_TipiPasto`
- [ ] `porzioni` è un intero ≥ 1
- [ ] ogni riga ingrediente ha `ricettaId` uguale all'`id` della ricetta
- [ ] `unita` ∈ {`gr`, `kg`, `ml`, `lt`, `num.`}
- [ ] nessun nome ingrediente con quantità/unità/preparazione dentro
- [ ] nessun ingrediente duplicato nella stessa ricetta (se compare due volte, ad es. "sale" nell'impasto e nel condimento, unisci le quantità o differenzia con `nota`)
- [ ] id univoci rispetto a quelli già nei fogli
- [ ] `procedimento` senza numerazione né righe vuote; ogni passaggio su una riga
- [ ] `foto` e `fotoStep` vuoti
- [ ] `base` valorizzato (`false`/`true`); le righe con `preparazioneId` puntano a una preparazione con `base` = `true`, con `unita` = `num.`
