/* Offline interface catalogs. Musical voice language and user content are independent. */
(() => {
  const rows = `Use this tuning|Usar esta afinación|Diese Stimmung verwenden|Usa questa accordatura
Use custom temperament|Usar temperamento personalizado|Benutzerdefinierte Stimmung verwenden|Usa temperamento personalizzato
Ready to tune|Listo para afinar|Bereit zum Stimmen|Pronto per accordare
Pitch analysis stays on this device. The microphone turns off when you leave the tuner.|El análisis de la afinación se realiza en este dispositivo. El micrófono se apaga al salir del afinador.|Die Tonhöhenanalyse erfolgt auf diesem Gerät. Das Mikrofon wird ausgeschaltet, sobald Sie das Stimmgerät verlassen.|L’analisi dell’intonazione resta su questo dispositivo. Il microfono si spegne quando esci dall’accordatore.
Play one note at a time near the microphone. Analysis stays on this device. The microphone stops when you leave this workspace.|Toca una nota a la vez cerca del micrófono. El análisis permanece en este dispositivo. El micrófono se detiene al salir de este espacio.|Einen Ton nach dem anderen nahe am Mikrofon spielen. Die Analyse bleibt auf diesem Gerät. Beim Verlassen dieses Bereichs wird das Mikrofon gestoppt.|Suona una nota alla volta vicino al microfono. L’analisi resta su questo dispositivo. Il microfono si ferma quando esci da questo spazio.
semitones|semitonos|Halbtöne|semitoni
Transposition changes the written note name; the target frequency remains at concert pitch.|La transposición cambia el nombre escrito; la frecuencia objetivo sigue siendo la del sonido real.|Die Transposition ändert den notierten Namen; die Zielfrequenz bleibt beim klingenden Ton.|La trasposizione cambia il nome scritto; la frequenza di riferimento resta quella del suono reale.
Adjust only using an externally calibrated source. Displayed decimal places do not guarantee microphone accuracy.|Ajusta solo con una fuente externa calibrada. Los decimales mostrados no garantizan la precisión del micrófono.|Nur mit einer extern kalibrierten Quelle einstellen. Angezeigte Dezimalstellen garantieren keine Mikrofonpräzision.|Regola solo con una sorgente esterna calibrata. I decimali visualizzati non garantiscono la precisione del microfono.
E.g. E2 A2 D3 G3 B3 E4. From 1 to 12 strings, C0 to C8.|Ej. E2 A2 D3 G3 B3 E4. De 1 a 12 cuerdas, de Do0 a Do8.|Z. B. E2 A2 D3 G3 B3 E4. 1 bis 12 Saiten, C0 bis C8.|Es. E2 A2 D3 G3 B3 E4. Da 1 a 12 corde, da Do0 a Do8.
Offsets from equal temperament, −50 to +50 cents. Active in Custom mode.|Desvíos del temperamento igual, de −50 a +50 cents. Activos en modo Personalizado.|Abweichungen von der gleichstufigen Stimmung, −50 bis +50 Cent. Im benutzerdefinierten Modus aktiv.|Scarti dal temperamento equabile, da −50 a +50 cent. Attivi in modalità Personalizzato.
A4 stays fixed in preset temperaments. In Custom mode, each offset applies to its note, including A.|La referencia La4 es fija en los temperamentos predefinidos. En modo Personalizado, cada desvío se aplica a su nota, incluido La.|A4 bleibt in vorgegebenen Stimmungen fest. Im benutzerdefinierten Modus gilt jede Abweichung für ihren Ton, auch A.|Il riferimento La4 resta fisso nei temperamenti predefiniti. In modalità Personalizzato ogni scarto si applica alla propria nota, incluso La.
Invalid tuning: enter 1 to 12 notes, e.g. E2 A2 D3 G3 B3 E4.|Afinación inválida: indica de 1 a 12 notas, por ejemplo E2 A2 D3 G3 B3 E4.|Ungültige Stimmung: 1 bis 12 Töne eingeben, z. B. E2 A2 D3 G3 B3 E4.|Accordatura non valida: indica da 1 a 12 note, ad esempio E2 A2 D3 G3 B3 E4.
Microphone unavailable: open the HTTPS site in a compatible browser.|Micrófono no disponible: abre el sitio HTTPS en un navegador compatible.|Mikrofon nicht verfügbar: HTTPS-Seite in einem kompatiblen Browser öffnen.|Microfono non disponibile: apri il sito HTTPS in un browser compatibile.
Deviation from minus 50 to plus 50 cents|Desvío de menos 50 a más 50 cents|Abweichung von minus 50 bis plus 50 Cent|Scarto da meno 50 a più 50 cent
Pitch drift indicator|Indicador de deriva de altura|Tonhöhendrift-Anzeige|Indicatore della deriva d’intonazione
Target strings|Cuerdas objetivo|Zielsaiten|Corde di riferimento
Home|Inicio|Startseite|Home
Choose a track|Elegir un track|Track auswählen|Scegli un track
Resize panels|Redimensionar paneles|Bereiche skalieren|Ridimensiona pannelli
Drag to resize · double-click to reset|Arrastrar para redimensionar · doble clic para restablecer|Ziehen zum Skalieren · Doppelklick zum Zurücksetzen|Trascina per ridimensionare · doppio clic per ripristinare
Tuner|Afinador|Stimmgerät|Accordatore
RENAX · TOOLS FOR MUSICIANS|RENAX · HERRAMIENTAS PARA MÚSICOS|RENAX · WERKZEUGE FÜR MUSIKER|RENAX · STRUMENTI PER MUSICISTI
Rhythm. In tune.|Ritmo. Afinación.|Rhythmus. Stimmung.|Ritmo. Intonazione.
Choose your workspace.|Elige tu espacio de trabajo.|Arbeitsbereich auswählen.|Scegli il tuo spazio di lavoro.
Tempo, polyrhythm, practice, sequencer, multitrack and tracks.|Tempo, polirritmia, práctica, secuenciador, multipista y temas.|Tempo, Polyrhythmik, Training, Sequenzer, Mehrspur und Tracks.|Tempo, poliritmia, esercizi, sequencer, multitraccia e brani.
Chromatic tuning, instruments, reference pitch and temperaments.|Afinación cromática, instrumentos, diapasón y temperamentos.|Chromatische Stimmung, Instrumente, Kammerton und Stimmungen.|Accordatura cromatica, strumenti, diapason e temperamenti.
Open Metronome|Abrir Metrónomo|Metronom öffnen|Apri Metronomo
Open Tuner|Abrir Afinador|Stimmgerät öffnen|Apri Accordatore
Enable microphone|Activar micrófono|Mikrofon aktivieren|Attiva microfono
Stop microphone|Detener micrófono|Mikrofon stoppen|Ferma microfono
Detected note|Nota detectada|Erkannter Ton|Nota rilevata
Measured frequency|Frecuencia medida|Gemessene Frequenz|Frequenza misurata
Deviation from target note|Desviación de la nota objetivo|Abweichung vom Zielton|Scarto dalla nota di riferimento
Tuning measurement|Medición de afinación|Stimmungsmessung|Misura dell’intonazione
Enable the microphone, then play one note.|Activa el micrófono y toca una sola nota.|Mikrofon aktivieren und einen einzelnen Ton spielen.|Attiva il microfono e suona una sola nota.
Microphone stopped|Micrófono detenido|Mikrofon gestoppt|Microfono fermo
Lower|Más grave|Tiefer|Più grave
Higher|Más agudo|Höher|Più acuto
Target note|Nota objetivo|Zielton|Nota di riferimento
Automatic detection|Detección automática|Automatische Erkennung|Rilevamento automatico
Play reference tone|Reproducir referencia|Referenzton abspielen|Ascolta riferimento
Stop reference tone|Detener referencia|Referenzton stoppen|Ferma riferimento
Tuner settings|Ajustes del afinador|Stimmgerät-Einstellungen|Impostazioni accordatore
Instrument / tuning|Instrumento / afinación|Instrument / Stimmung|Strumento / accordatura
Reference pitch · A4 (Hz)|Diapasón · La4 (Hz)|Kammerton · A4 (Hz)|Diapason · La4 (Hz)
A4 reference pitch in hertz|Diapasón La4 en hercios|Kammerton A4 in Hertz|Diapason La4 in hertz
Temperament|Temperamento|Stimmungssystem|Temperamento
Temperament tonic|Tónica del temperamento|Grundton der Stimmung|Tonica del temperamento
Advanced settings|Ajustes avanzados|Erweiterte Einstellungen|Impostazioni avanzate
Instrument transposition|Transposición del instrumento|Instrumententransposition|Trasposizione dello strumento
C · concert pitch|Do · sonido real|C · klingender Ton|Do · suono reale
B♭ · written +2 semitones|Si♭ · escrito +2 semitonos|B · notiert +2 Halbtöne|Si♭ · scritto +2 semitoni
E♭ · written +9 semitones|Mi♭ · escrito +9 semitonos|Es · notiert +9 Halbtöne|Mi♭ · scritto +9 semitoni
F · written +7 semitones|Fa · escrito +7 semitonos|F · notiert +7 Halbtöne|Fa · scritto +7 semitoni
Octave · written +12 semitones|Octava · escrito +12 semitonos|Oktave · notiert +12 Halbtöne|Ottava · scritto +12 semitoni
Note names|Nombres de notas|Notennamen|Nomi delle note
Accidentals|Alteraciones|Vorzeichen|Alterazioni
Sharps ♯|Sostenidos ♯|Kreuze ♯|Diesis ♯
Flats ♭|Bemoles ♭|B-Vorzeichen ♭|Bemolli ♭
Tuning tolerance (cents)|Tolerancia de afinación (cents)|Stimmtoleranz (Cent)|Tolleranza d’intonazione (cent)
Fine · ±1 cent|Fina · ±1 cent|Fein · ±1 Cent|Fine · ±1 cent
Precise · ±2 cents|Precisa · ±2 cents|Präzise · ±2 Cent|Precisa · ±2 cent
Wide · ±5 cents|Amplia · ±5 cents|Weit · ±5 Cent|Ampia · ±5 cent
Detection threshold|Umbral de detección|Erkennungsschwelle|Soglia di rilevamento
Sensitive · quiet room|Sensible · sala tranquila|Empfindlich · ruhiger Raum|Sensibile · stanza silenziosa
Background noise|Ruido ambiental|Umgebungsgeräusche|Rumore ambientale
Microphone / audio input|Micrófono / entrada de audio|Mikrofon / Audioeingang|Microfono / ingresso audio
Default microphone|Micrófono predeterminado|Standardmikrofon|Microfono predefinito
Calibration correction (cents)|Corrección de calibración (cents)|Kalibrierkorrektur (Cent)|Correzione di calibrazione (cent)
Custom tuning · concert notes|Afinación personalizada · notas reales|Eigene Stimmung · klingende Töne|Accordatura personalizzata · note reali
Custom temperament · offsets in cents|Temperamento personalizado · desvíos en cents|Eigene Stimmung · Abweichungen in Cent|Temperamento personalizzato · scarti in cent
Chromatic|Cromático|Chromatisch|Cromatico
Guitar — standard|Guitarra — estándar|Gitarre — Standard|Chitarra — standard
Guitar — Drop D|Guitarra — Drop D|Gitarre — Drop D|Chitarra — Drop D
Guitar — DADGAD|Guitarra — DADGAD|Gitarre — DADGAD|Chitarra — DADGAD
Guitar — Open G|Guitarra — Open G|Gitarre — Open G|Chitarra — Open G
Bass — 4 strings|Bajo — 4 cuerdas|Bass — 4 Saiten|Basso — 4 corde
Bass — 5 strings|Bajo — 5 cuerdas|Bass — 5 Saiten|Basso — 5 corde
Bass — 6 strings|Bajo — 6 cuerdas|Bass — 6 Saiten|Basso — 6 corde
Violin / mandolin|Violín / mandolina|Violine / Mandoline|Violino / mandolino
Viola|Viola|Bratsche|Viola
Cello|Violonchelo|Cello|Violoncello
Ukulele — high G|Ukelele — Sol agudo|Ukulele — hohes G|Ukulele — Sol acuto
Custom tuning|Afinación personalizada|Eigene Stimmung|Accordatura personalizzata
Equal temperament|Temperamento igual|Gleichstufige Stimmung|Temperamento equabile
Just intonation (5-limit)|Entonación justa (límite 5)|Reine Stimmung (5-Limit)|Intonazione giusta (limite 5)
Pythagorean|Pitagórico|Pythagoreisch|Pitagorico
Quarter-comma meantone|Mesotónico — ¼ de coma|Viertelkomma-mitteltönig|Mesotonico — ¼ di comma
Custom|Personalizado|Benutzerdefiniert|Personalizzato
String|Cuerda|Saite|Corda
In tune|Afinado|Gestimmt|Accordato
Stabilizing note…|Estabilizando nota…|Ton stabilisiert sich…|Stabilizzazione della nota…
Flat — raise the pitch|Grave — sube la nota|Zu tief — Ton erhöhen|Calante — alza la nota
Sharp — lower the pitch|Agudo — baja la nota|Zu hoch — Ton senken|Crescente — abbassa la nota
Signal detected|Señal detectada|Signal erkannt|Segnale rilevato
Listening|Escuchando|Hört zu|In ascolto
Allow microphone access in your browser.|Permite el micrófono en el navegador.|Mikrofonzugriff im Browser erlauben.|Consenti il microfono nel browser.
Play a clear, sustained note.|Toca una nota clara y sostenida.|Einen klaren, gehaltenen Ton spielen.|Suona una nota chiara e sostenuta.
Microphone access denied. Allow it in browser settings.|Acceso al micrófono denegado. Permítelo en los ajustes del navegador.|Mikrofonzugriff verweigert. In den Browsereinstellungen erlauben.|Accesso al microfono negato. Consentilo nelle impostazioni del browser.
No microphone detected.|No se detectó ningún micrófono.|Kein Mikrofon erkannt.|Nessun microfono rilevato.
Microphone busy or unavailable.|Micrófono ocupado o no disponible.|Mikrofon belegt oder nicht verfügbar.|Microfono occupato o non disponibile.
This audio input is no longer available.|Esta entrada de audio ya no está disponible.|Dieser Audioeingang ist nicht mehr verfügbar.|Questo ingresso audio non è più disponibile.
Unable to start the microphone. Try again.|No se pudo iniciar el micrófono. Reinténtalo.|Mikrofon konnte nicht gestartet werden. Erneut versuchen.|Impossibile avviare il microfono. Riprova.
Analysis unavailable. Try again.|Análisis no disponible. Reinténtalo.|Analyse nicht verfügbar. Erneut versuchen.|Analisi non disponibile. Riprova.
Analysis too slow. Try again.|Análisis demasiado lento. Reinténtalo.|Analyse zu langsam. Erneut versuchen.|Analisi troppo lenta. Riprova.
Microphone disconnected. Start listening again.|Micrófono desconectado. Reactiva la escucha.|Mikrofon getrennt. Erkennung erneut starten.|Microfono scollegato. Riattiva l’ascolto.
Listening interrupted. Enable the microphone again.|Escucha interrumpida. Reactiva el micrófono.|Erkennung unterbrochen. Mikrofon erneut aktivieren.|Ascolto interrotto. Riattiva il microfono.
Reference tone stopped.|Referencia detenida.|Referenzton gestoppt.|Riferimento fermato.
Reference tone · microphone listening stopped.|Referencia · escucha del micrófono detenida.|Referenzton · Mikrofonerkennung gestoppt.|Riferimento · ascolto microfono fermato.
Audio output unavailable.|Salida de audio no disponible.|Audioausgang nicht verfügbar.|Uscita audio non disponibile.
Acceleration / deceleration|Aceleración / desaceleración|Beschleunigung / Verlangsamung|Accelerazione / rallentamento
Peak|Máximo|Höchstwert|Massimo
Minimum|Mínimo|Minimum|Minimo
Peak (BPM)|Máximo (BPM)|Höchstwert (BPM)|Massimo (BPM)
Minimum (BPM)|Mínimo (BPM)|Minimum (BPM)|Minimo (BPM)
Section tempo curves|Curvas de tempo de la sección|Tempokurven des Abschnitts|Curve del tempo della sezione
The tempos must follow the direction of the selected curve.|Los tempos deben respetar la dirección de la curva seleccionada.|Die Tempi müssen der Richtung der gewählten Kurve entsprechen.|I tempi devono rispettare la direzione della curva selezionata.
Invalid section tempo curve.|Curva de tempo de la sección incorrecta.|Ungültige Tempokurve des Abschnitts.|Curva del tempo della sezione non valida.
Confirm import|Confirmar importación|Import bestätigen|Conferma importazione
Cancel|Cancelar|Abbrechen|Annulla
Import|Importar|Importieren|Importa
Import {count} guest songs into {email}? No existing songs will be replaced.|¿Importar {count} temas sin cuenta en {email}? No se reemplazará ningún tema existente.|{count} Stücke ohne Konto in {email} importieren? Vorhandene Stücke werden nicht ersetzt.|Importare {count} brani senza account in {email}? Nessun brano esistente verrà sostituito.
“{name}” has an identifier already used by another version. Import as a separate copy without replacing that version?|«{name}» usa un identificador de otra versión. ¿Importar una copia separada sin reemplazar esa versión?|„{name}“ hat eine Kennung einer anderen Version. Als separate Kopie importieren, ohne diese Version zu ersetzen?|«{name}» usa un identificativo di un’altra versione. Importare una copia separata senza sostituire quella versione?
Import cancelled: no data changed.|Importación cancelada: ningún dato modificado.|Import abgebrochen: keine Daten geändert.|Importazione annullata: nessun dato modificato.
Import cancelled: the account or library changed. Start the import again.|Importación cancelada: cambió la cuenta o la biblioteca. Reinicia la importación.|Import abgebrochen: Konto oder Bibliothek geändert. Import erneut starten.|Importazione annullata: account o libreria modificati. Riavvia l’importazione.
Bluetooth headphones|Auriculares Bluetooth|Bluetooth-Kopfhörer|Cuffie Bluetooth
Adds 200 ms to the visuals. Disable this option for speakers or wired headphones.|Añade 200 ms a la imagen. Desactiva esta opción con altavoces o auriculares con cable.|Verzögert die Anzeige um 200 ms. Für Lautsprecher oder kabelgebundene Kopfhörer deaktivieren.|Ritarda la visualizzazione di 200 ms. Disattiva con altoparlanti o cuffie cablate.
Identify audio outputs|Identificar salidas de audio|Audioausgänge erkennen|Identifica uscite audio
One-time microphone access to identify outputs. No recording. Stop playback before continuing.|Acceso puntual al micrófono para identificar las salidas. Sin grabación. Detén la reproducción antes de continuar.|Einmaliger Mikrofonzugriff zur Erkennung der Ausgänge. Keine Aufnahme. Wiedergabe vorher stoppen.|Accesso temporaneo al microfono per identificare le uscite. Nessuna registrazione. Arresta la riproduzione prima di continuare.
Identification complete. Export diagnostics.|Identificación terminada. Exporta el diagnóstico.|Erkennung abgeschlossen. Diagnose exportieren.|Identificazione completata. Esporta la diagnostica.
Identification unavailable or permission denied. Export diagnostics.|Identificación imposible o permiso denegado. Exporta el diagnóstico.|Erkennung nicht möglich oder Berechtigung verweigert. Diagnose exportieren.|Identificazione impossibile o autorizzazione negata. Esporta la diagnostica.
Output identification unavailable in this browser.|Identificación de salidas no disponible en este navegador.|Ausgangserkennung in diesem Browser nicht verfügbar.|Identificazione delle uscite non disponibile in questo browser.
Stop playback before requesting this permission.|Detén la reproducción antes de solicitar este permiso.|Wiedergabe vor der Berechtigungsanfrage stoppen.|Arresta la riproduzione prima di richiedere questa autorizzazione.
Identifying outputs…|Identificando salidas…|Ausgänge werden erkannt…|Identificazione delle uscite…
Automatic local backup. Sign in to access your songs on your devices.|Copia local automática. Inicia sesión para acceder a tus temas en tus dispositivos.|Automatische lokale Sicherung. Anmelden, um auf deinen Geräten auf deine Stücke zuzugreifen.|Backup locale automatico. Accedi per ritrovare i brani sui tuoi dispositivi.
Tracks|Pistas|Spuren|Tracce
Intro animation|Animación de inicio|Startanimation|Animazione iniziale
Metronome introduction|Introducción del metrónomo|Metronom-Einführung|Introduzione del metronomo
Multitrack presets|Preajustes multipista|Mehrspur-Presets|Preset multitraccia
New preset|Nuevo preajuste|Neues Preset|Nuovo preset
Create your first multitrack preset.|Crea tu primer preajuste multipista.|Erstelle dein erstes Mehrspur-Preset.|Crea il tuo primo preset multitraccia.
Unsaved changes|Cambios sin guardar|Ungespeicherte Änderungen|Modifiche non salvate
Play this track solo|Reproducir solo esta pista|Nur diese Spur abspielen|Riproduci solo questa traccia
{n} track|{n} pista|{n} Spur|{n} traccia
{n} tracks|{n} pistas|{n} Spuren|{n} tracce
Appearance|Apariencia|Aussehen|Aspetto
Preferences|Preferencias|Einstellungen|Preferenze
Click bars|Compases con clic|Takte mit Klick|Battute con clic
Note value|Figura musical|Notenwert|Valore della nota
Counting voices|Voces de conteo|Zählstimmen|Voci di conteggio
Prepare voices for offline use|Preparar voces sin conexión|Stimmen offline bereitstellen|Prepara le voci offline
Voices load on first use.|Las voces se cargan al usarlas por primera vez.|Stimmen werden bei der ersten Verwendung geladen.|Le voci si caricano al primo utilizzo.
Preparing voices…|Preparando voces…|Stimmen werden vorbereitet…|Preparazione delle voci…
Voices loaded. The offline status confirms whether they are stored.|Voces cargadas. El estado sin conexión confirma si se han guardado.|Stimmen geladen. Der Offline-Status bestätigt die Speicherung.|Voci caricate. Lo stato offline conferma se sono state salvate.
Preparation failed. Try again when a connection is available.|No se pudo preparar. Reinténtalo cuando haya conexión.|Vorbereitung fehlgeschlagen. Bei bestehender Verbindung erneut versuchen.|Preparazione non riuscita. Riprova quando è disponibile una connessione.
Troubleshooting|Ayuda y diagnóstico|Hilfe bei Problemen|Risoluzione dei problemi
Export diagnostics|Exportar diagnóstico|Diagnose exportieren|Esporta diagnostica
Offline|Sin conexión|Offline|Offline
Unable to start audio. Check your audio output and try again.|No se pudo iniciar el sonido. Comprueba la salida de audio y reinténtalo.|Audio konnte nicht gestartet werden. Audioausgabe prüfen und erneut versuchen.|Impossibile avviare l’audio. Controlla l’uscita audio e riprova.
An error occurred. Your local data is retained. Try this action again.|Se produjo un error. Tus datos locales se conservan. Repite esta acción.|Ein Fehler ist aufgetreten. Lokale Daten bleiben erhalten. Aktion erneut versuchen.|Si è verificato un errore. I dati locali sono conservati. Riprova questa azione.
An operation failed. Your local data is retained. Try this action again.|Una operación falló. Tus datos locales se conservan. Repite esta acción.|Ein Vorgang ist fehlgeschlagen. Lokale Daten bleiben erhalten. Aktion erneut versuchen.|Un’operazione non è riuscita. I dati locali sono conservati. Riprova questa azione.
The app and downloaded voices are available offline.|La aplicación y las voces descargadas están disponibles sin conexión.|App und heruntergeladene Stimmen sind offline verfügbar.|L’app e le voci scaricate sono disponibili offline.
The app is available offline. Previously downloaded sounds remain available.|La aplicación está disponible sin conexión. Los sonidos descargados siguen disponibles.|Die App ist offline verfügbar. Bereits geladene Klänge bleiben verfügbar.|L’app è disponibile offline. I suoni già scaricati rimangono disponibili.
An update is ready. Close the metronome tabs and reopen the site to use it.|Hay una actualización lista. Cierra las pestañas del metrónomo y vuelve a abrir el sitio.|Ein Update ist bereit. Metronom-Tabs schließen und die Seite erneut öffnen.|È pronto un aggiornamento. Chiudi le schede del metronomo e riapri il sito.
Offline caching is unavailable. The site and local backup remain usable online.|La caché sin conexión no está disponible. El sitio y la copia local funcionan en línea.|Offline-Speicherung nicht verfügbar. Seite und lokale Sicherung bleiben online nutzbar.|La cache offline non è disponibile. Il sito e il backup locale restano utilizzabili online.
This browser cannot open the app offline. JSON backup remains available.|Este navegador no puede abrir la aplicación sin conexión. La copia JSON sigue disponible.|Dieser Browser kann die App nicht offline öffnen. Die JSON-Sicherung bleibt verfügbar.|Questo browser non può aprire l’app offline. Il backup JSON rimane disponibile.
Preparing offline access…|Preparando acceso sin conexión…|Offline-Zugriff wird vorbereitet…|Preparazione dell’accesso offline…
An emergency copy is saved in this browser. Export your library as well.|Se ha guardado una copia de emergencia en este navegador. Exporta también tu biblioteca.|Eine Notfallkopie ist in diesem Browser gespeichert. Bibliothek zusätzlich exportieren.|Una copia di emergenza è salvata nel browser. Esporta anche la libreria.
Emergency backup recovered. Your latest changes are available.|Copia de emergencia recuperada. Tus últimos cambios están disponibles.|Notfallsicherung wiederhergestellt. Die letzten Änderungen sind verfügbar.|Backup di emergenza recuperato. Le ultime modifiche sono disponibili.
The account change could not be completed. Export the local copy before trying again.|No se pudo cambiar de cuenta. Exporta la copia local antes de reintentarlo.|Kontowechsel fehlgeschlagen. Vor einem erneuten Versuch die lokale Kopie exportieren.|Impossibile completare il cambio di account. Esporta la copia locale prima di riprovare.
Sync paused|Sincronización en pausa|Synchronisierung pausiert|Sincronizzazione sospesa
Beats per bar|Tiempos por compás|Schläge pro Takt|Movimenti per battuta
Beat unit|Unidad de tiempo|Zählzeit|Unità di movimento
Bars with clicks|Compases con clic|Takte mit Klick|Battute con clic
Silent bars|Compases silenciosos|Stumme Takte|Battute silenziose
Subdivide this beat|Subdividir este tiempo|Diesen Schlag unterteilen|Suddividi questo movimento
Copy beat 1 to all beats|Copiar el tiempo 1 a todos los tiempos|Schlag 1 auf alle Schläge kopieren|Copia il movimento 1 su tutti i movimenti
Ivory|Marfil|Elfenbein|Avorio
Play|Reproducir|Abspielen|Riproduci
Stop|Detener|Stopp|Ferma
New track|Nueva pista|Neue Spur|Nuova traccia
Using Renax|Uso de Renax|Renax verwenden|Usare Renax
MIDI triggering will be available in a future version.|La activación MIDI estará disponible en una próxima versión.|MIDI-Steuerung wird in einer zukünftigen Version verfügbar sein.|L’avvio tramite MIDI sarà disponibile in una prossima versione.
Select a bar or track to edit its rhythm. The pencil opens notation editing; the arrow undoes the last edit.|Selecciona un compás o pista para editar su ritmo. El lápiz abre el editor; la flecha deshace el último cambio.|Takt oder Spur zum Bearbeiten auswählen. Der Stift öffnet den Noteneditor; der Pfeil macht die letzte Änderung rückgängig.|Seleziona una battuta o traccia per modificarne il ritmo. La matita apre l’editor; la freccia annulla l’ultima modifica.
Timer|Cronómetro|Stoppuhr|Cronometro
Musical controls|Ajustes musicales|Musikeinstellungen|Impostazioni musicali
Workspace view|Vista de trabajo|Arbeitsansicht|Vista di lavoro
Blocks|Secciones|Abschnitte|Sezioni
Natural closed hi-hat|Charles cerrado natural|Natürliches geschlossenes Hi-Hat|Hi-hat chiuso naturale
Natural tambourine|Pandereta natural|Natürliches Tamburin|Tamburello naturale
Multitrack|Multipista|Mehrspurig|Multitraccia
Track|Pista|Track|Brano
Workspaces|Espacios de trabajo|Arbeitsbereiche|Aree di lavoro
Back to metronome|Volver al metrónomo|Zurück zum Metronom|Torna al metronomo
METRO|METRO|METRO|METRO
Mixed|Mixto|Gemischt|Misto
⏱ Count-in|⏱ Cuenta previa|⏱ Einzählen|⏱ Conteggio iniziale
NO.|N.º|ANZ.|N.
Play this section only|Reproducir solo esta sección|Nur diesen Abschnitt abspielen|Riproduci solo questa sezione
Settings|Preferencias|Einstellungen|Preferenze
⚙ Settings|⚙ Preferencias|⚙ Einstellungen|⚙ Preferenze
Language|Idioma|Sprache|Lingua
Interface language|Idioma de la interfaz|Oberflächensprache|Lingua dell’interfaccia
Interface|Interfaz|Oberfläche|Interfaccia
Close|Cerrar|Schließen|Chiudi
Controls|Ajustes|Regler|Controlli
Display|Visualización|Anzeige|Visualizzazione
Metronome|Metrónomo|Metronom|Metronomo
Polyrhythm|Polirritmia|Polyrhythmik|Poliritmia
Sequencer|Secuenciador|Sequenzer|Sequencer
Songs|Temas|Stücke|Brani
Practice|Entrenamiento|Training|Allenamento
Tempo (quarter note)|Tempo (negra)|Tempo (Viertelnote)|Tempo (semiminima)
Sound bank|Banco de sonidos|Klangbank|Banco suoni
Volume|Volumen|Lautstärke|Volume
Continuous|Progresivo|Stufenlos|Progressivo
Steps|Por etapas|Stufenweise|A gradini
Start|Inicio|Start|Inizio
Target|Llegada|Ziel|Arrivo
Beats|Tiempos|Schläge|Movimenti
Increment|Incremento|Schrittweite|Incremento
Curve|Curva|Kurve|Curva
minutes|minutos|Minuten|minuti
seconds|segundos|Sekunden|secondi
measures|compases|Takte|battute
Bars|Compases|Takte|Battute
Bar|Compás|Takt|Battuta
NUMBER OF BARS|NÚMERO DE COMPASES|TAKTANZAHL|NUMERO DI BATTUTE
Click on|Con clic|Mit Klick|Con clic
Rest|Silencio|Pause|Pausa
Off|Apagado|Aus|Spento
Click 1|Clic 1|Klick 1|Clic 1
Click 2|Clic 2|Klick 2|Clic 2
Click 3|Clic 3|Klick 3|Clic 3
Count-in|Cuenta previa|Einzählen|Conteggio iniziale
Voice cues|Guía vocal|Sprachansagen|Guida vocale
Back|Volver|Zurück|Indietro
Play song|Reproducir tema|Stück abspielen|Riproduci brano
Play this song only|Reproducir solo este tema|Nur dieses Stück abspielen|Riproduci solo questo brano
Start practice|Iniciar entrenamiento|Training starten|Avvia allenamento
Stop practice|Detener entrenamiento|Training stoppen|Ferma allenamento
Stop practice before playing a song|Detén el entrenamiento antes de reproducir un tema|Training vor der Stückwiedergabe stoppen|Ferma l’allenamento prima di riprodurre un brano
Stop playback before starting practice|Detén la reproducción antes de iniciar el entrenamiento|Wiedergabe vor dem Trainingsstart stoppen|Ferma la riproduzione prima dell’allenamento
Practice complete.|Entrenamiento terminado.|Training abgeschlossen.|Allenamento completato.
Preparing…|Preparando…|Vorbereitung…|Preparazione…
Loading audio...|Cargando audio...|Audio wird geladen...|Caricamento audio...
LOADING AUDIO...|CARGANDO AUDIO...|AUDIO WIRD GELADEN...|CARICAMENTO AUDIO...
Song title|Título del tema|Stücktitel|Titolo del brano
Song name|Nombre del tema|Stückname|Nome del brano
New song|Nuevo tema|Neues Stück|Nuovo brano
New playlist|Nueva lista|Neue Playlist|Nuova playlist
Playlist name|Nombre de la lista|Playlistname|Nome della playlist
Playlists|Listas|Playlists|Playlist
Playlist|Lista|Playlist|Playlist
Backup|Copia de seguridad|Sicherung|Backup
Label|Etiqueta|Bezeichnung|Etichetta
+ Add section|+ Añadir sección|+ Abschnitt hinzufügen|+ Aggiungi sezione
Add section|Añadir sección|Abschnitt hinzufügen|Aggiungi sezione
Rename|Renombrar|Umbenennen|Rinomina
Delete|Eliminar|Löschen|Elimina
Duplicate|Duplicar|Duplizieren|Duplica
Copy|Copiar|Kopieren|Copia
Move|Mover|Verschieben|Sposta
Cancel|Cancelar|Abbrechen|Annulla
Apply|Aplicar|Anwenden|Applica
Save|Guardar|Speichern|Salva
Export|Exportar|Exportieren|Esporta
Exports|Exportaciones|Exporte|Esportazioni
Available|Disponible|Verfügbar|Disponibile
Not available|No disponible|Nicht verfügbar|Non disponibile
Not set|Sin definir|Nicht festgelegt|Da definire
MIDI & triggering|MIDI y activación|MIDI und Steuerung|MIDI e avvio
Start trigger|Activación de inicio|Start-Auslöser|Comando di avvio
Start MIDI note|Nota MIDI de inicio|MIDI-Startnote|Nota MIDI di avvio
MIDI channel|Canal MIDI|MIDI-Kanal|Canale MIDI
MP3 export|Exportación MP3|MP3-Export|Esportazione MP3
MIDI export|Exportación MIDI|MIDI-Export|Esportazione MIDI
Interface layout|Diseño de la interfaz|Oberflächenaufbau|Disposizione dell’interfaccia
Choose MP3 or MIDI from Export in the playlist.|Elige MP3 o MIDI desde Exportar en la lista.|In der Playlist unter Export MP3 oder MIDI auswählen.|Scegli MP3 o MIDI da Esporta nella playlist.
MIDI triggering is reserved for a future update.|La activación MIDI está prevista para una próxima actualización.|MIDI-Steuerung ist für ein zukünftiges Update vorgesehen.|L’avvio tramite MIDI è previsto in un prossimo aggiornamento.
Musical controls are in the workspace. Technical options are grouped here.|Los ajustes musicales están en el área de trabajo. Las opciones técnicas se agrupan aquí.|Die Musikregler befinden sich im Arbeitsbereich. Technische Optionen sind hier zusammengefasst.|I controlli musicali sono nell’area di lavoro. Le opzioni tecniche sono raggruppate qui.
Select a section to edit it in the metronome.|Selecciona una sección para editarla en el metrónomo.|Abschnitt zum Bearbeiten im Metronom auswählen.|Seleziona una sezione per modificarla nel metronomo.
Select a note or rest|Selecciona una nota o silencio|Note oder Pause auswählen|Seleziona una nota o pausa
Edit notation|Editar partitura|Noten bearbeiten|Modifica partitura
Rhythm notation, Bravura font|Partitura rítmica, fuente Bravura|Rhythmusnotation, Schrift Bravura|Notazione ritmica, carattere Bravura
Circular metronome view|Vista circular del metrónomo|Kreisförmige Metronomansicht|Vista circolare del metronomo
Notation view|Vista de partitura|Notenansicht|Vista partitura
Display mode|Modo de visualización|Anzeigemodus|Modalità di visualizzazione
Mode|Modo|Modus|Modalità
Notation tools|Herramientas de partitura|Notenwerkzeuge|Strumenti della partitura
Note values: standard above, dotted below|Duraciones: normales arriba, con puntillo abajo|Notenwerte: oben einfach, unten punktiert|Durate: semplici sopra, puntate sotto
Playing: changes apply the next time this bar is played.|En reproducción: los cambios se aplican en la próxima repetición del compás.|Wiedergabe läuft: Änderungen gelten ab der nächsten Wiederholung dieses Takts.|Riproduzione in corso: le modifiche si applicano al prossimo passaggio della battuta.
Lengthening replaces the following notes in the group. Shortening adds a rest.|Alargar sustituye las notas siguientes del grupo. Acortar añade un silencio.|Verlängern ersetzt die folgenden Noten der Gruppe. Verkürzen fügt eine Pause ein.|Allungare sostituisce le note successive del gruppo. Accorciare aggiunge una pausa.
Unable to load notation. Try Notation again.|No se pudo cargar la partitura. Inténtalo de nuevo.|Noten konnten nicht geladen werden. Notenansicht erneut öffnen.|Impossibile caricare la partitura. Riprova ad aprirla.
Whole note|Redonda|Ganze Note|Semibreve
Half note|Blanca|Halbe Note|Minima
Quarter note|Negra|Viertelnote|Semiminima
Eighth note|Corchea|Achtelnote|Croma
Sixteenth note|Semicorchea|Sechzehntelnote|Semicroma
Thirty-second note|Fusa|Zweiunddreißigstelnote|Biscroma
Sixty-fourth note|Semifusa|Vierundsechzigstelnote|Semibiscroma
128th note|Garrapatea|Hundertachtundzwanzigstelnote|Nota da 1/128
256th note|Semigarrapatea|Zweihundertsechsundfünfzigstelnote|Nota da 1/256
Note|Nota|Note|Nota
Notes|Notas|Noten|Note
Custom grouping|Agrupación libre|Freie Gruppierung|Raggruppamento libero
Grouping|Agrupación|Gruppierung|Raggruppamento
Subdivision|Subdivisión|Unterteilung|Suddivisione
Subdivisions|Subdivisiones|Unterteilungen|Suddivisioni
Beams|Barrado|Balken|Raggruppamenti
Dotted|Con puntillo|Punktiert|Puntata
Beat|Tiempo|Schlag|Movimento
Wood click|Clic de madera|Holzklick|Clic di legno
Acoustic claves|Claves acústicas|Akustische Claves|Claves acustiche
Acoustic cowbell|Cencerro acústico|Akustische Kuhglocke|Campanaccio acustico
Muted triangle|Triángulo apagado|Gedämpfte Triangel|Triangolo smorzato
Acoustic shaker|Shaker acústico|Akustischer Shaker|Shaker acustico
Male voice EN|Voz masculina EN|Männliche Stimme EN|Voce maschile EN
Female voice EN|Voz femenina EN|Weibliche Stimme EN|Voce femminile EN
TR-808 kit|Kit TR-808|TR-808-Kit|Kit TR-808
Studio click|Clic de estudio|Studioklick|Clic da studio
Quartz metronome|Metrónomo de cuarzo|Quarzmetronom|Metronomo al quarzo
Dry tick|Tic seco|Trockener Tick|Tic secco
Electronic block|Bloque electrónico|Elektronischer Block|Blocco elettronico
Linear increase|Aumento lineal|Linearer Anstieg|Aumento lineare
Linear decrease|Descenso lineal|Lineare Abnahme|Diminuzione lineare
Linear increase then decrease|Aumento y descenso lineales|Linearer Anstieg und Abnahme|Aumento e diminuzione lineari
Linear decrease then increase|Descenso y aumento lineales|Lineare Abnahme und Anstieg|Diminuzione e aumento lineari
Curved increase|Aumento curvo|Gebogener Anstieg|Aumento curvo
Curved decrease|Descenso curvo|Gebogene Abnahme|Diminuzione curva
Curved increase then decrease|Aumento y descenso curvos|Gebogener Anstieg und Abnahme|Aumento e diminuzione curvi
Curved decrease then increase|Descenso y aumento curvos|Gebogene Abnahme und Anstieg|Diminuzione e aumento curvi
Exponential increase|Aumento exponencial|Exponentieller Anstieg|Aumento esponenziale
Exponential decrease|Descenso exponencial|Exponentielle Abnahme|Diminuzione esponenziale
Inverse exponential increase|Aumento exponencial inverso|Inverser exponentieller Anstieg|Aumento esponenziale inverso
Inverse exponential decrease|Descenso exponencial inverso|Inverse exponentielle Abnahme|Diminuzione esponenziale inversa
Tempo curve|Curva de tempo|Tempokurve|Curva del tempo
Tempo curves|Curvas de tempo|Tempokurven|Curve del tempo
Choose tempo curve|Elegir curva de tempo|Tempokurve wählen|Scegli curva del tempo
Starting BPM|BPM iniciales|Start-BPM|BPM iniziali
Target BPM|BPM finales|Ziel-BPM|BPM finali
Total duration in minutes|Duración total en minutos|Gesamtdauer in Minuten|Durata totale in minuti
Total duration in seconds|Duración total en segundos|Gesamtdauer in Sekunden|Durata totale in secondi
Practice duration unit|Unidad de duración del entrenamiento|Einheit der Trainingsdauer|Unità di durata dell’allenamento
Step duration unit|Unidad de duración de la etapa|Einheit der Stufendauer|Unità di durata del gradino
Back to playlist|Volver a la lista|Zurück zur Playlist|Torna alla playlist
Back to playlists|Volver a las listas|Zurück zu den Playlists|Torna alle playlist
Back to songs|Volver a los temas|Zurück zu den Stücken|Torna ai brani
Add count-in|Añadir cuenta previa|Einzählen hinzufügen|Aggiungi conteggio iniziale
Count-in actions|Acciones de cuenta previa|Einzählaktionen|Azioni del conteggio iniziale
Reset all|Restablecer todo|Alles zurücksetzen|Reimposta tutto
Undo last change|Deshacer último cambio|Letzte Änderung rückgängig|Annulla ultima modifica
Full screen|Pantalla completa|Vollbild|Schermo intero
Exit full screen|Salir de pantalla completa|Vollbild verlassen|Esci da schermo intero
Full screen is unavailable in this browser|La pantalla completa no está disponible en este navegador|Vollbild ist in diesem Browser nicht verfügbar|Schermo intero non disponibile in questo browser
Sign in and account|Acceso y cuenta|Anmeldung und Konto|Accesso e account
Decrease tempo by 1 BPM|Reducir tempo en 1 BPM|Tempo um 1 BPM verringern|Riduci il tempo di 1 BPM
Increase tempo by 1 BPM|Aumentar tempo en 1 BPM|Tempo um 1 BPM erhöhen|Aumenta il tempo di 1 BPM
Change tempo in Controls|Cambiar tempo en Ajustes|Tempo unter Regler ändern|Modifica il tempo nei Controlli
Choose location and export|Elegir ubicación y exportar|Speicherort wählen und exportieren|Scegli posizione ed esporta
MIDI — notes and tempo|MIDI — notas y tempo|MIDI — Noten und Tempo|MIDI — note e tempo
Creating MIDI…|Creando MIDI…|MIDI wird erstellt…|Creazione MIDI…
Export cancelled.|Exportación cancelada.|Export abgebrochen.|Esportazione annullata.
Checking MP3 level…|Comprobando nivel MP3…|MP3-Pegel wird geprüft…|Verifica del livello MP3…
Audio analysis is already running.|Ya hay un análisis de audio en curso.|Audioanalyse läuft bereits.|Analisi audio già in corso.
Invalid audio settings.|Ajustes de audio incorrectos.|Ungültige Audioeinstellungen.|Impostazioni audio non valide.
Unable to verify the MP3 level. No file was written.|No se pudo comprobar el nivel MP3. No se escribió ningún archivo.|MP3-Pegel konnte nicht geprüft werden. Es wurde keine Datei geschrieben.|Impossibile verificare il livello MP3. Nessun file scritto.
To choose the destination folder, export from Chrome or Edge on desktop.|Para elegir la carpeta de destino, exporta desde Chrome o Edge en un ordenador.|Zur Auswahl des Zielordners auf dem Computer mit Chrome oder Edge exportieren.|Per scegliere la cartella di destinazione, esporta da Chrome o Edge su computer.
This song is too long for MIDI export.|Este tema es demasiado largo para exportarlo a MIDI.|Dieses Stück ist für den MIDI-Export zu lang.|Questo brano è troppo lungo per l’esportazione MIDI.
Account|Cuenta|Konto|Account
Sign in|Iniciar sesión|Anmelden|Accedi
Sign out|Cerrar sesión|Abmelden|Esci
Create account|Crear cuenta|Konto erstellen|Crea account
Email address|Correo electrónico|E-Mail-Adresse|Indirizzo e-mail
Password|Contraseña|Passwort|Password
Forgot password?|¿Olvidaste la contraseña?|Passwort vergessen?|Password dimenticata?
My profile|Mi perfil|Mein Profil|Il mio profilo
Profile|Perfil|Profil|Profilo
Back up|Guardar copia|Sichern|Esegui backup
Restore|Restaurar|Wiederherstellen|Ripristina
Import|Importar|Importieren|Importa
Export backup|Exportar copia|Sicherung exportieren|Esporta backup
Import backup|Importar copia|Sicherung importieren|Importa backup
Local backup|Copia local|Lokale Sicherung|Backup locale
Cloud backup|Copia en la nube|Cloud-Sicherung|Backup cloud
Sync|Sincronizar|Synchronisieren|Sincronizza
Signed in|Sesión iniciada|Angemeldet|Accesso effettuato
Signed out|Sesión cerrada|Abgemeldet|Non connesso
Voices unavailable. Click sounds remain available.|Voces no disponibles. Los clics siguen disponibles.|Stimmen nicht verfügbar. Klickklänge bleiben verfügbar.|Voci non disponibili. I clic rimangono disponibili.
Invalid voice cue language.|Idioma de guía vocal incorrecto.|Ungültige Sprache für Sprachansagen.|Lingua della guida vocale non valida.
Custom value|Valor personalizado|Eigener Wert|Valore personalizzato
Destination playlist|Lista de destino|Ziel-Playlist|Playlist di destinazione
Rename track|Renombrar pista|Track umbenennen|Rinomina brano
Move track|Mover pista|Track verschieben|Sposta brano
Copy track|Copiar pista|Track kopieren|Copia brano
File volume|Volumen del archivo|Dateilautstärke|Volume del file
Boosted|Reforzado|Verstärkt|Potenziato
Original dynamics|Dinámica original|Originaldynamik|Dinamica originale
Saved in this browser|Guardado en este navegador|In diesem Browser gespeichert|Salvato in questo browser
Incompatible cloud data. Your library has not been replaced.|Datos de nube incompatibles. Tu biblioteca no se ha sustituido.|Inkompatible Cloud-Daten. Die Bibliothek wurde nicht ersetzt.|Dati cloud incompatibili. La libreria non è stata sostituita.
Conflict to resolve|Conflicto por resolver|Konflikt zu lösen|Conflitto da risolvere
Synced|Sincronizado|Synchronisiert|Sincronizzato
Cloud backup is not configured. No songs have been uploaded.|La copia en la nube no está configurada. No se ha enviado ningún tema.|Cloud-Sicherung nicht eingerichtet. Keine Stücke wurden hochgeladen.|Backup cloud non configurato. Nessun brano è stato caricato.
Local backup unavailable|Copia local no disponible|Lokale Sicherung nicht verfügbar|Backup locale non disponibile
Profile restored|Perfil restaurado|Profil wiederhergestellt|Profilo ripristinato
The latest 20 revisions of each item are shown. Cloud versions are never removed automatically.|Se muestran las últimas 20 revisiones de cada elemento. Las versiones en la nube nunca se eliminan automáticamente.|Die letzten 20 Versionen jedes Elements werden angezeigt. Cloud-Versionen werden nie automatisch gelöscht.|Sono mostrate le ultime 20 revisioni di ogni elemento. Le versioni cloud non vengono mai eliminate automaticamente.
Stay signed in|Mantener sesión iniciada|Angemeldet bleiben|Resta connesso
Export preserved local backup|Exportar copia local conservada|Aufbewahrte lokale Kopie exportieren|Esporta il backup locale conservato
No backup found.|No se encontró ninguna copia.|Keine Sicherung gefunden.|Nessun backup trovato.
Online sign-in unavailable: cloud backup is not configured.|Acceso en línea no disponible: la copia en la nube no está configurada.|Online-Anmeldung nicht verfügbar: Cloud-Sicherung nicht eingerichtet.|Accesso online non disponibile: backup cloud non configurato.
Forgot password|Olvidé mi contraseña|Passwort vergessen|Password dimenticata
If an account exists for this address, a password reset email will be sent.|Si existe una cuenta con esta dirección, se enviará un correo para restablecer la contraseña.|Falls ein Konto für diese Adresse besteht, wird eine E-Mail zum Zurücksetzen gesendet.|Se esiste un account per questo indirizzo, verrà inviata un’e-mail per reimpostare la password.
Verify my email|Verificar mi correo|E-Mail bestätigen|Verifica la mia e-mail
Retry sync|Reintentar sincronización|Synchronisierung erneut versuchen|Riprova sincronizzazione
Link Google to this account|Vincular Google a esta cuenta|Google mit diesem Konto verknüpfen|Collega Google a questo account
Both versions are kept until you choose.|Ambas versiones se conservan hasta que elijas.|Beide Versionen bleiben bis zur Auswahl erhalten.|Entrambe le versioni sono conservate fino alla scelta.
Local conflict to resolve|Conflicto local por resolver|Lokaler Konflikt zu lösen|Conflitto locale da risolvere
Another tab changed this library. Export your copy, then reload to retrieve the other version.|Otra pestaña modificó esta biblioteca. Exporta tu copia y recarga para recuperar la otra versión.|Ein anderer Tab hat diese Bibliothek geändert. Eigene Kopie exportieren, dann neu laden.|Un’altra scheda ha modificato la libreria. Esporta la tua copia, poi ricarica per recuperare l’altra versione.
Practice mode|Modo de entrenamiento|Trainingsmodus|Modalità di allenamento
Name|Nombre|Name|Nome
Description|Descripción|Beschreibung|Descrizione
Acoustic tambourine|Pandereta acústica|Akustisches Tamburin|Tamburello acustico
Acoustic hi-hat|Charles acústico|Akustisches Hi-Hat|Hi-hat acustico
New bar|Nuevo compás|Neuer Takt|Nuova battuta
MultiMétro presets|Preajustes multipista|Mehrspur-Presets|Preset multitraccia
Save as…|Guardar como…|Speichern unter…|Salva come…
Autosave|Guardado automático|Automatisch speichern|Salvataggio automatico
Save preset|Guardar preajuste|Preset speichern|Salva preset
Delete preset|Eliminar preajuste|Preset löschen|Elimina preset
Preset name|Nombre del preajuste|Presetname|Nome del preset
Track name|Nombre de la pista|Spurname|Nome della traccia
Incompatible preset.|Preajuste incompatible.|Inkompatibles Preset.|Preset incompatibile.
Unmute track|Activar pista|Spur aktivieren|Riattiva traccia
Mute track|Silenciar pista|Spur stummschalten|Silenzia traccia
Expand track|Expandir pista|Spur aufklappen|Espandi traccia
Collapse track|Contraer pista|Spur einklappen|Comprimi traccia
Edit bar|Editar compás|Takt bearbeiten|Modifica battuta
Close editor|Cerrar editor|Editor schließen|Chiudi editor
Sound|Sonido|Klang|Suono
Create a bar to get started.|Crea un compás para empezar.|Zum Starten einen Takt erstellen.|Crea una battuta per iniziare.
Practice is available in Sequencer|El entrenamiento está disponible en Secuenciador|Training ist im Sequenzer verfügbar|L’allenamento è disponibile nel Sequencer
Progressive acceleration|Aceleración progresiva|Stufenlose Beschleunigung|Accelerazione progressiva
Target (BPM)|Llegada (BPM)|Ziel (BPM)|Arrivo (BPM)
The starting tempo must stay below the target tempo.|El tempo inicial debe ser menor que el final.|Das Starttempo muss unter dem Zieltempo bleiben.|Il tempo iniziale deve restare inferiore a quello finale.
The target tempo must be greater than the starting tempo.|El tempo final debe ser mayor que el inicial.|Das Zieltempo muss über dem Starttempo liegen.|Il tempo finale deve essere superiore a quello iniziale.
Invalid block acceleration.|Aceleración de sección incorrecta.|Ungültige Abschnittsbeschleunigung.|Accelerazione della sezione non valida.
Tempo is too slow for this MIDI export.|Tempo demasiado lento para esta exportación MIDI.|Tempo für diesen MIDI-Export zu langsam.|Tempo troppo lento per questa esportazione MIDI.
Visual synchronization|Sincronización visual|Visuelle Synchronisierung|Sincronizzazione visiva
Manual offset (ms)|Compensación manual (ms)|Manueller Versatz (ms)|Compensazione manuale (ms)
The automatic audio output delay is added to this value.|El retraso automático de la salida de audio se suma a este valor.|Die automatische Verzögerung der Audioausgabe wird zu diesem Wert addiert.|Il ritardo automatico dell’uscita audio viene aggiunto a questo valore.
Calibrate|Calibrar|Kalibrieren|Calibra
Tap in time|Marca el ritmo|Im Takt tippen|Tocca a tempo
Tap at least 5 times with the click, then apply the median.|Marca al menos 5 golpes con el clic y aplica la mediana.|Mindestens fünfmal zum Klick tippen, dann den Median anwenden.|Tocca almeno 5 volte seguendo il clic, poi applica la mediana.
{count} taps recorded|{count} golpes registrados|{count} Anschläge erfasst|{count} tocchi registrati
Calibration saved.|Calibración guardada.|Kalibrierung gespeichert.|Calibrazione salvata.
Invalid value or local saving unavailable.|Valor incorrecto o guardado local no disponible.|Ungültiger Wert oder lokale Speicherung nicht verfügbar.|Valore non valido o salvataggio locale non disponibile.
Audio unavailable for calibration.|Audio no disponible para calibrar.|Audio für die Kalibrierung nicht verfügbar.|Audio non disponibile per la calibrazione.
Duration|Duración|Dauer|Durata
Light|Claro|Hell|Chiaro
Dark|Oscuro|Dunkel|Scuro
Theme|Tema|Design|Tema
Silent|Silencioso|Stumm|Silenzioso
Repeat|Repetir|Wiederholen|Ripeti
Group {n}|Grupo {n}|Gruppe {n}|Gruppo {n}
Group {n} size|Tamaño del grupo {n}|Größe der Gruppe {n}|Dimensione del gruppo {n}
Bar {n}|Compás {n}|Takt {n}|Battuta {n}
{n} bars|{n} compases|{n} Takte|{n} battute
{n} bar|{n} compás|{n} Takt|{n} battuta
{n} sections|{n} secciones|{n} Abschnitte|{n} sezioni
{n} songs|{n} temas|{n} Stücke|{n} brani
{n} song|{n} tema|{n} Stück|{n} brano
Loop {name}|Reproducir {name} en bucle|{name} wiederholen|Ripeti {name}
{name} options|Opciones de {name}|Optionen für {name}|Opzioni di {name}
Sound bank · {name}|Banco de sonidos · {name}|Klangbank · {name}|Banco suoni · {name}
Beat {n} subdivision · {name}|Subdivisión del tiempo {n} · {name}|Unterteilung von Schlag {n} · {name}|Suddivisione del movimento {n} · {name}
Replace preset {name}|Sustituir preajuste {name}|Preset {name} ersetzen|Sostituisci preset {name}
Delete preset {name}|Eliminar preajuste {name}|Preset {name} löschen|Elimina preset {name}
Edit beat {n}|Editar tiempo {n}|Schlag {n} bearbeiten|Modifica movimento {n}
Bar {n} tempo|Tempo del compás {n}|Tempo von Takt {n}|Tempo della battuta {n}
Loop bar {n}|Repetir compás {n}|Takt {n} wiederholen|Ripeti battuta {n}
Bar {n} options|Opciones del compás {n}|Optionen für Takt {n}|Opzioni della battuta {n}
Play section only: {name}|Reproducir solo sección: {name}|Nur Abschnitt abspielen: {name}|Riproduci solo sezione: {name}
Play song: {name}|Reproducir tema: {name}|Stück abspielen: {name}|Riproduci brano: {name}
Open playlist: {name}|Abrir lista: {name}|Playlist öffnen: {name}|Apri playlist: {name}
Playlist actions: {name}|Acciones de la lista: {name}|Playlist-Aktionen: {name}|Azioni della playlist: {name}
Section actions: {name}|Acciones de la sección: {name}|Abschnittsaktionen: {name}|Azioni della sezione: {name}
Actions for {name}|Acciones de {name}|Aktionen für {name}|Azioni per {name}
Open {name}|Abrir {name}|{name} öffnen|Apri {name}
Delete playlist {name}|Eliminar lista {name}|Playlist {name} löschen|Elimina playlist {name}
Delete {name}|Eliminar {name}|{name} löschen|Elimina {name}
Preparing voice cues…|Preparando guía vocal…|Sprachansagen werden vorbereitet…|Preparazione della guida vocale…
Voice cues ready · {n} count-in bars.|Guía vocal lista · {n} compases de cuenta previa.|Sprachansagen bereit · {n} Einzähltakte.|Guida vocale pronta · {n} battute di conteggio iniziale.
Press and drag to move · Alt + arrow to reorder|Mantén y arrastra para mover · Alt + flecha para reordenar|Zum Verschieben gedrückt halten · Alt + Pfeil zum Umordnen|Tieni premuto e trascina · Alt + freccia per riordinare
Press and drag to move|Mantén y arrastra para mover|Zum Verschieben gedrückt halten|Tieni premuto e trascina per spostare
Total duration:|Duración total:|Gesamtdauer:|Durata totale:
stops at the end of the song|se detiene al final del tema|stoppt am Ende des Stücks|si ferma alla fine del brano
first section tempo|tempo de la primera sección|Tempo des ersten Abschnitts|tempo della prima sezione
Sample supplied by Renax|Muestra proporcionada por Renax|Sample von Renax bereitgestellt|Campione fornito da Renax
Acoustic sample · CC0 · {name}|Muestra acústica · CC0 · {name}|Akustisches Sample · CC0 · {name}|Campione acustico · CC0 · {name}
Metronome sample · CC0 · {name}|Muestra de metrónomo · CC0 · {name}|Metronom-Sample · CC0 · {name}|Campione di metronomo · CC0 · {name}
Note {n} · duration {d} unit(s)|Nota {n} · duración {d} unidades|Note {n} · Dauer {d} Einheiten|Nota {n} · durata {d} unità
Rest {n} · duration {d} unit(s)|Silencio {n} · duración {d} unidades|Pause {n} · Dauer {d} Einheiten|Pausa {n} · durata {d} unità
Presets|Preajustes|Presets|Preset
Workspace presets|Preajustes del espacio|Presets des Bereichs|Preset dell’area
New|Nuevo|Neu|Nuovo
No preset|Ningún preajuste|Kein Preset|Nessun preset
Choose a preset|Elegir un preajuste|Preset auswählen|Scegli un preset
Load|Cargar|Laden|Carica
Confirm|Confirmar|Bestätigen|Conferma
Independent local library · save explicitly|Biblioteca local independiente · guardar de forma explícita|Unabhängige lokale Bibliothek · ausdrücklich speichern|Libreria locale indipendente · salvataggio esplicito`;
  const catalogs = { es: {}, de: {}, it: {} };
  for (const line of rows.split('\n')) {
    const [key, es, de, it] = line.split('|');
    if (!key || !es || !de || !it) throw Error('Invalid offline translation row');
    for (const [language, value] of Object.entries({ es, de, it })) catalogs[language][key] = value;
  }
  window.RENAX_LOCALES = Object.freeze(catalogs);
})();
