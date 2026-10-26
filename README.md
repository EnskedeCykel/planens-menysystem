# planens-menysystem
lokalt kört menysystem för deras skärm

## Planens Restaurang · första versionen

Lokalt menysystem för en Windowsdator och en skärm. Personalen skriver in **rättens namn, ingredienser/info och pris**. Programmet sköter formgivningen och visar rätt meny enligt svensk tid.

**Begärt av:** Per · **Startat:** 2026-10-26.

Styrande krav och beslut: [Styrdokument v0.1 i Notion](https://app.notion.com/p/405c4d5afd16816aaa2fe0f3282d8f03).

### Installera och testa på Windows

Ingen separat installation av Node.js, Git, SQLite eller Apache behövs när installationspaketet används.

1. Öppna repots **Actions** och välj det senaste gröna körresultatet för **Testa och bygg Windowsversion**.
2. Hämta artefakten **Planens-Menysystem-Windows-0.1.0**, packa upp ZIP-filen och kör **Planens-Menysystem-Setup-0.1.0.exe**.
3. Öppna genvägen **Hantera menyer**. De medföljande menyerna är opublicerade exempel. Ändra och kontrollera dem före publicering.
4. Välj meny, skriv in rätter och priser, kontrollera schema och förhandsgranskning och klicka **Publicera**.
5. Öppna **Visa meny på skärm** för Edge i helskärm. **Alt+F4** stänger skärmfönstret.

Under installationen kan automatisk skärmstart efter Windowsinloggning väljas. Det kräver att Windows faktiskt loggar in. TV:ns återstart, rätt HDMI-ingång, viloläge och strömbeteende måste ställas in separat. Windowsinstallatören är osignerad och Windows kan visa en säkerhetsvarning. Paketet ska provas på den faktiska laptopen innan restaurangdrift.

En GitHub-release kan senare samla ett godkänt paket. Ett byggresultat i Actions är en testleverans, inte en utgiven release.

### Vad ingår?

- Menybibliotek, fem exempel på lunchmenyer, kvällsmeny och grundvisning.
- Textmeny med separat bakgrundsbild; fast liggande 1920×1080-layout.
- Tre fält per rätt, duplicering och ändrad ordning.
- Separata utkast och publicerade versioner; skydd mot tyst överskrivning från andra fönster.
- Veckodagar, klockslag, datumintervall och visning över midnatt.
- Schemalagt innehåll före grundvisning. Samtidiga poster roterar i vald ordning.
- Automatisk sidindelning mellan rätter och kontroll av textutrymme i förhandsgranskningen.
- Bilder och MP4 utan ljud. Videouppspelning måste kontrolleras med riktiga filer.
- Automatisk databaskopia före ändring samt full export och återställning med media.

### Data och säkerhetskopior

Windows: `%LOCALAPPDATA%\Planens Menysystem\Data`.

- `planens.sqlite`: utkast, publicerade menyer och schema.
- `media/`: uppladdade bakgrunder, bilder och filmer. Filer får unika namn och rensas inte automatiskt.
- `backups/`: de senaste 30 automatiska databaskopiorna. Dessa använder media i samma datamapp.
- Export via **Inställningar → Hämta säkerhetskopia** innehåller både innehåll och media. Spara den på en annan enhet.

Automatisk backup på samma dator ersätter inte extern backup. Programuppdatering och avinstallation ska lämna datamappen orörd. Återställning tar en databasbackup före ändringen och skriver inte över befintlig media med annat innehåll.

Testversionens gränser: 50 MB per uppladdad fil, 150 MB samlad media vid export. PNG, JPG, WebP och MP4 stöds. Ingen automatisk videokonvertering. Använd Full HD-video för första testet.

### För utveckling

Node.js 24 LTS, minst 24.10, och npm behövs enbart på utvecklings-/byggdatorn:

```sh
npm ci
npm run dev
```

Administration: `http://127.0.0.1:5173`. Server: `http://127.0.0.1:43187`.

```sh
npm run build
npm test
npm run test:e2e
npm start
```

På Linux används en medföljande testwebbläsare om Playwright Chromium saknas. För webbläsartest på andra system: `npx playwright install chromium`. Detta behövs inte för att använda Windowsprogrammet.

Efter produktionsbygge finns både administration och `/screen` på `http://127.0.0.1:43187`.

`PLANENS_DATA_DIR` kan ange separat datamapp för test. `PLANENS_PORT` ändrar serverporten. Standarddata på Linux ligger i `~/.planens-menysystem`. `.data/`, SQLite-filer, uppladdad media, loggar och säkerhetskopior ska aldrig checkas in i Git.

### Windowsbygge

GitHub Actions kör typkontroll, byggtest, schematester, lagringstester och webbläsartest före Windowsbygget. Bygget hämtar samma Node 24-version som körs i byggmiljön, verifierar officiell SHA-256-kontrollsumma och inkluderar runtime och licens. Inno Setup skapar ett installationspaket för aktuell användare utan administratörskrav.

### Begränsningar att verifiera på plats

- Slutligt typsnitt, kontrast, läsavstånd, upplösning och orientering.
- Riktiga MP4-filers codec och avkodning på måldatorn.
- Windowsinstallation, programuppdatering, inloggning/autostart och återhämtning efter strömavbrott.
- Systemet har endast lokal åtkomst via loopback, ingen fjärradministration.
- Den lokala servern måste köras för att byta och uppdatera innehåll. Vid tappad serveranslutning behåller en öppen skärm senaste laddade innehåll tills anslutningen återkommer.

Ingen molndrift eller extern tjänst ingår i körningen.
