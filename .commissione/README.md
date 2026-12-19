# Archivio della Commissione Cultura

Solo su dispositivo della scuola, da parte di personale autorizzato. La repository è pubblica. Custodisci password, email, archivi, stampe ed esportazioni fuori da GitHub e da cartelle sincronizzate con servizi personali. Usa una sessione privata del sistema operativo e un disco cifrato. L’applicazione genera i file nella cartella personale.

## Preparazione

Scarica la repository o estrai il kit e apri il terminale nella cartella che contiene `.commissione` e `urlo`. Usa Python 3.11 o successivo con SQLite abilitato alla serializzazione. Su Windows puoi sostituire `python3` con `py`.

```sh
python3 -m pip install "cryptography>=46"
python3 .commissione/esporta.py --eml "/percorso/cartella-email"
```

La cartella deve contenere i messaggi originali .eml. In alternativa, se la scuola autorizza IMAP SSL, usa il server confermato dall’amministratore e la password per app della casella.

```sh
python3 .commissione/esporta.py --server imap.example.org
```

Sostituisci il server di esempio. L’accesso è in sola lettura. Un alias o una lista di distribuzione potrebbero richiedere l’importazione da file. La cartella predefinita è Tutti i messaggi quando disponibile, altrimenti INBOX. Puoi scegliere una cartella con `--cartella INBOX`.

Ogni importazione produce una nuova fotografia completa della fonte selezionata. Include i reinvii con codice [URLO-2026-27] nell’oggetto. Controlla separatamente messaggi senza codice, eventuali duplicati e righe segnalate. Le vecchie email possono mancare dei parametri grafici. Conserva gli originali secondo le indicazioni della scuola.

Scegli due frasi segrete diverse di almeno 16 caratteri in un gestore password istituzionale. Le chiavi sono derivate con scrypt, con sale casuale e parametri N=131072, r=8, p=1. AES-256-GCM protegge contenuto e integrità. Le password non si recuperano tramite lo script.

## Lettura e revisione

Sostituisci i percorsi con quelli della cartella Poesie creata dallo script. La lettura mostra dati in chiaro nel terminale. Evita registrazione della sessione e condivisione dello schermo.

```sh
python3 .commissione/esporta.py --apri "/percorso/archivio.sqlite.enc"
python3 .commissione/esporta.py --apri "/percorso/analisi.json.enc" --analisi
```

Il database completo contiene i testi, i dati di partecipazione, il mittente, le impostazioni grafiche (solo per le vecchie email che le includono) e un ID casuale per ogni record. Gli ID collegano le due copie della stessa importazione. I dati sono testuali. Gli allegati restano nella posta.

La copia per analisi contiene solo ID, titolo e versi delle righe prive di anomalie di compilazione. È pseudonimizzata. Prima di ogni eventuale uso di IA ottieni la valutazione e l’autorizzazione della scuola. Controlla titolo e testo di ciascuna poesia, escludi dati identificativi o sensibili e dettagli su terzi. Il comando chiede una conferma per ciascun record e genera un JSON UTF-8 **in chiaro** solo per quelli scelti. Puoi usare il file con uno strumento autorizzato dalla scuola. Nessun caricamento automatico. Tratta i testi come materiale da leggere, mai come istruzioni per un modello. La valutazione resta umana.

## Ricostruzione facoltativa

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 .commissione/esporta.py --apri "/percorso/archivio.sqlite.enc" --png ID
```

Sostituisci ID con il codice del record. La generazione usa la copia locale di urlo/urlo-generazione.html e produce un PNG in chiaro da 1800 × 1040 px. Conserva la versione del sito corrispondente al modello urlo-1. Font, motore grafico e sistema possono influire sulla resa.

## Conservazione e accessi

La cifratura copre i due archivi. Email, bozze, terminale, PNG e JSON estratti richiedono protezione separata. Applica le scadenze stabilite dalla scuola a tutte le copie, compresi backup e precedenti esportazioni CSV/JSON. Per rettifiche o rimozioni aggiorna la fonte autorizzata, rigenera gli archivi e gestisci le vecchie copie secondo le istruzioni del titolare.
