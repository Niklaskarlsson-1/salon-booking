<div align="center">

# Salongen

**Bokningssystem för en frisörsalong, byggt fullstack i TypeScript.**
Kunder ser lediga tider och bokar själva. Personalen har ett dagsschema, och admin styr tjänster, arbetstider och ledighet.

[![Prova live](https://img.shields.io/badge/Prova%20live-salon--booking--3yuh.onrender.com-5b0f2d?style=for-the-badge)](https://salon-booking-3yuh.onrender.com)

<sub>Första besöket kan ta upp till en minut medan servern startar. Prova som kund, frisör eller admin med ett klick på <a href="#demokonton">inloggningssidan</a>.</sub>

[![CI](https://github.com/Niklaskarlsson-1/salon-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/Niklaskarlsson-1/salon-booking/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-redo-2496ED?logo=docker&logoColor=white)
![Tester](https://img.shields.io/badge/Tester-139_st-6E9F18?logo=vitest&logoColor=white)

</div>

---

## Skärmbilder

| Startsida | Välj tid |
|---|---|
| ![Startsidan med lediga tider per frisör](docs/start.jpg) | ![Veckovy med lediga tider](docs/boka.jpg) |
| **Dagsschema för personalen** | **Översikt för admin** |
| ![Schema med en kolumn per frisör](docs/schema.jpg) | ![Dagens schema bredvid veckans siffror](docs/oversikt.jpg) |

## Funktioner

**För kunder**
- Startsidan visar vem som är ledig de närmaste dagarna. Ett klick på en tid leder direkt till bekräftelsen.
- Boka i fyra steg: tjänst, frisör (eller valfri), tid och bekräftelse.
- Lediga tider visas vecka för vecka och räknas ut från frisörernas arbetstider, raster, ledighet och befintliga bokningar. Salongen är stängd på helgdagar.
- Konto med inloggning och kalenderfil (.ics). Bekräftelse via mejl om en mejlserver är inställd, vilket den inte är i demon.
- Avboka själv fram till två timmar innan.

**För personal och admin**
- Dagsschema som tidslinje med en kolumn per frisör. Klicka på en bokning för kontaktuppgifter eller för att avboka.
- Översikten börjar med dagens schema. Bredvid står veckans bokningar, värde och beläggning per frisör.
- Hantera tjänster, priser, arbetstider per veckodag och ledighet. Ledighet varnar för bokningar som krockar.
- Tre roller: kund, frisör och admin. Frisörer ser bara sitt eget schema.

## Demokonton

På inloggningssidan finns knapparna *Prova som kund*, *Prova som frisör* och *Prova som admin*, som loggar in direkt. Alla har lösenordet `salongen123`. Eftersom det är publikt ser demokontona aldrig uppgifter om riktiga besökare och kan inte avboka deras tider. Tjänster, scheman och exempelbokningar återställs när servern startar, och konton som besökare skapar raderas efter ungefär ett dygn. Sätt `DEMO_MODE=false` för att stänga av demoläget.

| Roll | E-post |
|---|---|
| Kund | `kund@salongen.test` |
| Frisör | `elin@salongen.test` |
| Admin | `admin@salongen.test` |

## Teknik

| Del | Teknik |
|---|---|
| **Frontend** | React, TypeScript, React Router, TanStack Query, Vite |
| **Backend** | Node.js, Express, Zod |
| **Databas** | PostgreSQL med Prisma ORM |
| **Tester** | Vitest, Supertest, React Testing Library |
| **Drift** | Docker, GitHub Actions, Render, Neon |

```
salon-booking/
├── client/   React-appen
├── server/   API, databasschema, migrationer och exempeldata
└── shared/   Typer, valideringsregler och tidszonshjälp som både klient och server använder
```

## Så fungerar det

- **Inga dubbelbokningar, inte ens samtidigt.** Servern kontrollerar att tiden är ledig, och databasen har dessutom en *exclusion constraint* som gör det omöjligt att spara två överlappande bokningar för samma frisör. Ett test skickar fem bokningar av samma tid exakt samtidigt och kräver att precis en går igenom.
- **Samma regler på båda sidor.** Valideringen skrivs en gång med Zod i `shared/` och används både i formulären och i API:et.
- **Tidszoner och sommartid.** Tider sparas i UTC men öppettider gäller i svensk tid. Omvandlingen är testad för dagarna då klockan ställs om.
- **Lediga tider som ren funktion.** Uträkningen tar arbetstider, bokningar och klockslag som indata och har inga beroenden, vilket gör den enkel att testa.
- **Helgdagar räknas ut.** Påsken, midsommar och de andra rörliga helgdagarna beräknas i `shared/src/holidays.ts`, så ingen lista behöver uppdateras varje år.
- **Snabb första sida.** Personalens sidor och formulärens validering hämtas först när de behövs, och platsen för lediga tider är reserverad så att sidan inte hoppar när de kommer.
- **Säker inloggning.** Lösenord hashas med scrypt. Sessioner ligger i httpOnly-cookies och bara en hash av token sparas. API:et har skydd mot CSRF, begränsning av antal inloggningsförsök och säkerhetsheaders via Helmet.

## Kom igång

Kräver Node.js 20 eller senare. Ingen databas behöver installeras, eftersom en lokal PostgreSQL startas automatiskt.

```bash
npm run setup   # installerar paket, skapar databasen och fyller den med exempeldata
npm run dev     # startar databas, server och klient
```

Öppna http://localhost:5173.

**Med Docker** startar hela appen med databas med ett kommando:

```bash
docker compose up
```

Öppna sedan http://localhost:3001.

## Tester

```bash
npm test
```

139 tester: tidszoner, helgdagar och lediga tider, öppettider på startsidan, integrationstester mot en riktig PostgreSQL (inloggning, bokning, behörigheter, samtidiga bokningar) och komponenttester för bokningsflödet och schemat. De körs i GitHub Actions vid varje push, tillsammans med typkontroll, bygge och Docker-imagen.
