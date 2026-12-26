<div align="center">

<img src="../icon.svg" alt="Logo Oral Exam Studio" width="76" height="76">

# Oral Exam Studio

### **Gira una domanda. Proiettala sul palco. Valuta con un clic.**
*Estrazione casuale · proiezione indipendente per gli studenti · valutazione in un tocco, direttamente nel browser*

[English](../README.md) · **Italiano** · [Tiếng Việt](README.vi.md)

<p>
  <a href="https://oral-studio.netlify.app/"><img src="https://img.shields.io/badge/App online-oral--studio.netlify.app-1D4ED8?style=for-the-badge&logo=netlify&logoColor=white" alt="Prova online su Netlify"></a>
  <a href="https://oral-studio.netlify.app/?demo=1"><img src="https://img.shields.io/badge/Prova demo-Sandbox Studio-047857?style=for-the-badge" alt="Prova la sandbox dimostrativa"></a>
  <a href="https://oral-studio.netlify.app/roulette.html?demo=1"><img src="https://img.shields.io/badge/Giro rapido-Ruotina-b45309?style=for-the-badge" alt="Prova la ruotina a schermo unico"></a>
</p>

<p>
  <a href="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml"><img src="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="../CHANGELOG.md"><img src="https://img.shields.io/badge/version-2.1.0-2456C4.svg" alt="Versione 2.1.0"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-1e293b.svg" alt="Licenza: MIT"></a>
  <a href="#architettura"><img src="https://img.shields.io/badge/dependencies-0%20runtime-16734b.svg" alt="Dipendenze a runtime: 0"></a>
  <a href="#verifica--suite-di-test"><img src="https://img.shields.io/badge/tests-node%3Atest-171717.svg" alt="Test runner: node:test"></a>
  <a href="#sicurezza--garanzie-di-equità"><img src="https://img.shields.io/badge/CSP-script--src%20'self'-172033.svg" alt="CSP: Strict Self"></a>
  <a href="SELF_HOSTING.md"><img src="https://img.shields.io/badge/PWA-offline--first-262626.svg" alt="PWA: Offline First"></a>
</p>

<p>
  <a href="https://oral-studio.netlify.app/"><b>Prova l'app online</b></a> ·
  <a href="#panoramica">Panoramica</a> ·
  <a href="#demo-di-estrazione">Demo</a> ·
  <a href="#tour-visivo">Tour visivo</a> ·
  <a href="#novità-dicembre-2026">Novità</a> ·
  <a href="#avvio-rapido">Avvio rapido</a> ·
  <a href="#scorciatoie-da-tastiera">Scorciatoie</a> ·
  <a href="#architettura">Architettura</a> ·
  <a href="#sicurezza--garanzie-di-equità">Sicurezza</a>
</p>

<br>

<img src="screenshots/social-preview.png" alt="Oral Exam Studio — la copertina Manga Editorial ricostruita con illustrazioni a risoluzione nativa e logotipo vettoriale" width="940">

<br>
<sub><b>La copertina ricostruita:</b> illustrazioni a risoluzione nativa mai ingrandite, un logotipo vettoriale tracciato a mano e accesso in un clic a ogni schermata. La coppia A/B viene bloccata prima dell'estrazione, la domanda proiettata per gli studenti non contiene risposte e i voti ufficiali si registrano con un solo clic.</sub>

</div>

---

## Panoramica

Molti esami orali universitari si tengono ancora con un registro cartaceo, un foglio di calcolo, un PDF statico di domande e il cronometro del telefono. **Oral Exam Studio** sostituisce questo fragile impianto con un **centro di controllo d'esame locale-first, senza dipendenze**, che gira interamente nel browser del docente: nessun account, nessun database cloud e nessuna connessione richiesta in aula.

