# Clinica Aurora

Clinica Aurora è un sito dimostrativo responsive per una clinica: presenta i servizi, permette di cercare una disponibilità, mostra alcuni specialisti e simula una richiesta di appuntamento. Il progetto è pronto per **Visual Studio 2026**, usa **ASP.NET Core e .NET 10** come server principale e mantiene un piccolo server Node.js come alternativa.

> **Importante:** è una demo didattica. Salva richieste di appuntamento e dati di contatto nel database locale, ma non vende farmaci e non gestisce cartelle cliniche. Non deve essere esposta su Internet o usata con dati sanitari reali senza autenticazione, consenso, cifratura e adeguamento normativo.

## Indice

1. [Cosa fa il programma](#cosa-fa-il-programma)
2. [Avvio con Visual Studio 2026](#avvio-con-visual-studio-2026)
3. [Come funziona una richiesta](#come-funziona-una-richiesta)
4. [Architettura e responsabilità dei file](#architettura-e-responsabilità-dei-file)
5. [Funzionamento del frontend](#funzionamento-del-frontend)
6. [Funzionamento del server ASP.NET Core](#funzionamento-del-server-aspnet-core)
7. [Server Node.js alternativo](#server-nodejs-alternativo)
8. [Personalizzazione](#personalizzazione)
9. [Database SQL Server e SSMS 21](#database-sql-server-e-ssms-21)
10. [API CRUD](#api-crud)
11. [Ottimizzazioni delle prestazioni](#ottimizzazioni-delle-prestazioni)
12. [Limiti della demo e passaggio alla produzione](#limiti-della-demo-e-passaggio-alla-produzione)
13. [Risoluzione dei problemi](#risoluzione-dei-problemi)

## Cosa fa il programma

La pagina è organizzata come un sito “one page”: i collegamenti del menu scorrono verso sezioni della stessa pagina. Specialità, sedi, medici, appuntamenti e prodotti sono conservati in SQL Server.

- **Hero:** presenta la clinica, la prossima disponibilità e i pulsanti principali.
- **Ricerca rapida:** carica specialità, sede e medici dal database e prepara il modulo di prenotazione.
- **Servizi:** descrive visite specialistiche, telemedicina e farmacia.
- **Specialisti:** mostra profili e disponibilità di esempio.
- **Farmacia:** è una vetrina grafica. Il pulsante informa che il negozio sarà disponibile in futuro.
- **Prenotazione:** apre un elemento HTML `<dialog>`, valida i campi e salva la richiesta nella tabella `Appointments`.
- **Responsive design:** il layout passa da più colonne a una colonna e il menu diventa compatto su tablet e telefoni.
- **Accessibilità di base:** sono presenti testi alternativi, etichette, attributi ARIA e rispetto di `prefers-reduced-motion`.

## Avvio con Visual Studio 2026

### Requisiti

Apri **Visual Studio Installer** e verifica che sia installato il carico di lavoro **Sviluppo ASP.NET e Web**, comprensivo del supporto a .NET 10.

### Procedura consigliata

1. Scarica o estrai l'intera cartella del progetto, senza spostare singolarmente i file.
2. Apri `ClinicaAurora.sln` con Visual Studio 2026.
3. In **Esplora soluzioni**, verifica che `ClinicaAurora` sia il progetto di avvio. Se non lo è, fai clic destro sul progetto e scegli **Imposta come progetto di avvio**.
4. Premi **F5** per eseguire con il debugger oppure **Ctrl+F5** per eseguire senza debugger.
5. Visual Studio compila l'applicazione, avvia Kestrel e apre automaticamente il browser.

Il profilo usa questi indirizzi:

- `https://localhost:7043`
- `http://localhost:5043`

Al primo avvio HTTPS, Visual Studio può chiedere di autorizzare il certificato locale di sviluppo. Per avviare il sito non servono `npm install`, Live Server o altri pacchetti; `npm ci` installa soltanto gli strumenti per i test browser.

### Avvio rapido su Windows

Facendo doppio clic su `avvia-sito.bat`, lo script:

1. si posiziona nella cartella corretta;
2. cerca il comando `dotnet`;
3. se lo trova, esegue il progetto ASP.NET Core;
4. altrimenti cerca Node.js ed esegue il server alternativo;
5. se non trova nessuno dei due, mostra cosa installare.

### Avvio da terminale

Con .NET SDK 10:

```powershell
dotnet run --project ClinicaAurora.csproj
```

Con Node.js 18 o successivo:

```powershell
npm start
```

Per avviare Node.js e aprire anche il browser predefinito:

```powershell
npm run start:open
```

## Come funziona una richiesta

Quando il browser apre, per esempio, `https://localhost:7043/`, avviene questa sequenza:

1. **Kestrel** riceve la richiesta HTTP.
2. `Program.cs` esegue `UseDefaultFiles()`, che traduce la richiesta `/` nella ricerca di `index.html`.
3. `UseStaticFiles()` cerca il file dentro `wwwroot` e lo restituisce con il tipo di contenuto corretto.
4. Il browser legge `index.html` e richiede separatamente `styles.css`, `script.js` e `assets/doctor.svg`.
5. Il CSS costruisce il layout e applica le media query in base alla larghezza dello schermo.
6. JavaScript collega i gestori degli eventi ai pulsanti, al menu e al modulo.
7. Se nessun file o endpoint corrisponde al percorso, `MapFallbackToFile("index.html")` riporta alla pagina principale.

La pagina HTML rimane statica, ma JavaScript interroga le API ASP.NET Core. Le API usano Entity Framework Core per leggere e scrivere SQL Server, quindi gli aggiornamenti diventano disponibili senza modificare manualmente l'HTML.

## Architettura e responsabilità dei file

```text
KLINIK/
├── ClinicaAurora.sln              # Soluzione aperta da Visual Studio
├── ClinicaAurora.csproj           # Tipo di progetto e versione .NET
├── Program.cs                     # Pipeline HTTP ASP.NET Core
├── appsettings.json               # Connessione a SQL Server e logging
├── Data/                          # DbContext e inizializzazione dei dati
├── Models/                        # Tabelle rappresentate come classi C#
├── Dtos/                          # Contratti JSON accettati dalle API
├── Endpoints/                     # Operazioni CRUD HTTP
├── database/
│   ├── schema.sql                 # Creazione manuale alternativa da SSMS
│   ├── expansion.sql              # Tabelle e dati aggiuntivi idempotenti
│   └── stored-procedures.sql      # Procedure e indici usati dalle API
├── Properties/
│   └── launchSettings.json        # URL, browser e ambiente Development
├── wwwroot/                       # Unica cartella pubblicamente accessibile
│   ├── index.html                 # Contenuto e struttura semantica
│   ├── styles.css                 # Tema, componenti e responsive design
│   ├── script.js                  # Interazioni eseguite nel browser
│   └── assets/
│       └── doctor.svg             # Illustrazione vettoriale della hero
├── server.mjs                     # Server locale Node.js alternativo
├── package.json                   # Comandi npm, senza dipendenze
├── avvia-sito.bat                 # Avvio facilitato su Windows
└── .vscode/                       # Avvio e attività per Visual Studio Code
```

### `ClinicaAurora.csproj`

Usa l'SDK `Microsoft.NET.Sdk.Web`, quindi Visual Studio riconosce un'applicazione ASP.NET Core. `TargetFramework` è `net10.0`; `Nullable` abilita i controlli sui valori null e `ImplicitUsings` rende disponibili automaticamente gli spazi dei nomi più comuni. I pacchetti NuGet includono Entity Framework Core SQL Server e, su Windows, ICU app-local.

### `ClinicaAurora.sln`

Raggruppa il progetto e le configurazioni Debug/Release. È il file da aprire in Visual Studio: non contiene logica applicativa.

### `Properties/launchSettings.json`

Il profilo `ClinicaAurora` dice a Visual Studio di avviare il progetto, aprire il browser, mostrare i messaggi di avvio e impostare l'ambiente `Development`. Gli URL definiti qui valgono per l'esecuzione locale, non per la pubblicazione su un server reale.

### `wwwroot`

ASP.NET Core considera `wwwroot` la radice web. Un file fuori da questa cartella non viene pubblicato da `UseStaticFiles()`. Questa separazione evita, per esempio, che il browser possa scaricare il file di soluzione o il codice del server.

## Funzionamento del frontend

### Struttura HTML

`index.html` contiene elementi semantici (`header`, `nav`, `main`, `section`, `article`, `footer`) e assegna un `id` alle sezioni raggiungibili dal menu. Le classi sono usate dal CSS, mentre gli attributi `data-book` permettono a più pulsanti di condividere la stessa logica JavaScript senza duplicare identificatori.

Il modulo usa `required` e `type="tel"` per la validazione HTML di base. Il componente `<dialog>` fornisce nativamente focus, modalità modale e sfondo. Il simbolo di ricerca è definito una volta dentro uno `<symbol>` SVG e riutilizzato con `<use>`.

### Stili CSS

Il foglio di stile è diviso logicamente in quattro livelli:

1. le variabili in `:root` definiscono la palette (`--green`, `--orange`, `--cream` e così via);
2. le regole base costruiscono header, pulsanti, schede, dialog e sezioni desktop;
3. la media query a `850px` trasforma griglie e navigazione per tablet;
4. la media query a `560px` adatta tipografia e contenuti ai telefoni;
5. `prefers-reduced-motion` disabilita le animazioni per chi lo ha richiesto nel sistema operativo.

### JavaScript, passo per passo

- `dialog` e `form` memorizzano riferimenti agli elementi usati più volte.
- `querySelectorAll('[data-book]')` collega tutti i pulsanti di prenotazione a `showModal()`.
- Il pulsante X e il clic sullo sfondo chiamano `dialog.close()`.
- L'evento `submit` usa `preventDefault()`, costruisce il JSON e invia la prenotazione a `/api/appointments`; il codice restituito dal database viene mostrato nella conferma.
- Il pulsante menu alterna la classe `open` e aggiorna `aria-expanded`.
- `IntersectionObserver` aggiunge la classe `visible` agli elementi che entrano nello schermo, attivando la transizione CSS senza un listener continuo sullo scroll.
- `loadReferenceData()` carica in parallelo specialità, sedi e medici; la ricerca filtra i medici e apre lo stesso dialog.

## Funzionamento del server ASP.NET Core

`Program.cs` usa il modello minimale di ASP.NET Core:

```csharp
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
```

Il builder legge impostazioni, profilo e variabili d'ambiente. La pipeline viene poi costruita nell'ordine seguente:

```csharp
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapFallbackToFile("index.html");
```

L'ordine è importante: prima viene individuato il documento predefinito, poi si tenta di restituire un file reale, infine si applica il fallback. `app.Run()` mette il server in ascolto fino all'arresto da Visual Studio o tramite `Ctrl+C`.

## Server Node.js alternativo

`server.mjs` esiste per chi non dispone di .NET. Usa esclusivamente moduli inclusi in Node.js:

- `node:http` crea il server;
- `node:fs` legge e invia i file come stream;
- `node:path` risolve percorsi Windows e Unix e blocca l'uscita da `wwwroot`;
- `node:child_process` apre il browser con `--open`;
- la mappa `contentTypes` assegna i MIME type corretti;
- le risorse mancanti restituiscono HTTP 404 e gli URL non validi HTTP 400;
- `SIGINT` e `SIGTERM` consentono un arresto pulito.

Il server ascolta per impostazione predefinita su `127.0.0.1:4173`. È possibile cambiare la porta:

```powershell
$env:PORT=8080; npm start
```

Il server Node pubblica soltanto la parte grafica e non si collega a SQL Server. Per caricare o modificare i dati e registrare prenotazioni bisogna avviare il progetto ASP.NET Core da Visual Studio o con `dotnet run`.

## Personalizzazione

### Cambiare testi e sezioni

Modifica `wwwroot/index.html`. Mantieni gli `id` (`servizi`, `specialisti`, `farmacia`, `contatti`) se vuoi conservare il funzionamento dei link del menu.

### Cambiare colori

Modifica le variabili all'inizio di `wwwroot/styles.css`. Per esempio, `--green` controlla gran parte del colore istituzionale e `--orange` gli elementi in evidenza.

### Aggiungere uno specialista

Aggiungi il medico tramite `/api/doctors` oppure nella tabella `Doctors` da SSMS, indicando una specialità e una sede esistenti. La pagina genera automaticamente le schede leggendo il database.

### Estendere la prenotazione

Il salvataggio di base è già collegato a SQL Server. Per un impiego reale occorre inoltre:

1. aggiungere un calendario con slot e durata delle prestazioni;
2. autenticare pazienti e personale;
3. inviare email di conferma e promemoria;
4. registrare audit e modifiche di stato;
5. cifrare i dati sensibili e gestire il consenso;
6. definire conservazione, backup e cancellazione dei dati.

La validazione nel browser non sostituisce mai quella sul server.

## Database SQL Server e SSMS 21

### Collegamento configurato

L'applicazione usa Entity Framework Core con il provider SQL Server. La stringa di connessione in `appsettings.json` è già configurata per:

```text
Server:   STEFANO-PC\SQLEXPRESS
Database: KlinikDb
Accesso:  Autenticazione di Windows
```

La stringa completa è:

```text
Server=STEFANO-PC\SQLEXPRESS;Database=KlinikDb;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True
```

`Trusted_Connection=True` significa che SQL Server usa l'account Windows con cui viene avviato Visual Studio. Non vengono salvate password nel repository.

### Preparazione di SQL Server Express

1. Apri **SQL Server Configuration Manager**.
2. Verifica che il servizio **SQL Server (SQLEXPRESS)** sia in esecuzione.
3. Apri **SQL Server Management Studio 21**.
4. In **Nome server** inserisci `STEFANO-PC\SQLEXPRESS`.
5. Seleziona **Autenticazione di Windows** e premi **Connetti**.
6. Avvia il sito da Visual Studio. Al primo avvio Entity Framework crea automaticamente `KlinikDb`, tabelle, relazioni, indici e dati iniziali.
7. In SSMS fai clic destro su **Database** e scegli **Aggiorna** per vedere `KlinikDb`.

L'account Windows che esegue il progetto deve avere il permesso di creare il database. Se non lo possiede, un amministratore può eseguire `database/schema.sql` in SSMS. Lo script è alternativo alla creazione automatica: non va eseguito dopo che Entity Framework ha già creato il database.

### Tabelle

| Tabella | Contenuto | Relazioni principali |
|---|---|---|
| `Specialties` | Specialità della clinica | Uno-a-molti con `Doctors` |
| `Locations` | Sedi fisiche e telemedicina | Uno-a-molti con `Doctors` |
| `Doctors` | Medici, biografia e disponibilità | Collegata a specialità e sede |
| `Appointments` | Paziente, recapiti, data, stato e note | Collegata a un medico |
| `PharmacyProducts` | Catalogo, prezzo, giacenza e stato | Indipendente |
| `MedicalServices` | Prestazioni, durata, prezzo e stato | Collegata a una specialità |
| `DoctorServices` | Prestazioni effettuate dai medici | Relazione molti-a-molti |
| `DoctorSchedules` | Giorni, orari e durata degli slot | Collegata a un medico |

La coppia `DoctorId` + `AppointmentDate` è univoca: SQL Server impedisce che lo stesso medico riceva due prenotazioni nello stesso istante. Le eliminazioni di specialità, sedi o medici già utilizzati vengono bloccate per non lasciare dati orfani.

### Modificare i dati da SSMS

In SSMS espandi **KlinikDb → Tabelle**, fai clic destro su una tabella e usa:

- **Seleziona le prime 1000 righe** per consultare i dati;
- **Modifica le prime 200 righe** per aggiungere o aggiornare manualmente;
- **Nuova query** per eseguire istruzioni SQL controllate.

Esempi:

```sql
USE KlinikDb;

-- Aggiunta di una specialità
INSERT dbo.Specialties (Name, Description)
VALUES (N'Oculistica', N'Prevenzione e cura della vista');

-- Aggiornamento della disponibilità di un medico
UPDATE dbo.Doctors
SET IsAvailable = 0
WHERE Id = 1;

-- Eliminazione di un prodotto non più venduto
DELETE dbo.PharmacyProducts
WHERE Id = 3;
```

Prima di cancellare record direttamente da SSMS, controlla sempre le relazioni. Per le normali operazioni applicative è preferibile usare le API, che applicano validazione e restituiscono errori comprensibili.

### Cambiare server o istanza

Modifica soltanto `ConnectionStrings:KlinikDatabase` in `appsettings.json`. Per esempio, per un'istanza locale predefinita:

```json
"KlinikDatabase": "Server=localhost;Database=KlinikDb;Trusted_Connection=True;TrustServerCertificate=True"
```

Dopo una modifica chiudi e riavvia Visual Studio. Non pubblicare mai una stringa contenente nome utente o password: in produzione usa Secret Manager, variabili d'ambiente o un archivio di segreti.

## API CRUD

Il backend espone API JSON complete per leggere, aggiungere, aggiornare ed eliminare i dati:

| Risorsa | Indirizzo | GET | POST | PUT | DELETE |
|---|---|:---:|:---:|:---:|:---:|
| Specialità | `/api/specialties` | ✓ | ✓ | `/{id}` | `/{id}` |
| Sedi | `/api/locations` | ✓ | ✓ | `/{id}` | `/{id}` |
| Medici | `/api/doctors` | ✓ | ✓ | `/{id}` | `/{id}` |
| Appuntamenti | `/api/appointments` | ✓ | ✓ | `/{id}` | `/{id}` |
| Prodotti | `/api/products` | ✓ | ✓ | `/{id}` | `/{id}` |
| Prestazioni | `/api/medical-services` | ✓ | ✓ | `/{id}` | `/{id}` |
| Turni dei medici | `/api/doctor-schedules` | ✓ | ✓ | `/{id}` | `/{id}` |

Le chiamate `GET` non modificano i dati. `POST` crea un record, `PUT` sostituisce i dati modificabili e `DELETE` elimina il record. Le risposte usano codici HTTP standard: `201` per la creazione, `204` per modifica/eliminazione, `400` per dati non validi, `404` per record inesistenti e `409` per conflitti.

Esempio PowerShell per leggere i medici:

```powershell
Invoke-RestMethod https://localhost:7043/api/doctors
```

Esempio per aggiungere un prodotto:

```powershell
$prodotto = @{
  name = "Crema viso"
  category = "Dermocosmesi"
  price = 22.90
  stockQuantity = 15
  isActive = $true
  description = "Crema idratante quotidiana"
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri https://localhost:7043/api/products `
  -ContentType "application/json" `
  -Body $prodotto
```

Il sito usa già queste API per caricare specialità, sedi e medici e per registrare una prenotazione. Per ragioni di sicurezza, le modifiche e la lettura degli appuntamenti richiedono ora il login amministrativo; la creazione pubblica delle prenotazioni resta accessibile senza login.

### Stored procedure utilizzate dal sito

Il backend chiama direttamente le seguenti procedure:

| Procedura | Utilizzo |
|---|---|
| `usp_Doctor_Search` | Filtra i medici per specialità, sede e disponibilità |
| `usp_Appointment_GetRange` | Recupera l'agenda in un intervallo temporale |
| `usp_Appointment_Create` | Registra atomicamente una prenotazione |
| `usp_Appointment_Cancel` | Annulla senza eliminare lo storico |
| `usp_Appointment_SetStatus` | Cambia lo stato con valori controllati |
| `usp_Product_GetAvailable` | Cerca prodotti attivi e disponibili |
| `usp_Product_DecreaseStock` | Scala la giacenza in modo atomico |

`Data/DatabaseInitializer.cs` esegue automaticamente `database/stored-procedures.sql` dopo la creazione e il popolamento del database. Lo script usa `CREATE OR ALTER` e controlla l'esistenza degli indici, quindi può essere eseguito più volte senza duplicare gli oggetti.

Sono disponibili inoltre questi indirizzi specializzati:

```text
POST /api/appointments/{id}/cancel
PUT  /api/appointments/{id}/status
POST /api/products/{id}/decrease-stock
```

Esempio di aggiornamento dello stato:

```powershell
Invoke-RestMethod `
  -Method Put `
  -Uri https://localhost:7043/api/appointments/1/status `
  -ContentType "application/json" `
  -Body '{"status":"Confermata"}'
```

La normale `DELETE /api/appointments/{id}` rimane disponibile per amministrazione e test, ma il flusso applicativo dovrebbe preferire `/cancel`, così lo storico viene conservato.

### Dati aggiuntivi inclusi

`database/expansion.sql` amplia automaticamente anche un database `KlinikDb` già esistente. Aggiunge:

- quattordici specialità aggiuntive, comprendenti Oculistica, Ortopedia, Ginecologia, Neurologia, Nutrizione, Endocrinologia, Gastroenterologia, Pneumologia, Urologia, Psichiatria, Fisiatria, Allergologia, Otorinolaringoiatria e Odontoiatria;
- sette sedi aggiuntive tra Milano, Monza e Bergamo;
- diciassette nuovi medici con biografia, specialità e sede;
- venti prestazioni mediche con durata e prezzo;
- associazioni automatiche tra medici e prestazioni della stessa specialità;
- turni dimostrativi di lunedì, mercoledì e venerdì;
- ventidue nuovi prodotti tra integratori, dermocosmesi, medicazione, dispositivi, igiene orale e benessere respiratorio.

Lo script controlla ogni record o oggetto prima dell'inserimento e può quindi essere rieseguito. Le nuove API consentono di mantenere questi dati senza modificare direttamente l'HTML:

```text
GET    /api/medical-services?specialtyId=1&active=true
POST   /api/medical-services
PUT    /api/medical-services/{id}
DELETE /api/medical-services/{id}
PUT    /api/medical-services/{serviceId}/doctors/{doctorId}
DELETE /api/medical-services/{serviceId}/doctors/{doctorId}

GET    /api/doctor-schedules?doctorId=1
POST   /api/doctor-schedules
PUT    /api/doctor-schedules/{id}
DELETE /api/doctor-schedules/{id}
```

## Ottimizzazioni delle prestazioni

Il progetto applica le ottimizzazioni adatte alle sue dimensioni senza introdurre un processo di build o dipendenze aggiuntive:

- **Compressione HTTP:** ASP.NET Core negozia Brotli/Gzip tramite `AddResponseCompression`; il server Node alternativo supporta Gzip per HTML, CSS, JavaScript, JSON e SVG.
- **Cache differenziata:** `index.html` viene rivalidato, mentre CSS, JavaScript e SVG con parametro `?v=` ricevono `max-age=31536000, immutable`. Quando un asset cambia, bisogna aggiornare il valore versione in `index.html`.
- **Nessun font remoto:** la grafica usa lo stack tipografico del sistema, eliminando richieste a Google Fonts, dipendenze di rete e possibili ritardi nel testo.
- **Risorsa principale prioritaria:** l'SVG della hero dichiara dimensioni, `fetchpriority="high"` e decodifica asincrona; non usa lazy loading perché appare immediatamente.
- **JavaScript non bloccante:** lo script usa `defer` e viene eseguito dopo il parsing del documento.
- **Animazioni efficienti:** `IntersectionObserver` rimuove dall'osservazione ogni elemento dopo la prima animazione; `prefers-reduced-motion` continua a tutelare chi riduce i movimenti.
- **Header di sicurezza:** entrambi i server inviano CSP, `nosniff`, Referrer Policy e Permissions Policy. Oltre a ridurre la superficie d'attacco, la CSP impedisce caricamenti accidentali da origini non autorizzate.

Durante lo sviluppo, dopo una modifica a `styles.css`, `script.js` o `doctor.svg`, incrementa la versione usata negli URL, per esempio da `?v=20260923` a `?v=20260924`. In questo modo i browser scaricano il nuovo contenuto pur mantenendo efficiente la cache delle versioni precedenti.

Per misurare le prestazioni reali è consigliato usare Lighthouse e la scheda Network degli strumenti di sviluppo, controllando LCP, CLS, INP, numero di richieste e byte trasferiti. Le future pagine con fotografie dovrebbero usare immagini AVIF/WebP, dimensioni esplicite, `srcset` e `loading="lazy"` soltanto sotto la piega.

## Limiti della demo e passaggio alla produzione

Attualmente:

- il calendario propone slot reali da turni, prestazioni e assenze; il personale gestisce turni e assenze tramite API, senza un pannello amministrativo;
- il form salva dati di contatto, ma non invia ancora email o promemoria;
- la farmacia non contiene catalogo, carrello o pagamenti;
- è presente una pagina amministrativa demo per le visite; il login amministrativo è presente; l’area paziente non è ancora implementata;
- SQL Server è configurato, mentre email, audit applicativo e monitoraggio non lo sono ancora;
- il sito usa font di sistema per restare veloce e funzionare anche senza Internet.

Prima di usare il progetto in produzione servono analisi di sicurezza, informativa privacy, gestione dei cookie, conformità GDPR, protezione dei dati sanitari, backup, test automatici, HTTPS valido e servizi backend adeguati.

## Risoluzione dei problemi

### Visual Studio non avvia il progetto

Verifica di aver aperto `ClinicaAurora.sln`, di avere il workload **Sviluppo ASP.NET e Web** e che `dotnet --list-sdks` mostri una versione 10.x.

### Errore “Globalization Invariant Mode is not supported”

Il provider SQL Server necessita dei dati di globalizzazione completi di .NET. Il progetto non abilita più `InvariantGlobalization`, quindi dopo aver ricevuto questo errore:

1. arresta il debug;
2. in Visual Studio scegli **Compilazione → Pulisci soluzione**;
3. elimina, se presenti, le cartelle `bin` e `obj`;
4. scegli **Compilazione → Ricompila soluzione**;
5. premi nuovamente **F5**.

Non aggiungere `<InvariantGlobalization>true</InvariantGlobalization>` al file `.csproj`, perché non è compatibile con `Microsoft.Data.SqlClient` usato da Entity Framework Core SQL Server.

Il progetto forza inoltre la modalità completa in tre punti, così anche una configurazione globale del computer non prevale durante l'avvio da Visual Studio:

- `<InvariantGlobalization>false</InvariantGlobalization>` nelle proprietà MSBuild;
- `System.Globalization.Invariant=false` nel file `runtimeconfig.json` generato;
- `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=0` nel profilo di avvio.

Il progetto include ora anche il pacchetto app-local `Microsoft.ICU.ICU4C.Runtime`: in questo modo ICU viene ripristinato insieme ai pacchetti NuGet e distribuito con l'applicazione, senza richiedere un'installazione manuale nel sistema. `System.Globalization.AppLocalIcu=72.1` indica al runtime di usare questa copia. Questa soluzione applica direttamente il suggerimento relativo a ICU ed è utile anche qualora l'ambiente Windows o un futuro container non esponga correttamente i dati di globalizzazione.

Dopo l'aggiornamento, fai clic destro sulla soluzione e scegli **Ripristina pacchetti NuGet**, quindi elimina `bin` e `obj` e ricompila. In `bin/Debug/net10.0` dovranno essere presenti anche le librerie native ICU fornite dal pacchetto.

Se l'eccezione persiste, apri **Proprietà di sistema → Variabili d'ambiente** e cerca `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT`. Eliminala se vale `1` oppure impostala a `0`, quindi chiudi e riapri completamente Visual Studio.

### Il browser segnala un certificato non attendibile

È normale con un certificato locale non ancora autorizzato. Dal terminale per sviluppatori puoi eseguire:

```powershell
dotnet dev-certs https --trust
```

### La porta è già occupata

Chiudi la precedente istanza con **Arresta debug** oppure cambia `applicationUrl` in `Properties/launchSettings.json`. Per il server Node, imposta la variabile `PORT`.

### Vedo ancora “Accesso negato”

Arresta eventuali vecchie istanze con `Ctrl+C` e riavvia. Il server attuale usa percorsi multipiattaforma; il messaggio 403 deve comparire solo quando una richiesta tenta di leggere un file esterno a `wwwroot`.

### La tipografia è leggermente diversa su due computer

Il sito usa i font già installati dal sistema operativo per evitare download esterni; Windows, macOS e Linux possono quindi mostrare caratteri leggermente diversi. Se serve un'identità tipografica identica ovunque, inserisci file WOFF2 con licenza adeguata in `wwwroot/assets/fonts`, dichiarali con `@font-face` e aggiorna la versione degli asset.

## Controlli disponibili

Il comando seguente verifica la sintassi dei file JavaScript senza avviare il sito:

```powershell
npm run check
```

Per verificare la parte .NET da terminale:

```powershell
dotnet build ClinicaAurora.sln
```


### Verifiche funzionali e regressioni

Il backend richiede .NET SDK 10, ICU di sistema su Linux e un SQL Server raggiungibile.
La connessione può essere impostata tramite `ConnectionStrings__KlinikDatabase`, senza
modificare `appsettings.json` né salvare credenziali nel repository. Gli script aggiuntivi
operano sul database della connessione corrente, anche se il nome non è `KlinikDb`.
Su Windows viene mantenuto ICU app-local; su Linux non è più necessario un runtimeconfig esterno.

```bash
npm ci
npm run check
npm test
dotnet build ClinicaAurora.sln
# Avviare il backend con una connessione SQL Server di sviluppo configurata:
dotnet run --no-launch-profile --urls http://127.0.0.1:5043
```

Con il backend in esecuzione, da un secondo terminale:

```bash
KLINIK_API_URL=http://127.0.0.1:5043 npm run test:api
BROWSER_EXECUTABLE=/usr/bin/chromium KLINIK_API_URL=http://127.0.0.1:5043 npm run test:browser
```

`test:api` richiede Python 3 e un database di sviluppo, senza pacchetti Python aggiuntivi.
Verifica CRUD, validazione, filtri, conflitti relazionali, prenotazioni e decrementi di
magazzino concorrenti. Crea record riconoscibili e rimuove soltanto quelli creati dal test.
`test:browser` usa Playwright Core e un Chromium già installato (impostare
`BROWSER_EXECUTABLE` al percorso del browser): controlla caricamento dei dati,
prenotazione, gestione degli errori, fuso orario e navigazione mobile. `npm test` avvia
in autonomia un server Node temporaneo e verifica HTTP, cache, compressione e accessi ai file.

Gli appuntamenti inviati dal browser vengono salvati e restituiti in UTC. I client API
dovrebbero inviare date ISO 8601 con `Z` o offset esplicito. Per dati storici inseriti
manualmente in ora locale, verificare il fuso prima di qualsiasi conversione: gli script
non modificano automaticamente le date già registrate.

L'annullamento libera lo slot conservando lo storico. Il primo avvio aggiorna anche il
precedente vincolo univoco con un indice filtrato: uno slot può avere più prenotazioni
annullate, ma una sola non annullata. La riattivazione di una prenotazione su uno slot
nel frattempo occupato restituisce `409`.

`GET /api/products?active=false` restituisce i prodotti non attivi e rispetta i filtri
`category` e `search`; senza `active=false` vengono mostrati i prodotti attivi disponibili.
Le richieste non valide restituiscono `400`, i duplicati e i conflitti `409`, gli
indirizzi API inesistenti `404`.

### Calendario degli slot reali

Nel modulo di prenotazione scegliere medico, prestazione opzionale, giorno e uno
degli orari disponibili. Gli orari sono quelli della clinica (Roma), anche per
visitatori in altri fusi. Il backend ricontrolla turni, durata, prenotazioni e
assenze al salvataggio; in caso di conflitto il modulo aggiorna gli orari e richiede
una nuova scelta. Annullare una visita libera il relativo intervallo.

Il backend aggiorna automaticamente lo schema al primo avvio della nuova versione.
Per dettagli sulle API, sulle durate storiche e sull'installazione manuale vedere
[database/README.md](database/README.md#calendario-e-prenotazioni).

### Ottimizzazioni di pagina, .NET e SQL

- Il caricamento iniziale usa `GET /api/reference-data`: un solo comando SQL con
  tre result set sostituisce tre richieste HTTP. Le API precedenti restano disponibili.
  I dati sono letti dal database a ogni richiesta, senza cache applicativa obsoleta.
- Il calendario annulla le richieste superate quando si cambia medico/giorno o si
  chiude il dialog; riutilizza i formatter di data/ora invece di ricrearli a ogni caricamento.
- Il backend usa il pool dei DbContext e chiude le connessioni aperte dal servizio
  prima di restituire il contesto al pool. Gli ordinali delle colonne vengono risolti
  una volta per result set, invece che per ogni riga.
- Gli script di aggiornamento sono identificati da SHA-256 in `KlinikScriptVersions`:
  al riavvio vengono saltati quelli invariati. Un lock applicativo e una transazione
  proteggono applicazione e registrazione delle versioni. Se cambia uno script,
  vengono riapplicati anche quelli successivi da cui dipende l'installazione.
- La ricerca degli slot usa un intervallo indicizzato e limitato: il vincolo sulla
  durata massima di 480 minuti permette di escludere gli appuntamenti storici più
  lontani. L'indice filtrato esistente include la durata; non viene aggiunto un
  secondo indice equivalente. Restano attivi i controlli sulle sovrapposizioni.

Per valutare l'esecuzione in Visual Studio selezionare **Release** e usare
**Ctrl+F5**; il debugger e la configurazione Debug non rappresentano le prestazioni
in produzione. Da terminale: `dotnet build ClinicaAurora.sln -c Release`.

Sul database di prova, con 100.000 appuntamenti storici e dieci ricerche dello
stesso calendario (cache riscaldata), il confronto ha restituito sempre 8 slot:
149.074 ms prima e 55 ms dopo, con letture logiche di `Appointments` scese da
1.620 a 32 per ricerca. Nel browser le richieste API iniziali sono passate da 3
(2.148 byte compressi) a 1 (1.493 byte). Sono misure di questo carico sintetico
nell'ambiente di sviluppo, non una stima dei tempi di un sito in produzione.

In SSMS eseguire `database/performance-check.sql` per letture logiche, tempi e
dimensioni degli indici; attivare il piano effettivo con **Ctrl+M**. Il benchmark
`tests/slots-benchmark.sql` crea record sintetici e li annulla con rollback: usarlo
soltanto in un database di sviluppo. Non vengono cancellati dati storici né eseguiti
rebuild generalizzati o svuotamenti delle cache SQL.

## Pagina amministrativa delle visite

Aprire `/admin.html` sul backend ASP.NET Core, oppure usare il collegamento
**Area amministrazione** in alto nella pagina. È una pagina separata dalla home,
con propri file `wwwroot/admin.html`, `admin.css` e `admin.js`.

L'agenda mostra paziente e telefono, data e intervallo orario, medico, prestazione,
durata, sede con indirizzo/città e stato. Il pannello **Dettagli** aggiunge email,
note, specialità, codice della prenotazione e data di registrazione. Sono presenti
ricerca per paziente/telefono/codice, filtri per periodo, medico, sede e stato,
riepiloghi sul risultato completo dei filtri e pagine da 25, 50 o 100 visite.
All’apertura sono mostrate tutte le richieste, ordinate dalla registrazione più recente.
Le date sono facoltative; gli orari e gli eventuali filtri temporali usano il fuso di Roma.

I pulsanti permettono di confermare e annullare una visita; il dettaglio consente
anche di assegnare gli altri stati supportati. L'annullamento richiede conferma,
conserva lo storico e libera l'intervallo. Una visita completata non viene
annullata dal comando di cancellazione. La riattivazione di una visita annullata
resta soggetta al controllo di disponibilità del backend. Non vengono eliminati
appuntamenti dal pannello.

`GET /api/admin/appointments?from=2026-11-24&to=2026-11-30&page=1&pageSize=25`
restituisce `items`, `total`, `page`, `pageSize` e `summary`. Parametri opzionali:
`from`, `to`, `doctorId`, `locationId`, `status` e `search` (fino a 120 caratteri).
Senza date il risultato include tutto lo storico, con richieste recenti per prime.
Se indicate, le date sono inclusive e riferite a Roma; i timestamp JSON sono UTC.
Quando entrambe le date sono indicate, il periodo massimo è di 366 giorni, negli anni 2000–2099. Filtri, aggregati e paginazione sono
eseguiti nel database, senza scaricare tutto lo storico. I risultati inviano
`Cache-Control: no-store`. Medico, prestazione e sede visualizzati usano i dati
correnti dei rispettivi record collegati, non uno storico delle loro modifiche.

La pagina richiede ora il login amministrativo; lettura delle visite e API di
modifica sono protette anche sul server. Vedere le istruzioni di accesso qui sotto.
Il server Node alternativo pubblica la grafica, ma per usare l'agenda serve .NET
con SQL Server, come per la prenotazione pubblica.

Verifiche: `npm run test:api` include filtri, dati di sede/contatto, paginazione e
mezzanotte di Roma. `npm run test:admin` usa Chromium/Playwright Core come
`test:browser`: verifica 26 appuntamenti, due pagine, dettagli, conferma e
annullamento, errori/riprova, layout mobile e i fusi Europe/Rome e America/New_York.
I record sintetici sono rimossi al termine.

### Medici e orari non compaiono nel modulo

Il caricamento del database è ora esplicito: aprire il modulo mentre i dati sono
in arrivo non lascia più un menu vuoto utilizzabile. In caso di errore usare
**Riprova caricamento**: il nome, il telefono e le note già inseriti restano nel
modulo. Se l'endpoint aggregato non è ancora aggiornato, il frontend prova gli
endpoint compatibili di specialità, sedi e medici.

Quando specialità e sede non corrispondono ad alcun medico prenotabile, il modulo
lo segnala e propone **Mostra tutti i medici**. I medici non disponibili nel
database non vengono attivati automaticamente e non vengono usati elenchi fittizi.

Se il giorno scelto non ha turni, premere **Cerca il primo orario disponibile**:
il server cerca nei successivi 28 giorni, rispettando turni, prestazioni, assenze
e prenotazioni già esistenti. Il giorno e lo slot trovati vengono selezionati nel
modulo. Per esempio un sabato senza turno può proporre il lunedì successivo;
non vengono aggiunti turni artificiali al database.

In Visual Studio arrestare il debug, ricompilare e riavviare con F5/Ctrl+F5 dopo
l'aggiornamento del progetto. Il primo avvio aggiorna le procedure SQL, inclusa
`usp_Doctor_GetNextSlot`. L'inizializzatore ripara anche procedure richieste mancanti
se gli hash dei file risultano già installati. Gli URL JavaScript/CSS sono stati
aggiornati per evitare di riutilizzare nel browser la vecchia versione del modulo.

Dopo l'invio, il codice `AUR-…` viene mostrato soltanto dopo la risposta di successo
del salvataggio SQL, insieme a medico, sede e data/ora. Per verificare il record
aprire **Area amministrazione** e cercare il codice. L’agenda iniziale include tutte
le date, anche per visite più lontane. Se sono stati impostati Dal/Al, usare
**Mostra tutte le date** oppure **Tutte le richieste in attesa** per eliminare
il limite temporale.
In SSMS il record è nella tabella `dbo.Appointments` del database indicato dalla
connessione dell'applicazione; `AppointmentDate` è memorizzata in UTC.

`npm run test:booking` verifica caricamento lento, recupero da errori e endpoint
aggregato mancante, filtri senza medici, ricerca dal sabato al lunedì, invio reale
al database di sviluppo e comparsa dello stesso record nella pagina admin.

## Accesso amministrativo e credenziali

Il pulsante arancione **Area amministrazione**, in cima alla home e visibile anche
su telefono, apre la pagina di login. Al primo avvio dell'aggiornamento:

- **Username:** `admin`
- **Password:** `admin`

Dopo l'accesso, usare **Credenziali** nella barra superiore dell'agenda per
modificare username e password. Sono richieste la password attuale e la conferma
della nuova password. Non ci sono impostazioni di username/password nel frontend
o in `appsettings.json`: nell'applicazione la modifica avviene solo da questa
funzione autenticata. Le credenziali sono salvate nel database, con password
hashata tramite il password hasher di ASP.NET Core (PBKDF2 e salt casuale).
Il riavvio non ripristina `admin/admin`: il valore iniziale è creato soltanto
quando l'account non esiste. Le altre sessioni vengono invalidate dopo una modifica.
Il pulsante **Esci** termina la sessione del browser corrente.

Le sessioni usano cookie HttpOnly/SameSite Strict, con scadenza massima di otto
ore e flag Secure sulle connessioni HTTPS. Le operazioni amministrative e il login
richiedono un token antiforgery. `GET /api/admin/session` restituisce stato della
sessione e token; il client lo invia nell'header `X-CSRF-TOKEN`. Le API protette
restituiscono `401` senza accesso, senza reindirizzare a HTML. La prenotazione
pubblica (`POST /api/appointments`) e le letture di medici, sedi, specialità,
prestazioni e slot restano accessibili ai visitatori. Lettura delle visite,
assenze e modifiche CRUD richiedono l'accesso. Il login è limitato per indirizzo
IP per contenere tentativi ripetuti.

L'avvio applica automaticamente `database/admin-schema.sql`, anche a database
esistenti, e inizializza l'account. Per installazioni manuali eseguire lo script
nel database selezionato; il backend genera poi l'hash iniziale al suo avvio.
Le chiavi di protezione dei cookie sono nella cartella privata
`App_Data/DataProtectionKeys`, fuori da `wwwroot`, esclusa da Git e dalla
pubblicazione dei sorgenti. Mantenerla nella stessa installazione per conservare
le sessioni dopo il riavvio.

`npm run test:auth` verifica autorizzazioni, token, login errato/corretto,
logout, cambio credenziali e revoca delle altre sessioni; `npm run test:login`
verifica questi flussi dall'interfaccia e la visibilità del pulsante fino a 320px.
I test richiedono un database di sviluppo e ripristinano le credenziali iniziali
al termine. Per test su credenziali già personalizzate usare
`KLINIK_ADMIN_USERNAME` e `KLINIK_ADMIN_PASSWORD` nell'ambiente dei test.

### Richieste in attesa oltre la settimana corrente

L'agenda non applica più automaticamente il periodo di sette giorni. La vista
iniziale comprende tutte le richieste, dalle più recenti; la paginazione rimane
eseguita sul server. **Tutte le richieste in attesa** azzera gli altri filtri e
mostra lo stato `In attesa` senza limiti di data. **Mostra tutte le date** elimina
solo Dal/Al, mantenendo gli altri filtri. I riepiloghi indicano i risultati dei
filtri effettivamente applicati, esplicitati sotto il modulo.

`GET /api/admin/appointments?page=1&pageSize=25` è ora valido senza date. Se è
indicato un periodo, le visite tornano a essere ordinate per data e ora della
visita. Un indice su `(CreatedAt DESC, Id DESC)` supporta la vista delle richieste
recenti. I record del database non vengono modificati da questi filtri.

`npm run test:visibility` crea due prenotazioni pubbliche a 14 e 35 giorni e
verifica che compaiano subito nella pagina admin, anche prima di impostare date.
Verifica anche il vecchio filtro di sette giorni (che le esclude), il recupero
con tutti i periodi/in attesa, la ricerca per codice e il layout mobile.

### Verifica delle operazioni amministrative nel database

`npm run test:actions` crea soltanto dati sintetici e verifica conferma e cambio
stato dalla pagina admin, annullamento con conservazione dello storico, rifiuto
della riattivazione su un orario occupato, aggiornamento di dati/data e
cancellazione definitiva tramite le API. Ricarica l'agenda per controllare che
rifletta anche le modifiche eseguite dal backend. Rimuove i record di prova alla fine.
Il test usa le credenziali amministrative come gli altri test browser.

Nel pannello sono disponibili conferma, cambio stato, annullamento e, dal
dettaglio, **Modifica prenotazione** per contatti, medico, prestazione, data e
orario. La cancellazione definitiva rimane nel backend (`DELETE /api/appointments/{id}`).
Il pulsante **Annulla** imposta `Annullata`: non elimina fisicamente il record.
Una visita completata non può essere annullata con quel comando.

Per una lettura SQL indipendente usare `database/verify-appointments.sql` in SSMS
oppure in SQL Server Object Explorer di Visual Studio. Il file mostra istanza e
database correnti e permette di cercare l'id numerico del codice AUR.
Rieseguire la query dopo l'azione: un risultato già aperto in SSMS non si aggiorna
automaticamente. Visual Studio esegue il backend; SSMS e Object Explorer leggono
SQL Server. Devono essere collegati alla stessa istanza e allo stesso database
indicati da `ConnectionStrings:KlinikDatabase`.

Per verifiche automatiche con un secondo client SQL, il test accetta il hook
opzionale `KLINIK_SQL_ASSERTOR`: percorso di uno script Python che riceve id e
JSON dei valori attesi, ed esce con codice diverso da zero se la lettura SQL non
corrisponde. L'interprete può essere impostato con `KLINIK_SQL_ASSERTOR_PYTHON`.
Le credenziali SQL vanno configurate nell'ambiente del verificatore, non nei log
né negli argomenti di avvio. Senza hook il test esegue letture indipendenti delle API.


### Cataloghi dimostrativi e gestione della richiesta

Le pagine `medici.html`, `medico.html?id=…`, `prestazioni.html` e `sedi.html`
leggono i dati dal database. Non contengono fotografie: usano iniziali e simboli.
I profili e le biografie sono esplicitamente dichiarati inventati, come sedi e
prezzi dimostrativi. Le schede riportano durata e costo delle prestazioni; dal
profilo si apre il modulo con medico e prestazione preselezionati. La home
mostra la prima disponibilità effettiva entro 28 giorni invece di un orario fisso.

Il dettaglio nell'admin mostra lo storico delle operazioni successive a questo
aggiornamento: autore, data UTC di registrazione e valori prima/dopo. Un trigger
SQL registra anche modifiche ed eliminazioni eseguite da SSMS o Object Explorer
(con autore `SQL / manutenzione`). Le API distinguono amministratore, richiesta
online e paziente con collegamento. Lo storico sopravvive alla cancellazione
fisica; non ricostruisce operazioni precedenti e non è un registro antimanomissione.
Il calendario settimanale visualizza visite, turni e assenze, filtrabili per medico.
Mostra al massimo 1000 visite per settimana e segnala quando restringere il filtro.

Dopo una prenotazione compare un **collegamento personale** a `gestisci.html`:
consente di consultare, spostare o annullare quella richiesta, senza account.
Il token cifrato scade dopo 30 giorni, resta nel frammento URL e viene trasmesso
alle API nell'intestazione `X-Booking-Token`. Chi lo possiede può gestire la visita:
non va condiviso. Un cambio ai recapiti del paziente revoca i link precedenti.
La segreteria può generare un nuovo link dal dettaglio. Le chiavi private in
`App_Data/DataProtectionKeys` devono essere conservate anche per questi link.
Il database ricontrolla disponibilità, conflitti, stato e token sotto lock;
una visita spostata dal paziente torna `In attesa`. Visite passate, completate,
assenti o annullate non si possono modificare dal collegamento.

**Email: esclusivamente modalità di prova, senza invii.** Non è configurato alcun
client SMTP. Richieste, conferme, modifiche e annullamenti con email producono
anteprime in `BookingNotifications`. Un servizio ogni minuto prepara le anteprime
e un promemoria per visite confermate entro le successive 24 ore; un indice univoco
impedisce duplicati per la stessa visita/data. Nell'admin **Aggiorna anteprime**
mostra le ultime 100 notifiche e ne prepara le eventuali anteprime ancora in coda.
Il servizio lavora solo mentre il backend è avviato. Gli indirizzi non vengono
contattati; i link nelle anteprime sono relativi alla stessa installazione.

L'avvio applica automaticamente anche `database/workflow-schema.sql`, senza
cancellare le prenotazioni esistenti. Per aggiornamenti manuali applicarlo dopo
`stored-procedures.sql`. Le nuove tabelle contengono dati riservati: sono visibili
solo attraverso API amministrative autenticate e non sono pubblicate in `wwwroot`.
Lo storico e le anteprime vengono conservati anche dopo la rimozione della visita.

`npm run test:experience` usa un database di sviluppo per verificare modifica da
interfaccia, calendario, storico, token alterati/revocati, spostamento/annullamento,
conflitti, promemoria simulati e cataloghi responsive senza foto. Rimuove i propri
record clinici; storico e anteprime restano nel database di prova per progetto.

`tests/workflow.sql` verifica direttamente da SQL lo storico, la revoca dei link
al cambio recapiti, l’assenza di eventi duplicati per aggiornamenti invariati e
la conservazione delle operazioni dopo un DELETE. Usa una transazione con rollback.
