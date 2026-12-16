# Taliansko 2027

Slovenský web pre lyžovačku v Cave del Predil od 5. do 12. februára 2027.

## Lokálne spustenie

Stačí Node.js 24. Príkaz `node src/build.mjs` vytvorí statické stránky v `dist/`. Príkaz `node server/local.mjs` spustí stránky aj API na [127.0.0.1:4173](http://127.0.0.1:4173/). Údaje z lokálneho testovania sa ukladajú do `.local/trip.sqlite`. Príkaz `node --test` overí prihlásenie, oddelené balenie, prístup k polohe, stravu a prevzatie spoločnej veci. Pre lokálnu mapu sa dá použiť skúšobný kód `lokalna-mapa`.

Termín, čas odchodu, ubytovanie, program a zoznam na balenie sa upravujú v `src/trip.mjs`. Kým nemáme potvrdený čas, počítadlo končí na začiatku 5. februára v časovom pásme Bratislavy. Po potvrdení odchodu zmeň `departure` na dátum a čas s časovým posunom a nastav `departureConfirmed` na `true`.

Jedálniček číta denný plán z `mealSchedule`. Každý dátum obsahuje raňajky a skorú večeru. Prázdny text sa zobrazí ako „Upresníme“. Fotografie apartmánu vlož do `public/assets/` a do `trip.stay.photos` pridaj pri každej položke `file`, `alt`, `width` a `height`.

Bod dojazdu je [Julian Alps Apartment](https://maps.app.goo.gl/bes7eHENCKLuN2hP6). Google Maps a Apple Mapy otvárajú trasu zo zvoleného mesta a Waze naviguje z aktuálnej polohy na tie isté súradnice. Kalkulačka používa februárové tarify PromoTurismoFVG pre [jednodňové](https://www.turismofvg.it/it/montagna365/tariffe/inverno-skipass/giornalieri-non-residenti) a [viacdňové skipasy](https://www.turismofvg.it/it/montagna365/tariffe/inverno-skipass/plurigiornalieri).

Úvodná fotografia je ilustračná panoráma zasnežených Julských Álp vytvorená pomocou ImageGen. Ak ju nahradí vlastná fotka, odporúčaný pomer je 3:2 a rozlíšenie aspoň 1536 × 1024 px. Fotografia je v `public/assets/julske-alpy.jpg`. Formát WebP na podstránkach drží nízku veľkosť súborov. Pre vizuál balenia je k dispozícii aj PNG. Obrázky vznikli v ImageGen zo zadaní na výstroj pripravenú pri okne, skupinovú večeru s cestovinami, účtenky s kalkulačkou a rannú upravenú zjazdovku. Písma Funnel Display a Funnel Sans sú pribalené s licenciami OFL.

## Zdroje máp a počasia

- Predpoveď dodáva [Open-Meteo](https://open-meteo.com/). Web zobrazuje najbližších osem dní pre vybrané nadmorské výšky. Časové osi kamier načítavajú najviac šesť záberov z [Panomax](https://2665.panomax.com/) pre Canin a z [archívu Tourispo](https://www.tourispo.com/webcam/tarvis--monte-lussari-friuli-venezia-giulia-6270-.htm) pre Monte Lussari. Pri nedostupnom archíve načítajú [aktuálnu snímku Arpa FVG](https://www.meteo.fvg.it/webcam_img.php).
- Mapy zjazdoviek a PDF v pôvodnom rozlíšení pochádzajú od PromoTurismoFVG. [Sella Nevea](https://www.turismofvg.it/proxyvfs.axd/null/r381023) a [Tarvisio](https://www.turismofvg.it/proxyvfs.axd/null/r381024).
- Interaktívna mapa skupiny používa Leaflet a podklad OpenStreetMap. `public/assets/strediska.geojson` je výrez z datasetov [OpenSkiData](https://www.openskidata.org/#license) pod licenciou ODbL. Trate uvádzajú ich zachytené vedenie, stav lanoviek a zjazdoviek je na oficiálnej skimap. Mapa oblasti používa základný podklad Mapy.com a odkazy na jednotlivé strediská otvárajú ich zimné mapy.
- Ak má projekt [verejný kľúč Mapy.com s obmedzením na doménu](https://developer.mapy.com/rest-api-mapy-cz/how-to-start/), vlož ho do GitHub Actions Variables ako `MAPY_API_KEY`, aby aj mapa skupiny používala dlaždice Mapy.com.
- Fotografie z pôvodnej verzie ostávajú v repozitári. [Sella Nevea](https://commons.wikimedia.org/wiki/File:Tarvisio_Sella_Nevea_mit_J%C3%B4f_di_Montasio_10032015_0529.jpg) od Johanna Jaritza a [Monte Lussari](https://commons.wikimedia.org/wiki/File:Monte_Lussari_con_neve_20170205.jpg) od Lidia.costalonga sú pod CC BY-SA 4.0. [Cave del Predil](https://commons.wikimedia.org/wiki/File:Cave_del_Predil_-_panoramio.jpg) od ЭЯMДИИФ БIFFI je pod CC BY-SA 3.0.

## GitHub Pages a spoločné údaje

GitHub Pages publikuje statické stránky na [brezani98.github.io/taliansko-lyzovacka-2027](https://brezani98.github.io/taliansko-lyzovacka-2027/). V nastaveniach **Pages** je zdrojom **GitHub Actions**. Pracovný postup zostaví web pri zmene vetvy `main` alebo po manuálnom spustení v **Actions**.

Konto, zoznam balenia, spoločný plán a živé polohy používajú Cloudflare Workers a D1. Vyžadujú Cloudflare účet s prístupom k nasadeniu Workers a D1.

1. Cez Wrangler vytvor databázu príkazom `wrangler d1 create taliansko-lyzovacka-2027`.
2. Skopíruj `wrangler.example.toml` do `wrangler.toml`, doplň ID databázy a podľa domény uprav `FRONTEND_ORIGIN`. Pri GitHub Pages je to `https://brezani98.github.io`, bez cesty názvu repozitára.
3. Použi `wrangler d1 migrations apply DB --remote` a `wrangler deploy`. Cez `wrangler secret put` nastav náhodné tajomstvá `SIGNUP_SALT` a `PASSWORD_PEPPER` a neverejný `TRIP_MAP_CODE`, ktorý dostane skupina. Hodnoty patria iba na server. Zachovaj rovnaký `PASSWORD_PEPPER`, aby existujúce heslá fungovali aj po nasadení novej verzie.
4. V nastaveniach repozitára **Secrets and variables → Actions → Variables** ulož verejnú HTTPS URL Workera ako `TRIP_API_URL`. Znova spusti **GitHub Pages** a over `/api/health` na Worker URL.

Konto používa meno a heslo bez e-mailu. Po prihlásení tlačidlo **Upraviť plán** sprístupní editovateľné texty v príslušných sekciách. Nové veci na balenie sa dajú odškrtnúť a pri spoločných veciach sa dá zapísať, kto ich prinesie. Osobné odškrtnutie balenia ostáva súkromné.

Prístup k živej polohe vyžaduje konto a kód skupiny. Zdieľanie sa zapína tlačidlom a povolením v prehliadači. Server drží len poslednú polohu. Po zatvorení, skrytí stránky alebo zastavení sa poloha odstráni alebo z mapy zmizne do minúty od poslednej aktualizácie. Expirované polohy pravidelne odstraňuje naplánovaná úloha Workera.