| Problema degli esami orali tradizionali | Come lo risolve Oral Exam Studio |
| :--- | :--- |
| **Domande ripetute e mescolatura manuale** | **Estrazioni crittograficamente casuali e senza ripetizioni** (`roulette-core.js`): un sacchetto mescolato per corso, le domande importate si fondono nel ciclo in corso in posizioni casuali, coppie A/B uniformi per famiglia (`choosePair`) e una **capacità garantita** (`capacity`) che non promette mai oltre il possibile. |
| **Studenti che sbirciano le griglie del docente** | Isolamento architetturale stretto: `projector.html` non importa mai `core.js`, `db.js` né la banca domande — riceve solo DTO senza risposte via `publicProjection()`. Le risposte attese vivono solo nei pannelli del docente (`Chỉ giảng viên · Không hiện trên màn chiếu`). |
| **Valutazione lenta a più campi sotto pressione** | **Valutazione rapida in un clic** (`/5` per domanda o `/10` combinato) con distribuzione senza perdite `splitQuestionScore()` nelle griglie `2/2/1`. |
| **Dati locali difficili da gestire e da annullare** | **Controlli di azzeramento con anteprima esatta di cosa viene cancellato e cosa conservato** per la banca, il registro, lo storico delle estrazioni, un esame o l'intero corso — riuniti in `Cài đặt & sao lưu`, ogni passo distruttivo richiede conferma e viene registrato. |
| **Sincronizzazione tra finestre che si rompe** | Sincronizzazione nello stesso browser via `BroadcastChannel` + `localStorage` tra Studio e proiettore, in un solo profilo e una sola origine — nessun relay di rete né API server. |
| **Wi-Fi dell'aula fragile e vincoli ai servizi** | Zero dipendenze npm a runtime, transazioni atomiche IndexedDB, Service Worker offline-first (`sw.js`) ed esportazioni JSON/CSV/XLSX verificabili (risposte opzionali). |

### Tre schermate sincronizzate

| Schermata | File d'ingresso | Ruolo e capacità |
| :--- | :--- | :--- |
| **Studio del docente (Home)** | [`index.html`](../index.html) | **Centro di controllo accademico completo.** Gestisce banche domande multi-corso, registri studenti, sessioni d'esame, estrazioni A/B, **valutazione rapida `/5` & `/10` in un clic**, dettaglio griglie `2/2/1`, pannelli risposte riservati al docente, controlli di azzeramento, analisi, modelli, backup JSON verificabili e tema Chiaro/Scuro sincronizzato. |
| **Ruotina a schermo unico** | [`roulette.html`](../roulette.html) | **Estrazione immediata in aula.** Tre colonne (`Bài · Mức độ · Mã`) girano su un sacchetto senza ripetizioni e trasmettono `rollCue` senza domanda alla Schermata 2. Include ricerca live (`/`), modalità cinema (`F`, nasconde le risposte del docente), timer (`T`), lettura vocale del browser (**OFF per impostazione predefinita**), importazione JSON/CSV/XLSX, controlli di azzeramento per banca, ciclo e storico, e modalità **Dùng thử**. |
| **Proiettore palco studente** | [`projector.html`](../projector.html) | **Schermo per l'aula senza risposte, con tema chiaro e scuro.** Mostra la sequenza a tre colonne, la domanda corrente, il controllo autonomo **`↻ Rút câu mẫu`**, **`Tự động đọc: TẮT`** (OFF per impostazione predefinita) e l'interruttore sincronizzato **`Giao diện: Sáng / Tối`**. Un'apertura diretta mostra un esempio locale o lo stato d'attesa. |

La copertina di [`index.html`](../index.html) apre per prima: una pagina Manga Editorial con illustrazioni a risoluzione nativa, la guida rapida integrata e l'accesso diretto a ogni schermata, in entrambi i temi.

---

## Demo di estrazione

<div align="center">

<img src="screenshots/draw.gif" alt="Oral Exam Studio — sequenza di estrazione a tre colonne" width="840">

<br>
<sub><b>Estrazione in aula:</b> tre colonne mostrano lezione, argomento e codice domanda mentre la coppia viene bloccata. Il proiettore non mostra mai la domanda con le risposte. <code>Space</code> salta l'animazione e <code>prefers-reduced-motion</code> ferma i rulli all'istante.</sub>

</div>

