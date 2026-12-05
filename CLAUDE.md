# Meal Planner – istruzioni per l'inserimento ricette

Questo file descrive come trasformare un libro, un ricettario, una pagina web o un testo incollato in una ricetta pronta da inserire nel foglio dati (Google Sheet, stesso schema di `mock/mock.xlsx`).
Per il resto del progetto (stack, avvio, deploy) vedi [README.md](README.md). Rispondi in italiano.

## Cosa produrre

Per ogni ricetta servono **righe in due fogli**, collegate da `id` / `ricettaId`:

### Foglio `Ricette` (una riga)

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

### Foglio `Ingredienti_Ricetta` (una riga per ingrediente)

| colonna | contenuto |
|---|---|
| `id` | identificativo univoco della riga |
| `ricettaId` | l'`id` della ricetta sopra |
| `ingrediente` | solo il nome (vedi "Nomi ingredienti") |
| `quantita` | numero; vuoto se "q.b." o non quantificabile |
| `unita` | **solo** `gr`, `kg`, `ml`, `lt`, `num.` |
| `nota` | dettagli: "a cubetti", "sciolto", "q.b.", "facoltativo", misura originale |

Non toccare gli altri fogli (`Spesa`, `Planner`, `Storico_Ingredienti`, `Impostazioni_*`, `Supermercati`): li gestisce l'app.

## Regole

### Nomi ingredienti
- Usa il nome già presente in `Impostazioni_Ingredienti` (confronto senza maiuscole/minuscole): così la voce eredita categoria ed emoji e si **unisce** alle voci uguali nella Lista della Spesa. Leggi quel foglio (o `mock/mock.xlsx` se lavori in locale; se non hai accesso, chiedi la lista all'utente) prima di scrivere i nomi.
- Una sola forma per ingrediente (es. "Pomodori", non "Pomodoro" in una ricetta e "Pomodori" in un'altra), coerente con quelle esistenti.
- Il nome non contiene quantità, unità o preparazione: "cipolla tritata" → `ingrediente` = `Cipolla`, `nota` = `tritata`.
- Ingredienti nuovi (assenti da `Impostazioni_Ingredienti`): scrivili comunque, ma elencali a parte nel report finale con una categoria proposta presa da `Impostazioni_Categorie`, così l'utente li aggiunge alle impostazioni.

### Quantità e unità
- Converti tutto in `gr`, `kg`, `ml`, `lt` o `num.` (pezzi). Il sistema unisce solo unità della stessa famiglia (gr/kg, ml/lt, num.).
- Conversioni di riferimento: 1 cucchiaio = 15 ml (liquidi); 1 cucchiaino = 5 ml; 1 bicchiere = 200 ml; 1 tazza = 240 ml; 1 cl = 10 ml; 1 dl = 100 ml; 1 oz ≈ 28 gr; 1 lb ≈ 454 gr. Per solidi misurati a cucchiai/tazze usa una stima ragionevole in `gr` e scrivi la misura originale in `nota` (es. `1 cucchiaio`).
- "q.b.", "un pizzico", "a piacere": `quantita` vuota, `unita` = `num.`, `nota` = il testo originale.
- Frazioni in decimali ("1/2" → 0.5). Nel foglio usa il formato numerico corretto per il locale del Google Sheet (con locale italiano il separatore decimale è la virgola); l'app accetta entrambi.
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
- `id` ricetta e `id` ingredienti devono essere univoci rispetto ai valori già presenti nei fogli: leggi gli id esistenti prima di sceglierli.
- Convenzione del mock: ricette `r1, r2, …` e ingredienti `i1, i2, …`. Continua la numerazione dal massimo esistente (non riempire buchi, non riusare id).
- Se l'utente inserisce le righe tramite l'app o l'Apps Script (`create`), l'`id` viene assegnato automaticamente e non va fornito.

## Se la fonte non è leggibile

- **Link**: scaricalo e leggi solo il contenuto della ricetta (ignora commenti, pubblicità, storia dell'autore). Se la pagina è bloccata o non contiene la ricetta, **chiedi** all'utente di incollare il testo; non ricostruire la ricetta a memoria.
- **Foto/PDF di un libro**: trascrivi solo ciò che leggi. Parole illeggibili o quantità incerte vanno nel report come "da verificare", non indovinate.
- Più ricette nella stessa fonte: produci una ricetta per volta, con id consecutivi, e chiedi quali inserire se non è chiaro.

## Formato della risposta

Consegna, nell'ordine:

1. **Ricette** – tabella con le colonne del foglio `Ricette`, pronta da incollare. Il campo `procedimento` va racchiuso tra doppi apici con i passaggi separati da a capo (come in un CSV/TSV valido); in alternativa, se l'utente lo preferisce, JSON.
2. **Ingredienti_Ricetta** – tabella con le colonne del foglio omonimo, una riga per ingrediente.
3. **Report** – brevi punti su: ingredienti nuovi da aggiungere a `Impostazioni_Ingredienti` (con categoria proposta), stime fatte (porzioni, conversioni di misura), dati mancanti o incerti, scelta del `tipo` se ambigua.

Non scrivere sul foglio reale senza richiesta esplicita dell'utente: prepara i dati e fermati.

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
