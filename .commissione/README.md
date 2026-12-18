# Esportazione della Commissione Cultura

Da un terminale nella repository esegui `python3 .commissione/esporta.py` con Python 3.10 o successivo. Su Windows puoi usare `py .commissione/esporta.py`.

Lo script accede in sola lettura tramite IMAP SSL alla casella della Commissione. Il server predefinito è imap.gmail.com. Verifica il gestore con la scuola prima di inserire la password per app. Per un altro gestore usa `--server nome-del-server`. L’accesso richiede una casella IMAP con password per app abilitata. Per un indirizzo di gruppo o un alias serve una casella autorizzata che riceva le candidature.

Lo script cerca l’oggetto con codice [URLO-2026-27] in Tutti i messaggi, se disponibile, oppure nella posta in arrivo. Con `--cartella INBOX` puoi scegliere esplicitamente la cartella. Ogni esecuzione esporta tutti i messaggi corrispondenti, inclusi eventuali reinvii. Le email con oggetto modificato senza codice richiedono un controllo manuale. La colonna «Da verificare» segnala campi incompleti, modello modificato e PNG assente.

Trovi CSV e JSON nella tua cartella personale, in una nuova directory Poesie con data e ora. Il JSON conserva anche i testi che iniziano con segni interpretati dai fogli di calcolo come formule. Custodisci gli export su un dispositivo autorizzato dalla scuola. La password protegge l’accesso alla posta. I file esportati sono in chiaro.
