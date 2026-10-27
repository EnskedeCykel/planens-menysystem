# Tre menyfält · v0.2

Datum: 2026-10-27. Begärt av: Per. Projekt för Planens Restaurang.

## Ändring

Tre samtidiga fält ersätter helskärmsrotationen. Lunchmenyer och Veckans tips har oberoende scheman. En ensam Tipsmeny visas varje dag. Varje meny har gemensamt pris; rätterna har namn och info. Rubrikerna är fasta. Bakgrundsbilder, typväljare och redigerbar skärmrubrik är borttagna. Bakgrundsfärg väljs via färgrutor och gäller hela skärmen. Informationsrad finns kvar utan restauranghuvudrubrik.

Editorn börjar med 01. När ska det visas? för schemalagda grupper. Tipsmenyn börjar direkt med meny/rätter. Veckoschema nås under Lunchmenyer och Inställningar via kugghjul.

## Dataväg

React-editor → lokal PUT /api/entries → SQLite-utkast → POST /api/publish → publicerad meny → GET /api/screen → tre oberoende fält.

Gemensam färg och informationsrad → PUT /api/settings → SQLite metadata → samma skärm-API. Färgen sparas med en separat tydlig knapp. Utkast/publicering för menyer och versionskontroll finns kvar. Backup schema 2 inkluderar gemensamma inställningar.

`planens-v2.sqlite` är en ny testdatabas. Ingen bakåtkompatibilitet behövs före 1.0 enligt beställaren. Tidigare originaldatabas raderas inte.

## Verifiering

- Schema: tre oberoende fält, överlapp i rätt grupp, veckodatum, nattpass, svensk sommar-/vintertid, arkivering och gemensamt pris.
- Lagring: utkast/publicering, versionskonflikter, omstart, backup/restore inklusive färg/informationsrad och Tipsmeny som ensam post.
- Webbläsare: ändra/publicera i alla tre grupper → tre samtidiga fält; utkastpris påverkar inte publicerat; gemensam färg uppdaterar öppen skärm; fysisk textmätning blockerar för hög text; mobilvy.
- Windows: samma AppId för uppdatering, stoppskript begränsat till installationens egen node.exe, parserkontroll och paketerad runtime/provstart i CI. Installation på laptopen återstår tills användaren provat.

Layoutkontroll använder samma MenuField-komponent i förhandsgranskning, skärm och mätning. Samtliga sidor mäts före publicering; fast typografi och sidindelning mellan rätter. Inga externa typsnitt eller resurser hämtas vid körning.

## Höjdjustering 0.2.1

2026-10-27 · Begärt av: Per. Dagens lunch behöver plats för fem normallånga rätter. Övre fälten höjs från 670 till 780 px, ingrediensytan från 535 till 650 px. Utrymme tas från ytterkanter, informationsrad och bottenfält, med oförändrad textstorlek. Sidindelning och fysisk mätning följer nya mått. Test med fem rätter och ingrediensinformation ingår i modelltest och webbläsartest.

Namn och info är nu enradiga. SingleLineInput mäter med skärmens CSS-typsnitt och kolumnbredd, oberoende av editorns storlek. Inklistring begränsas till hela grafem som ryms och bevarar text efter markeringen. Bredder kontrolleras för samtliga tre grupper. Publicering kontrollerar fortfarande faktisk överfyllnad och servern avvisar radbrytningar.

## Radera lunchmeny · 0.2.2

2026-10-27 · Begärt av: Per. Radera bredvid Duplicera på lunchkorten, med namngiven bekräftelse och varning för publicerat innehåll. DELETE /api/entries kontrollerar menygrupp och versionsnummer. Backup tas före radering. Både utkast och publicerad version tas bort; övriga menyfält påverkas inte.
