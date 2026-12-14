# Taliansko 2027

Slovenský web pre lyžovačku v Cave del Predil od 5. do 12. februára 2027. Dizajn vychádza z témy [Hallmark Refract](https://github.com/Nutlope/hallmark/blob/main/skills/hallmark/references/themes/refract.md).

## Lokálne spustenie

Stačí Node.js 24. Príkaz `node src/build.mjs` vytvorí statické stránky v `dist/`. Príkaz `node server/local.mjs` spustí stránky aj API na [127.0.0.1:4173](http://127.0.0.1:4173/). Údaje z lokálneho testovania sa ukladajú do `.local/trip.sqlite`.

Termín, čas odchodu, ubytovanie, program a zoznam na balenie sa upravujú v `src/trip.mjs`. Kým nemáme potvrdený čas, počítadlo končí na začiatku 5. februára v časovom pásme Bratislavy. Po potvrdení odchodu zmeň `departure` na dátum a čas s časovým posunom a nastav `departureConfirmed` na `true`.

Úvodná fotografia je ilustračná panoráma zasnežených Julských Álp vytvorená pomocou ImageGen. Ak ju nahradí vlastná fotka, odporúčaný pomer je 3:2 a rozlíšenie aspoň 1536 × 1024 px. Fotografia je v `public/assets/julske-alpy.jpg`. Písma Funnel Display a Funnel Sans sú pribalené s licenciami OFL.

## GitHub Pages a spoločné údaje

GitHub Pages publikuje statické stránky na [brezani98.github.io/taliansko-lyzovacka-2027](https://brezani98.github.io/taliansko-lyzovacka-2027/). V nastaveniach **Pages** je zdrojom **GitHub Actions**. Pracovný postup zostaví web pri zmene vetvy `main` alebo po manuálnom spustení v **Actions**.

Konto, zoznam balenia a spoločný rozpočet používajú Cloudflare Workers a D1. Vyžadujú Cloudflare účet s prístupom k nasadeniu bezplatných Workers a D1.

1. Cez Wrangler vytvor databázu príkazom `wrangler d1 create taliansko-lyzovacka-2027`.
2. Skopíruj `wrangler.example.toml` do `wrangler.toml`, doplň ID databázy a podľa domény uprav `FRONTEND_ORIGIN`. Pri GitHub Pages je to `https://brezani98.github.io`, bez cesty názvu repozitára.
3. Použi migráciu `wrangler d1 migrations apply DB --remote`, spusti `wrangler deploy` a príkazom `wrangler secret put SIGNUP_SALT` nastav náhodnú tajnú hodnotu na obmedzovanie hromadného vytvárania účtov.
4. V nastaveniach repozitára **Secrets and variables → Actions → Variables** ulož verejnú HTTPS URL Workera ako `TRIP_API_URL`. Znova spusti **GitHub Pages** a over `/api/health` na Worker URL.

Prezývka a osobný odkaz fungujú bez hesla a e-mailu. Zoznam balenia je súkromný. Spoločný rozpočet vidia návštevníci webu aj bez prihlásenia. Nové položky pridáva prihlásený účastník a upravuje ich konto, ktoré ich vytvorilo. Pri platcoch stačia prezývky.
