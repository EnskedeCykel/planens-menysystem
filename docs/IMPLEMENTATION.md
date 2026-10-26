# Genomförande och verifiering

Datum: 2026-10-26. Begärt av: Per. Projekt för Planens Restaurang.

## Granskat utgångsläge

`main` innehöll endast README. Ingen tidigare programkod, databas eller repositoryinstruktion fanns. Notions styrdokument v0.1 inklusive hårdvarukrav lästes. Genomförandeplan sparades där före kodning.

## Beroendekedja

`shared/model.ts` definierar data, validering, sidindelning och schemalogik. Reacts redigering skickar utkast till den lokala HTTP-servern. `server/store.ts` lagrar utkast och publicerat separat i SQLite. Skärmvyn läser endast publicerade poster från servern och roterar de sidor som gäller just nu. Databaskopior tas före ändringar; export innehåller även media.

Servern binder till 127.0.0.1, validerar Host, kräver samma Origin vid skrivning, sätter CSP och tillåter enbart validerade medienamn och filtyper. Servervalidering kompletteras med fysisk textmätning i React före publicering. Fast 1920×1080-layout skalas proportionerligt till skärm/förhandsgranskning.

## Arbetsordning

1. Datamodell och validering.
2. SQLite, utkast/publicering, låsning med version och backup.
3. Lokal HTTP-server och media med videointervall.
4. React-administration och fast skärmvy.
5. Veckovy, förhandsgranskning vid datum/tid, rotation och felhantering.
6. Windowsstart, installationsdefinition och CI-byggkedja.
7. Typkontroll, test och webbläsarverifiering. Resultaten dokumenteras i PR.

## Meningsfulla kontroller

- Exakt schemabyte; grundvisning; överlapp; arkiv; datum; nattpass; svensk sommar-/vintertid.
- Utkast påverkar inte publicerat. Föråldrad version nekas. Innehåll överlever serveromstart.
- Export/återställning med media. Korrupt backup avvisas före ändring. Originalmedia skrivs inte över.
- Browser: ändra rätt/pris → spara utkast → publicera → skärm. Kontroll av mobilläge och JavaScript-fel.
- HTTP: Origin/Host-skydd, felaktig mediefil och intervall för video.

## Införande och återställning

Arbete görs i `feature/first-local-version` och PR till main. En plan är inte en verifierad Windowsinstallation. Windowsartefakt får bara beskrivas som byggd när byggjobbet lyckats. Ingen release publiceras automatiskt.

Data ligger utanför installationen. Behåll export före uppdatering. Backa programversion separat från innehållet. För att återgå till tidigare innehåll används en känd export eller en automatisk databaskopia tillsammans med oförändrat mediaarkiv, med servern stoppad om filer återställs manuellt.
