# L’urlo di una generazione

Concorso di scrittura poetica del Liceo Regina Maria Adelaide · Commissione Cultura · A.S. 2026/2027

## Avvio

Apri **urlo-generazione.html** in un browser aggiornato. È l’edizione autonoma, con immagini PNG, caratteri, stili e script incorporati. Funziona senza server e senza connessione. Per distribuirla basta copiare questo file.

Per modificare il progetto usa **index.html** con gli altri file nella stessa cartella. I cinque PNG trasparenti sono in `assets/`. Se uno non è disponibile, il browser carica la relativa copia WebP da `fallback.js`.

## Esplorazione

- Scorri oppure usa le frecce sinistra e destra, i numeri romani o l’indice per cambiare atto. Su telefono apri l’indice con le due linee in alto a destra.
- Il suono si attiva su richiesta. L’icona con le barre controlla il paesaggio sonoro e le note generate dalle interazioni.
- «Suona il filo» attiva anche il suono. Pizzica in punti diversi per cambiare nota. Trascina in verticale col mouse o tieni premuto col dito fino a far crescere il punto dorato, poi rilascia per un arpeggio.
- Sul telefono scorri in verticale liberamente oppure fai scorrere il dito verso sinistra per avanzare di una scena e verso destra per tornare indietro.
- Sfiora le labbra o pizzica la linea per liberare le parole. Segui la parola «voce» fino alla trasformazione in rondine. Durante il volo, un tocco dà un impulso alle ali. Per usare la tastiera seleziona i comandi con Tab e premi Invio o Spazio. I cinque punti dell’atto III portano ai singoli versi. La freccia in basso accompagna il volo fino alla città e alla domanda finale. «Scrivi la tua poesia» porta direttamente al campo dei versi.
- L’indice consente di ridurre il movimento. L’impostazione iniziale rispetta la preferenza del sistema.
- «Suggerisci un tema» propone uno spunto. «Variazione» cambia edizione, carattere e allineamento senza modificare i versi. «Ingrandisci» apre la prova di stampa. Titolo e firma restano vuoti se non compilati. Seleziona «Crediti del concorso» per aggiungere il nome del progetto, la scuola e l’anno alla cartolina.
- Nel laboratorio, prova un testo fino a 360 caratteri. Gli a capo sono conservati. Se il testo occupa troppe righe, l’interfaccia segnala come adattarlo senza troncarlo. Il limite riguarda la cartolina, non il bando.
- «Ascolta i versi» attiva anche il suono generale e trasforma le parole in musica. Ogni attacco fa pulsare l’onda sull’anteprima. «Interrompi» ferma la melodia. Per spegnere anche lo sfondo sonoro usa il controllo in alto. «Scarica PNG» salva una cartolina di 1800 × 1040 pixel. Il browser elabora tutto in locale. Ricaricando la pagina si possono perdere le modifiche.

Per il bando, la scadenza e le modalità di consegna fai riferimento alla Commissione Cultura. Le indicazioni sulla partecipazione e sulla premiazione riprendono il prototipo fornito per il progetto.

## Consegna e privacy

La candidatura è sospesa in attesa dell’informativa e dell’autorizzazione della scuola. Dopo la verifica con il titolare e il RPD, aggiorna il testo in index.html, configura noticeURL in submission.js con il collegamento HTTPS approvato e rigenera l’HTML con node portable.mjs --png. Verifica anche le condizioni per la pubblicazione delle opere. Il modello email contiene testo e impostazioni della cartolina, senza allegati. L’invio richiede un’azione nel programma di posta.

## Letture dell’atto III

I versi sono tratti da *Mattina* di Giuseppe Ungaretti, *Non chiederci la parola* di Eugenio Montale, *Inferno* XXXIV, 139 di Dante Alighieri, *“Hope” is the thing with feathers* di Emily Dickinson (versione italiana per il sito) e *L’infinito* di Giacomo Leopardi. L’ultimo verso fornisce la parola chiave della transizione.

## Sorgenti e manutenzione

- `style.css` contiene le regole per la tipografia, gli schermi orizzontali e quelli verticali.
- `story.js` gestisce la regia dello scorrimento, la composizione fotografica, la molla del filo, il modello 3D della rondine proiettato sul Canvas 2D e la parallasse dei passanti.
- `audio.js` gestisce il sintetizzatore Web Audio e il comando del suono.
- `postcard.js` impagina testo e firma, disegna l’onda e genera il PNG.
- `fonts/` contiene Bodoni Moda, Cormorant Garamond e Manrope con le relative licenze SIL Open Font License.
- Le immagini sono rielaborazioni generate a partire dalla locandina fornita come riferimento. Il logo della Commissione Cultura è una versione scontornata del sigillo fornito. Lo zoom usa solo volto-oro.png. Per cambiare ritratto aggiorna gli ancoraggi in `film`, la zona di `breathe` e la maschera di #portrait. I due vecchi livelli macro sono conservati come sorgenti.

## Creare una nuova edizione autonoma

Solo per rigenerare l’HTML dopo modifiche serve Node.js. Dalla cartella del progetto esegui `node portable.mjs` per incorporare le immagini WebP incluse in `fallback.js`. Se hai cambiato i PNG, usa `node portable.mjs --png` per incorporare direttamente gli originali ad alta risoluzione. Entrambi i comandi riscrivono `urlo-generazione.html`. La versione modulare conserva le copie di riserva originali finché non aggiorni anche `fallback.js`.
