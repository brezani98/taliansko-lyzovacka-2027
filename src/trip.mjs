export const trip = {
  dates: 'Od 5. do 12. februára 2027',
  departure: '2027-02-05T00:00:00+01:00',
  departureConfirmed: false,
  village: 'Cave del Predil',
  address: '',
  checkIn: '',
  checkOut: '',
  parking: '',
};

export const sources = {
  vignette: 'https://shop.asfinag.at/',
  tolls: 'https://help.asfinag.at/en/vignette-and-section-tolls/vignette/',
  slovakia: 'https://eznamka.sk/',
  rules: 'https://www.turismofvg.it/en/mountain365/winter-fare/skiers-code-of-conduct?LangSetCMS=en',
  insurance: 'https://www.turismofvg.it/en/mountain365/rates/winter-skipass-conventions/ski-insurance?LangSetCMS=en',
  calendar: 'https://www.turismofvg.it/en/mountain365/rates/winter-skipass/26-27-winter-calendar?LangSetCMS=en',
  skipass: 'https://www.turismofvg.it/it/montagna365/tariffe/inverno-skipass/plurigiornalieri',
  lake: 'https://www.turismofvg.it/en/mountain365/predil-lake',
  fusine: 'https://www.turismofvg.it/en/mountain365/fusine-lakes?LangSetCMS=en',
  lussari: 'https://www.turismofvg.it/en/mountain365/mount-lussari?LangSetCMS=en',
  mine: 'https://www.museitarvisio.it/',
};

export const resorts = [
  {
    name: 'Sella Nevea', id: 'sella-nevea', place: 'Piazzale Slovenia, Sella Nevea',
    feature: 'Pod masívom Canin',
    description: 'Kompaktné horské stredisko medzi masívmi Canin a Montasio. Od Piazzale Slovenia premáva lanovka smerom k chate Rifugio Celso Gilberti. Dlhšia trať Canin Turistica vedie späť k dolnej stanici. V dolnej časti je aj výuková zóna.',
    map: 'https://www.turismofvg.it/it/montagna365/sella-nevea/ski-map-sella-nevea',
    weather: 'https://www.bergfex.com/sella-nevea/wetter/prognose/',
    camera: 'https://www.bergfex.com/sella-nevea/webcams/',
  },
  {
    name: 'Tarvisio', id: 'tarvisio', place: 'Telecabina Monte Lussari, Camporosso',
    feature: 'Monte Lussari a Di Prampero',
    description: 'Rozľahlejšie stredisko s nástupom z Tarvisia aj z Camporossa. Lanovka z Camporossa vedie k horskej osade Monte Lussari. Odtiaľ ide do doliny náročný zjazd Di Prampero. Ľahšie trate hľadaj pri dolnej časti v Tarvisiu.',
    map: 'https://www.turismofvg.it/en/mountain365/tarvisio/ski-map-tarvisio?LangSetCMS=en',
    weather: 'https://www.bergfex.com/tarvisio/wetter/prognose/',
    camera: 'https://www.bergfex.com/tarvisio/webcams/',
  },
];

export const days = [
  ['2027-02-05', 'Pi 5. 2.', 'Cesta a príchod', 'Odchod zo Žiliny a Bratislavy, ubytovanie a prvý nákup.'],
  ['2027-02-06', 'So 6. 2.', 'Sella Nevea', 'Prvý deň na lyžiach. Vyzdvihnutie skipasov alebo výstroja.'],
  ['2027-02-07', 'Ne 7. 2.', 'Tarvisio', 'Nástup z Camporossa a lyžovanie v okolí Monte Lussari.'],
  ['2027-02-08', 'Po 8. 2.', 'Sella Nevea', 'Druhý deň v stredisku pod Caninom.'],
  ['2027-02-09', 'Ut 9. 2.', 'Tarvisio', 'Lyžovanie v časti Tarvisio podľa otvorených tratí.'],
  ['2027-02-10', 'St 10. 2.', 'Sneh rozhodne', 'Piaty lyžiarsky deň v stredisku s lepšími podmienkami.'],
  ['2027-02-11', 'Št 11. 2.', 'Rezerva alebo výlet', 'Jazero Predil, baňa Raibl, jazerá Fusine alebo lyžovanie navyše.'],
  ['2027-02-12', 'Pi 12. 2.', 'Návrat domov', 'Odovzdať ubytovanie, naložiť autá a vyraziť na Slovensko.'],
];

export const packing = [
  ['Vybaviť pred cestou', [
    ['at-vignette', 'Rakúska digitálna diaľničná známka', sources.vignette],
    ['sk-vignette', 'Slovenská diaľničná známka podľa trasy', sources.slovakia],
    ['travel-insurance', 'Cestovné poistenie so zimnými športmi'],
    ['ski-liability', 'Poistenie zodpovednosti na lyžovanie v Taliansku', sources.insurance],
    ['documents', 'Občiansky preukaz alebo pas a kartička poistenca'],
    ['driver-docs', 'Vodičský preukaz, doklady od auta a asistencia'],
    ['winter-car', 'Zimné pneumatiky, reťaze a škrabka'],
    ['ski-pass', 'Skipas alebo rezervácia výstroja', sources.skipass],
  ]],
  ['Lyžiarska výstroj', [
    ['skis', 'Lyže a palice alebo snowboard'],
    ['boots', 'Lyžiarky alebo snowboardové topánky'],
    ['helmet', 'Schválená lyžiarska prilba', sources.rules],
    ['goggles', 'Lyžiarske okuliare'],
    ['ski-gloves', 'Lyžiarske rukavice a nákrčník'],
  ]],
  ['Oblečenie', [
    ['outerwear', 'Lyžiarska bunda a nohavice'],
    ['layers', 'Termoprádlo a stredná vrstva'],
    ['socks', 'Lyžiarske ponožky a náhradné oblečenie'],
    ['winter-boots', 'Zimné topánky a čiapka'],
  ]],
  ['Lieky a drobnosti', [
    ['meds', 'Pravidelne užívané lieky'],
    ['first-aid', 'Malá lekárnička a náplasti'],
    ['spf', 'Opaľovací krém a balzam na pery'],
    ['charger', 'Nabíjačka, powerbanka a termoska'],
  ]],
];
