# Planens Menysystem · testversion 0.2.2

Lokalt menysystem för Windows och en restaurangskärm. TypeScript, React, Node.js 24 och SQLite. Ingen Apache, molntjänst eller internetanslutning behövs för daglig drift.

Begärt av: Per. Uppdaterat: 2026-10-27.

## Installera eller uppdatera på Windows

1. Hämta senaste gröna **Planens-Menysystem-Windows-0.2.2** under GitHub Actions. Packa upp ZIP-filen.
2. Stäng skärmvisningen med **Alt + F4** och stäng administrationen.
3. Kör **Planens-Menysystem-Setup-0.2.2.exe**. Du behöver inte avinstallera den tidigare versionen först. Installatören stoppar endast denna installations bakgrundsserver innan filerna uppdateras.
4. Öppna **Hantera menyer**. Kontrollera exempelmenyerna, redigera och publicera.
5. Öppna **Visa meny på skärm**. Windowsgenvägen startar Edge i kioskläge; **Alt + F4** stänger det. Länken från administrationen öppnar en vanlig webbläsarflik.

Node.js, SQLite och Git behöver inte installeras separat. Installatören är osignerad. Verifiera installation och faktisk skärm på laptopen innan restaurangdrift. Automatisk skärmstart efter Windowsinloggning kan väljas i installationen.

**Uppdatering från 0.2.0 eller 0.2.1 behåller menydata. Övergång från 0.1 börjar med nya opublicerade testmenyer.** Versionen använder `planens-v2.sqlite` och importerar inte 0.1-data eller gamla säkerhetskopior. Den gamla databasfilen lämnas kvar. Ingen migrering eller bakåtkompatibilitet ingår före v1.0.

## Arbeta med menyerna

- **Lunchmenyer:** olika luncher med veckodagar, tider och valfria datumintervall.
- **Tipsmeny:** en gemensam meny, samma varje dag. Inget schema.
- **Veckans tips:** egna schemalagda erbjudanden; ange datumintervall för respektive vecka.
- Varje meny har ett gemensamt redigerbart pris som visas i den fasta rubriken, exempelvis **Dagens lunch 149:-**.
- Varje rätt har bara **Rättens namn** och **Info**. Båda är enradiga och begränsas efter faktisk textbredd på skärmen. Vid inklistring tas bara den del som ryms med; radbrytningar ersätts med mellanslag. Ordning och duplicering stöds.
- Spara utkast först eller publicera direkt. Sparade utkast ändrar inte det publicerade innehållet.
- **När ska det visas?** ligger först i editorn. Tipsmenyn har ingen schemasektion.
- Bakgrundsfärg väljs med färgrutor och sparas separat, gemensamt för hela skärmen. Textfärgen anpassas för kontrast. Ingen bakgrundsbild eller typväljare finns.
- Den gemensamma informationsraden ändras under kugghjulet **Inställningar**. Veckoschema nås under Lunchmenyer.

## Skärmen

Tre fasta fält visas samtidigt: Dagens lunch till vänster, Tipsmeny till höger och Veckans tips längst ned. Ingen restauranghuvudrubrik. Informationsraden ligger överst.

Varje fält väljer och roterar sitt innehåll oberoende. Lunchbyte släcker inte de andra fälten. Flera samtidiga menyer sorteras efter ordning och namn inom sitt fält. Lunchfältet har mer höjd och fem normallånga rätter inklusive info får plats samtidigt. Längre menyer delas mellan hela rätter, högst sex i de övre fälten och en i bottenfältet; textstorleken minskas inte. Editorn mäter alla sidor före publicering och blockerar text som inte ryms. Förhandsgranskningen visar det redigerade fältet oavsett dess schema; övriga fält följer aktuell publicering.

Svensk tid (`Europe/Stockholm`) inklusive sommartid. Starttid ingår, sluttid ingår inte. Slutdatum ingår. Nattpass hör till startdagen. Tomt fält visar en neutral text och påverkar inte övriga fält. Skärmen hämtar ändringar varje sekund; vid serveravbrott behålls senaste innehåll tills anslutningen återkommer.

Arbetsformat: liggande 1920×1080, proportionellt skalat. Slutlig läsbarhet, skärmformat, Windows viloläge och TV:ns beteende efter strömavbrott ska verifieras på plats.

## Data och säkerhetskopior

Windows: `%LOCALAPPDATA%\Planens Menysystem\Data`.

- `planens-v2.sqlite`: menyer, publicerade versioner och gemensamma inställningar.
- `backups/`: senaste 30 automatiska databaskopiorna före ändringar.
- **Inställningar → Hämta säkerhetskopia** exporterar hela innehållet och inställningarna. Spara en kopia på annan enhet.
- Återställning validerar hela kopian och tar automatisk backup före ändringen.

Programuppdatering och avinstallation lämnar datamappen kvar. Originalmedia från tidigare testversion lämnas också orörd. Medieredigeraren och medievisning ingår inte i den förenklade 0.2-editorn.

## Utveckling och kontroller

Node.js 24.10–24.x och npm krävs endast på byggdatorn:

```sh
npm ci
npm run dev
```

Administration: `http://127.0.0.1:5173`. API: `http://127.0.0.1:43187`.

```sh
npm run build
npm test
npm run test:e2e
npm start
```

Efter produktionsbygge finns administration och `/screen` på port 43187. `PLANENS_DATA_DIR` och `PLANENS_PORT` anger separat testmiljö. På Linux används medföljande Chromium för E2E om Playwrights webbläsare saknas.

GitHub Actions verifierar bygg, tester och webbläsarflöde före Windowsbygget. Windowsjobbet paketerar Node-runtime med officiell SHA-256-kontroll, provstartar server/API, kontrollerar uppdateringens stoppskript och kompilerar Inno Setup-installatören. Artefakten sparas 30 dagar. En lyckad byggkedja ersätter inte faktisk installation på måldatorn.

Styrdokument: https://app.notion.com/p/405c4d5afd16816aaa2fe0f3282d8f03

En befintlig text som är för lång för en rad lämnas kvar i editorn men behöver kortas före publicering. Varning visas; texten raderas inte automatiskt.

Lunchkort har **Radera** bredvid Duplicera. En bekräftelse namnger menyn och varnar när även publicerad version tas bort. Avbryt lämnar menyn kvar. Automatisk backup tas före radering; ändringar från annat fönster måste läsas in före radering. Tipsmeny och Veckans tips har ingen raderaknapp.