<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/08-draw-sequencer-light.png" alt="Sequencer di estrazione nel tema chiaro"><br>
      <sub><b>Tema chiaro</b> — Superfici di carta calda, colonne di estrazione nitide, avanzamento visibile e controlli discreti.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/09-draw-sequencer-dark.png" alt="Sequencer di estrazione nel tema scuro"><br>
      <sub><b>Tema scuro</b> — Stessi controlli e stesse informazioni su superfici scure, stato del tema sincronizzato, con <code>Bỏ qua Space</code>.</sub>
    </td>
  </tr>
</table>

---

## Tour visivo

<div align="center">

<img src="screenshots/00-cover.png" alt="La copertina ricostruita di Oral Exam Studio nel tema scuro" width="840"><br>
<sub><b>0. Copertina / Landing (<code>index.html</code>)</b> — La copertina Manga Editorial ricostruita, qui nel tema scuro: illustrazioni a risoluzione nativa, logotipo vettoriale tracciato a mano, il marchio favicon con il nome dello studio e l'accesso in un clic a Studio, Ruotina e Proiettore.</sub>

</div>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/01-roulette.png" alt="Ruotina a schermo unico"><br>
      <sub><b>1. Ruotina a schermo unico (<code>roulette.html</code>)</b> — Tre colonne tranquille, scorciatoie (<code>Space</code>, <code>/</code>), contatore di ciclo senza ripetizioni (<code>Còn N/80 câu trong vòng</code>), selettore tema e ricerca nella banca.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/02-question.png" alt="Scheda domanda estratta con pannello risposte del solo docente"><br>
      <sub><b>2. Domanda estratta &amp; pannello risposte riservato</b> — Mostra i chip bloccati, lo scenario di supporto e i punti chiave attesi etichettati <b>Chỉ giảng viên · Không hiện trên màn chiếu</b> (invisibili al proiettore per costruzione).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/04-studio.png" alt="Panoramica Studio e checklist di preparazione"><br>
      <sub><b>3. Panoramica Studio &amp; preparazione (<code>index.html#home</code>)</b> — Stato del corso e dell'esame, azioni <b>Quay dùng thử</b> &amp; <b>Dùng thử</b>, avanzamento della classe e coda d'attesa.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/07-exam-grading.png" alt="Console d'esame e valutazione in un clic"><br>
      <sub><b>4. Console d'esame &amp; valutazione in un clic (<code>index.html#exam</code>)</b> — Macchina a stati esplicita, selettore modalità (<code>Tức thì · Cân bằng · Sân khấu</code>), pannelli risposte del docente e valutazione rapida <code>/5</code> &amp; <code>/10</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/05-projector.png" alt="Proiettore studente senza risposte"><br>
      <sub><b>5. Proiettore palco studente (<code>projector.html</code>)</b> — Palco della domanda senza risposte, con il riepilogo dell'estrazione confermato, <code>↻ Rút câu mẫu</code>, <code>Tự động đọc: TẮT</code> (predefinito) e tema sincronizzato.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/03-question-list.png" alt="Banca domande e copertura degli argomenti"><br>
      <sub><b>6. Banca domande &amp; copertura (<code>index.html#bank</code>)</b> — Raggruppa per lezione, argomento, elenco o A/B; ispeziona i badge risposte opzionali (<code>Có đáp án</code>); deduplica i testi; importa JSON/CSV/XLSX.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="screenshots/06-mobile.png" alt="Layout mobile della domanda estratta" width="300"><br>
  <sub><b>Layout mobile (<code>390×850</code>)</b> — La scheda domanda e le informazioni di estrazione si riorganizzano per telefono o tablet senza cambiare il flusso d'aula.</sub>
</div>

---

## Novità (dicembre 2026)

### Copertina Manga Editorial ricostruita

- **Nitida a risoluzione nativa.** Le illustrazioni sono ritagliate alla dimensione in pixel nativa e mai ingrandite a 1×; le versioni `-hd` (Lanczos + unsharp) servono gli schermi 1.5× con precisione.
- **Logotipo vettoriale tracciato a mano.** Il titolo a pennello è un vero vettore (`app/wordmark.js`): resta nitido a ogni zoom e segue inchiostro e vermiglio del tema.
- **Marchio favicon con nome.** Ogni barra dell'app abbina il marchio favicon al nome dello studio in Lora.
- **Una vera pagina d'ingresso.** Barra della copertina fissa, schede di funzioni, guida rapida integrata e accesso diretto a ogni schermata — chiaro e scuro.

### Controlli di azzeramento

- **Cinque azioni di azzeramento con ambito preciso**, riunite in **`Cài đặt & sao lưu`**: svuotare la banca domande, il registro, lo storico delle estrazioni, azzerare un esame o l'intero corso.
- **Ogni azione mostra in anteprima cosa viene cancellato e cosa conservato** — ad esempio, svuotare il registro conserva gli studenti con tentativi già registrati, per proteggere i voti.
- **L'azzeramento del corso richiede di digitare `XOA` e scarica automaticamente un backup di annullamento prima di procedere**; ogni passo distruttivo è scritto nel registro di controllo.

### Selezione casuale verificata

- **Casualità crittograficamente uniforme.** Ogni indice casuale deriva da `crypto.getRandomValues` con rejection sampling — nessun bias di modulo in alcun percorso di estrazione.
- **Cicli senza ripetizioni che sopravvivono ai ricaricamenti.** Il sacchetto persiste per corso (`Còn N câu trong vòng`); le domande importate si fondono nel ciclo in corso **in posizioni casuali** (`mergeIntoBag`), mai come coda in ordine di file.
- **Coppie eque per famiglia.** `choosePair` estrae coppie uniformi per famiglia e non riutilizza mai una famiglia di domande nello stesso tentativo.
- **Capacità onesta.** `capacity` riporta **`Cặp được bảo đảm`** — un limite inferiore garantito calcolato sulle famiglie consumate, non una stima ottimistica: zero sovrastime in un audit brute-force su 5.000 banche.
- **Dimostrato a runtime.** Profili browser appena creati hanno estratto sequenze diverse, non sequenziali e senza ripetizioni; sei studenti d'esame hanno estratto 12 identificativi di domanda tutti distinti.

Vedi [CHANGELOG.md](../CHANGELOG.md) per il registro completo delle versioni.

---

## Novità nella v2.1.0

### Komorebi Classroom

- **Un'unica fonte di design.** Tutte e quattro le pagine usano il foglio di stile a token [`app/styles.css`](../app/styles.css). Carta washi calda, inchiostro sumi, vermiglio contenuto e ampi spazi sostengono la leggibilità in aula.
- **Controlli più silenziosi.** Etichette decorative, sopracciglia inglesi ripetute, tag verticali e linee di velocità sono stati rimossi. Le azioni d'esame restano visibili senza competere con la domanda.
- **Illustrazioni originali al posto giusto.** L'illustrazione campestre appare solo nella panoramica vuota dello Studio. Banca, esame, ruotina e proiettore tengono l'attenzione sul contenuto.
- **Temi chiaro e scuro adattivi.** Studio, Ruotina e Proiettore condividono la stessa scelta di tema e si adattano a desktop, tablet e telefono.
- **Compatibilità per pagine in cache.** Il generato [`app/shell.css`](../app/shell.css) è solo un piccolo import per l'HTML in cache più vecchio. Le nuove pagine caricano `app/styles.css` direttamente.

### Confini del proiettore

- **Ambiti per corso e demo.** Canali e stato del proiettore sono limitati per corso e modalità demo. I payload di un altro ambito vengono rifiutati.
- **Nessuna domanda stantia all'apertura diretta.** Senza un token docente attivo, il proiettore mostra un esempio locale o lo stato d'attesa; non recupera una vecchia domanda dallo storage.
- **Sincronizzazione stesso browser, stessa origine.** Studio, Ruotina e Proiettore comunicano tramite `BroadcastChannel` con ambito e `localStorage` della stessa origine. Nessun relay di rete, nessuna sincronizzazione tra dispositivi, nessuna API server.
- **Proiezione senza risposte.** Il proiettore riceve solo il DTO consentito della domanda. Non importa né `core.js`, né `db.js`, né la banca domande.

### Affidabilità e ripristino

- **Le scritture fallite conservano la selezione corrente** e non mostrano un messaggio di successo.
- **Il corso selezionato persiste** passando tra Studio e Ruotina.
- **Hash URL della Ruotina malformati** aprono uno stato recuperabile invece di lanciare un errore.
- **I backup della Ruotina usano l'esportazione v2 protetta** con checksum del contenuto e verifica al ripristino.
- **Aggiornamenti del Service Worker a fasi** — la cache installata continua a servire mentre il nuovo worker attende la conferma dell'operatore. L'app non cambia versione durante un tentativo in corso.

### Semantica di tastiera e finestre di dialogo

- **La tavolozza dei comandi usa la semantica combobox e listbox.** L'opzione attiva è identificata con `aria-activedescendant` e `aria-selected`. Frecce, Enter ed Escape hanno un comportamento esplicito.
- **Le finestre di dialogo native contengono il focus da tastiera** e lo restituiscono al controllo che le ha aperte alla chiusura.

---

## Prova online (demo ospitata)

Nessuna installazione: apri l'app statica ospitata in un browser moderno (tutti i dati restano nell'IndexedDB del tuo browser):

| Schermata | URL live | Scopo |
| :--- | :--- | :--- |
| **Studio (Home)** | <https://oral-studio.netlify.app/> | Studio docente completo (`Tổng quan kỳ thi`, registro, banca, console d'esame, valutazione in un clic) |
| **Sandbox dimostrativa** | <https://oral-studio.netlify.app/?demo=1> | Spazio demo isolato con studenti sintetici e banca iniziale |
| **Ruotina (demo)** | <https://oral-studio.netlify.app/roulette.html?demo=1> | Estrazione per l'aula (`Space` per girare, `/` per cercare) |
| **Proiettore studente** | <https://oral-studio.netlify.app/projector.html#screen-demo> | Schermo senza risposte con temi chiaro e scuro |

---

## Avvio rapido (self-hosting)

Richiede **Node.js 18+** (o Python 3.9+ via `start_server.py` in modalità statica). Zero pacchetti esterni da installare.

```bash
git clone https://github.com/kotobuki09/oral-exam-studio.git
cd oral-exam-studio
npm start
```

Apri **<http://localhost:3000/>** per lo **Studio** (cambia porta con `PORT=8080 npm start`). Per impostazione predefinita il server locale si lega solo all'interfaccia loopback (`127.0.0.1`), quindi è raggiungibile solo da questa macchina. Apri:

- **Studio docente**: `http://localhost:3000/` (o `http://localhost:3000/?demo=1` per la modalità prova)
- **Ruotina (giro rapido / prova)**: `http://localhost:3000/roulette.html?demo=1`
- **Proiettore** (sincronizzato nello stesso browser): `http://localhost:3000/projector.html#screen-demo`

```bash
npm test          # Esegue i test unitari, di sicurezza e d'integrazione (node:test)
npm run build     # Genera il sito statico di produzione in dist/ e timbra la cache sw.js
npm run verify    # Gate completo: npm test + npm run build + audit dati pubblici
```

> [!NOTE]
> Apri sempre l'app via `http://` o `https://` (mai `file://`): IndexedDB, moduli ES e Service Worker richiedono un'origine standard.
>
> La lettura automatica del proiettore è **OFF** per impostazione predefinita (`Tự động đọc: TẮT`) e usa le voci `SpeechSynthesis` del browser. Nessun proxy TTS lato server, nessun token leggibile dal client, nessuna chiave di provider.

---

## Scorciatoie da tastiera

| Contesto | Tasto | Azione |
| :--- | :--- | :--- |
| **Ruotina (`roulette.html`)** | `Space` | Gira ed estrae la prossima domanda senza ripetizioni |
| **Ruotina (`roulette.html`)** | `/` | Porta il focus sulla ricerca della banca domande |
| **Ruotina (`roulette.html`)** | `F` | Attiva/disattiva la **modalità cinema** (nasconde le risposte del docente) |
| **Ruotina (`roulette.html`)** | `T` | Avvia o alterna il timer di 2 minuti |
| **Proiettore (`projector.html`)** | `Space` | Salta subito la sequenza e mostra la scheda domanda |
| **Proiettore (`projector.html`)** | `A` | Alterna la lettura vocale (**OFF per impostazione predefinita**) |
| **Studio (`index.html`)** | `Ctrl + K` / `⌘ + K` | Apre la tavolozza dei comandi (salta tra viste e strumenti) |
| **Console d'esame (`index.html#exam`)** | `Space` | Avvia o mette in pausa il timer di risposta |
| **Console d'esame (`index.html#exam`)** | `R` | Estrae la coppia, o rivela la Domanda 2 quando la coppia è già bloccata |
| **Console d'esame (`index.html#exam`)** | `1` / `2` | Passa tra Domanda 1 e Domanda 2 |
| **Console d'esame (`index.html#exam`)** | `N` | Passa allo studente successivo |
| **Finestra della sequenza** | `Esc` | Salta subito l'animazione senza alterare l'estrazione confermata |

---

## Flusso di valutazione in un clic

```text
┌──────────────────────┐     ┌──────────────────────┐     ┌───────────────────────────┐
│  1. Scegli studente  │ ──▶ │  2. Estrai e blocca  │ ──▶ │  3. Proietta la domanda   │
│  Dalla coda di classe│     │  A/B commit su IDB    │     │  Senza risposte su Sch. 2 │
└──────────────────────┘     └──────────────────────┘     └───────────────────────────┘
                                                                            │
┌──────────────────────┐     ┌──────────────────────┐                    ▼
│  5. Concludi e next  │ ◀── │  4. Valuta in un clic │ ◀──────────────────┘
│  Voto /10 ufficiale  │     │  Tocca /5 o /10 unito │
└──────────────────────┘     └──────────────────────┘
```

1. **Scegli studente**: prendi il prossimo candidato dal registro o premi **Sinh viên tiếp →**.
2. **Estrai e blocca la coppia**: premi **BẮT ĐẦU RÚT ĐỀ**. La Domanda A e la Domanda B vengono scelte e bloccate atomicamente in IndexedDB **prima** che un qualsiasi fotogramma d'animazione venga eseguito.
3. **Proietta e presenta**: lo studente legge la domanda su `projector.html` (o la ascolta con la sintesi vocale del browser).
4. **Valuta in un clic**: premi un punteggio `/5` per domanda — oppure un `/10` combinato per valutare l'intero tentativo. Apri **Gợi ý tiêu chí & chấm chi tiết 2/2/1** solo quando vuoi la griglia completa.
5. **Concludi e avanza**: premi **Chốt điểm & sang SV tiếp →** per fissare il voto `/10` ufficiale e mettere in coda automaticamente il prossimo studente non valutato.

---

## Porta le tue domande

La repository pubblica include una **banca iniziale sintetica di 80 domande** (`data/demo-bank.json`). Carica la banca del tuo corso in pochi secondi:

1. Premi **Nạp câu hỏi** su `roulette.html` o apri **Ngân hàng câu hỏi → Nhập ngân hàng** nello Studio (`index.html`).
2. Scegli un file `.json`, `.csv` o `.xlsx` (i modelli pronti sono in [`templates/`](../templates/) o nella scheda **Biểu mẫu**). **Risposte attese e griglie sono opzionali** — la banca funziona anche senza risposte.
3. Ispeziona l'anteprima di validazione dal vivo (domande accettate, gestione dei duplicati e note).
4. Conferma l'importazione. Le domande caricate sono subito `APPROVED` e si fondono nel ciclo senza ripetizioni **in posizioni casuali**: nessuna importazione diventa una coda prevedibile.

Vedi [`ADDING_QUESTIONS.md`](ADDING_QUESTIONS.md) per la specifica completa dello schema.

---

## Architettura

```text
index.html      ──▶ app/app.js        ──▶ app/core.js           (logica di dominio pura, split 1-punto, CSV/XLSX)
                                     └─▶ app/wordmark.js       (logotipo vettoriale generato)
                                     └─▶ app/db.js             (transazioni atomiche IndexedDB + lock di revisione)
roulette.html   ──▶ app/roulette.js   ──▶ app/roulette-core.js  (politica sacchetto senza ripetizioni, sync rollCue)
projector.html  ──▶ app/projector.js  ──▶ BroadcastChannel + localStorage (stesso browser, solo DTO senza risposte)
```

### Sistema di design

[`app/styles.css`](../app/styles.css) è il foglio di stile a token canonico per Studio, Ruotina, Proiettore e la pagina di compatibilità dello Studio. Il generato [`app/shell.css`](../app/shell.css) lo importa solo per l'HTML in cache più vecchio. [`DESIGN.md`](../DESIGN.md) è il documento di design canonico, incluso il pipeline delle illustrazioni di copertina in `tools/cover-art/`.

| Gruppo di token | Scopo |
| :--- | :--- |
| `--paper`, `--paper-raised`, `--paper-sunken` | Superfici washi calde per pagina, schede e aree incassate |
| `--ink`, `--ink-soft`, `--ink-faint` | Testo sumi con livelli più tenui per le informazioni di supporto |
| `--line`, `--line-strong` | Bordi silenziosi e confini dei controlli |
| `--vermilion`, `--vermilion-strong`, `--vermilion-soft` | Enfasi contenuta per azioni primarie, link e stati correnti |
| `--moss`, `--gold`, `--sky` | Segnali d'aula per conferma, attenzione e informazione |
| `--focus`, `--focus-ring` | Focus da tastiera visibile in entrambi i temi |
| `--font-sans`, `--font-mono` | Testo d'interfaccia vietnamita e letture numeriche allineate |
| `--space-*`, `--radius-*`, `--motion-*` | Spaziatura, forme e movimento contenuto condivisi |

Gli stessi token guidano layout adattivi, finestre di dialogo, superfici di estrazione, comportamento reduced-motion, modalità forced-colors e stampa. [`ACCESSIBILITY.md`](ACCESSIBILITY.md) definisce il supporto browser e l'obiettivo WCAG.

---

## Sicurezza & garanzie di equità

> [!IMPORTANT]
> Ogni regola di equità d'esame è imposta nella logica di dominio pura (`app/core.js`, `app/roulette-core.js`) e coperta da test automatici in `tests/` — non solo nascosta dall'interfaccia.

- **Blocco pre-animazione autorevole**: `C.drawPair()` conferma in IndexedDB **prima** che il primo fotogramma dei rulli venga eseguito. Saltare o ricaricare non cambia mai le domande estratte.
- **Casualità crittograficamente uniforme**: ogni percorso di estrazione usa `crypto.getRandomValues` con rejection sampling — nessun bias di modulo. Mescolamenti, giri e selezione delle coppie superano gli audit di uniformità χ².
- **Cicli senza ripetizioni, fusioni oneste**: il sacchetto persiste per corso e sopravvive ai ricaricamenti; gli identificativi importati si fondono nel ciclo in posizioni casuali (`mergeIntoBag`), mai come coda in ordine di file.
- **Coppie d'esame eque per famiglia**: `choosePair` estrae coppie uniformi per famiglia, senza riutilizzare una famiglia nello stesso tentativo; due studenti della stessa sessione non ricevono mai la stessa famiglia quando la banca può evitarlo.
- **Solo capacità garantita**: `capacity` conta i posti per famiglie consumate senza riutilizzo e riporta **`Cặp được bảo đảm`** — un limite inferiore sicuro da promettere. Un audit differenziale brute-force su 5.000 banche casuali ha trovato 0 sovrastime.
- **Integrità null vs zero**: `null` (*non valutato*) e `0` (*valutato zero*) restano distinti in logica, badge, esportazioni e analisi.
- **Proiettore senza risposte per costruzione**: `projector.html` non importa mai `core.js`, `db.js` o la banca domande. `C.publicProjection()` rimuove `expected_key_points`, `rubric`, `common_misconceptions` e ogni campo riservato al docente prima della trasmissione.
- **Difesa da formula-injection CSV**: `C.safeCell()` neutralizza `=`, `+`, `-`, `@` iniziali e i caratteri di controllo (`\u0000`–`\u001F`, `\u007F`, `\u0085`); `C.toCSV()` rimuove `CR`/`LF` nudi dentro le celle.
- **Content Security Policy rigorosa**: ogni punto d'ingresso HTML e `_headers` impone `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'`.
- **Server locale solo loopback**: `server.mjs` serve l'app statica su `127.0.0.1` per impostazione predefinita. Il prodotto predefinito non include alcun relay `/api/projector-sync` né segreti TTS leggibili dal client.
- **Backup v2 e aggiornamenti a fasi**: i backup JSON registrano versione di formato e checksum del contenuto, il ripristino prova prima di applicare e scatta un'istantanea di rollback; gli aggiornamenti del Service Worker attendono la conferma dell'operatore.

---

## Verifica & suite di test

Esegui la pipeline completa di verifica prima di rilasciare:

```bash
npm run verify
```

La suite conta oggi **247 test superati** su:

| Suite | File | Cosa verifica |
| :--- | :--- | :--- |
| **Core e politica di estrazione** | `tests/roulette.test.mjs` | Ciclo senza ripetizioni, import `mergeIntoBag` in posizioni casuali, regole pure di estrazione, markup rulli safe-CSP |
| **Raggruppamento e capacità** | `tests/flexible-grouping.test.mjs` | Coppie uniformi per famiglia, capacità garantita per famiglie consumate, posti in modalità riuso |
| **Database e concorrenza** | `tests/db.test.mjs` | Transazioni atomiche, locking ottimistico, conflitti di revisione |
| **Doppio schermo e voto a 1 punto** | `tests/roadmap-phase2.test.mjs` | Monitor heartbeat, fallback anti-popup, sync fullscreen, `splitQuestionScore` `/5` & `/10`, rivelazione libera della Domanda 2 |
| **Controlli di azzeramento** | `tests/clear-reset.test.mjs` | Azioni distruttive con ambito, protezione del registro per studenti valutati, azzeramento con backup di annullamento |
| **Superficie di sicurezza** | `tests/security.test.mjs` | Neutralizzazione injection CSV, header CSP rigorosi, indurimento delle richieste |
| **Import studenti e banche** | `tests/student-import.test.mjs`, `tests/import-formats.test.mjs` | Mappatura CSV a 3 e 19 colonne, round-trip XLSX/JSON, risposte opzionali, separazione docente-proiettore |
| **Modelli e lettura automatica** | `tests/templates.test.mjs`, `tests/autoread.test.mjs` | Download dei modelli, collegamento upload, TTS OFF per impostazione predefinita e voce del proiettore |
| **Audit dell'albero pubblico** | `tools/check-public.mjs` | Garantisce zero registri studente reali, voti, banche private o chiavi API nella repository (parte di `npm run verify`) |

---

## Indice della documentazione

- [Runbook operatore (`docs/OPERATOR_RUNBOOK.md`)](OPERATOR_RUNBOOK.md) — Preparare → Preflight → Sessione live → Ripristino → Chiusura
- [Operazioni e postura di sicurezza (`docs/OPERATIONS.md`)](OPERATIONS.md) — architettura local-first, modello di minaccia, backup v2, aggiornamenti a fasi
- [Accessibilità (`docs/ACCESSIBILITY.md`)](ACCESSIBILITY.md) — obiettivo WCAG 2.2 AA, checklist di verifica, lacune note
- [Decisioni architetturali (`docs/DECISIONS.md`)](DECISIONS.md) — ADR su sync, voce del browser, storage, backup v2, aggiornamenti a fasi
- [Linguaggio di design (`DESIGN.md`)](../DESIGN.md) — il sistema Manga Editorial: token, risorse di copertina e script di rigenerazione
- [Aggiungere e formattare domande (`docs/ADDING_QUESTIONS.md`)](ADDING_QUESTIONS.md)
- [Architettura e confini dei dati (`docs/ARCHITECTURE.md`)](ARCHITECTURE.md)
- [Privacy e storage locale-first (`docs/PRIVACY.md`)](PRIVACY.md)
- [Self-hosting e distribuzione statica (`docs/SELF_HOSTING.md`)](SELF_HOSTING.md)
- [README inglese (`README.md` nella root)](../README.md)
- [README vietnamita (`docs/README.vi.md`)](README.vi.md)
- [Changelog (`CHANGELOG.md`)](../CHANGELOG.md)
- [Linee guida per contribuire (`CONTRIBUTING.md`)](../CONTRIBUTING.md)

## Licenza

Rilasciato sotto la [licenza MIT](../LICENSE).
