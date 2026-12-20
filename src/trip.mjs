export const trip = {
  dates: 'Od 5. do 12. februára 2027',
  departure: '2027-02-05T00:00:00+01:00',
  departureConfirmed: false,
  village: 'Cave del Predil',
  stay: {
    name: 'Julian Alps Apartment',
    latitude: 46.4439468,
    longitude: 13.5729148,
    map: 'https://maps.app.goo.gl/bes7eHENCKLuN2hP6',
    photos: {
      bedroomOne: { file: 'ubytovanie-spalna-1.jpg', alt: 'Dve postele, zelená stena a stôl pri okne', width: 2048, height: 1536 },
      bedroomTwo: { file: 'ubytovanie-spalna-2.jpg', alt: 'Dve postele v izbe so svetlými závesmi', width: 2048, height: 1536 },
      livingRoom: { file: 'ubytovanie-obyvacka.jpg', alt: 'Sedačka, televízor a drevená mapa sveta na stene', width: 1448, height: 1086 },
      kitchen: { file: 'ubytovanie-kuchyna.jpg', alt: 'Kuchynská linka a jedálenský stôl pri okne', width: 2048, height: 1536 },
      bathroom: { file: 'ubytovanie-kupelna-1.jpg', alt: 'Umývadlo, sprchovací kút a drevené police', width: 2048, height: 1536 },
      terrace: { file: 'ubytovanie-terasa.jpg', alt: 'Vonkajšie sedenie a gril s výhľadom na hory', width: 1536, height: 2048 },
    },
  },
  parking: '',
};

export const sources = {
  vignette: 'https://shop.asfinag.at/',
  slovakia: 'https://eznamka.sk/',
  rules: 'https://www.turismofvg.it/en/mountain365/winter-fare/skiers-code-of-conduct?LangSetCMS=en',
  insurance: 'https://www.turismofvg.it/en/mountain365/rates/winter-skipass-conventions/ski-insurance?LangSetCMS=en',
  calendar: 'https://www.turismofvg.it/en/mountain365/rates/winter-skipass/26-27-winter-calendar?LangSetCMS=en',
  skipass: 'https://www.turismofvg.it/it/montagna365/tariffe/inverno-skipass/plurigiornalieri',
  dayPass: 'https://www.turismofvg.it/it/montagna365/tariffe/inverno-skipass/giornalieri-non-residenti',
  fourHourPass: 'https://www.turismofvg.it/en/mountain365/rates/winter-skipass/non-residents-daily-skipass?LangSetCMS=en',
  sciSempre: 'https://www.turismofvg.it/it/montagna365/skipass/sci-sempre?LangSetCMS=it',
  skipassShop: 'https://fvg.axess.shop/en/Products/Tickets/',
  lake: 'https://www.turismofvg.it/en/mountain365/predil-lake',
  fusine: 'https://www.turismofvg.it/en/mountain365/fusine-lakes?LangSetCMS=en',
  lussari: 'https://www.turismofvg.it/en/mountain365/mount-lussari?LangSetCMS=en',
  mine: 'https://www.museitarvisio.it/',
};

export const skiRates = {
  fourHourAdult: 44,
  adult: [0, 55, 83, 120.5, 155.5, 187.5, 217, 244],
  senior: [0, 48.5, 73, 106, 136.5, 165, 191, 214.5],
  reduced: [0, 18, 22, 33, 44, 55, 66, 77],
  baby: [0, 0, 0, 0, 0, 0, 0, 0],
};

// Non-resident daily rates and regional multiday rates, high season 2026/27.
// Price order is adult, senior, junior/over 75, baby.
export const standardPasses = {
  hourly: [
    { duration: 3, prices: [39, 34, 18, 0] },
    { duration: 4, prices: [44, 38.5, 18, 0] },
    { duration: 5, prices: [48.5, 42.5, 18, 0] },
  ],
  daily: [{ duration: 1, prices: [55, 48.5, 18, 0] }],
  multi: Array.from({ length: 6 }, (_, index) => {
    const days = index + 2;
    return { duration: days, prices: [skiRates.adult[days], skiRates.senior[days], skiRates.reduced[days], skiRates.baby[days]] };
  }),
};

export const hourlyPasses = {
  cardFee: 5,
  daily: [
    { hours: 3, price: 39 },
    { hours: 4, price: skiRates.fourHourAdult },
    { hours: 5, price: 48.5 },
  ],
  seasonal: [
    { hours: 15, price: 127, family: true },
    { hours: 15, price: 169 },
    { hours: 30, price: 187, family: true },
    { hours: 30, price: 249 },
  ],
};

export const resorts = [
  {
    name: 'Sella Nevea', id: 'sella-nevea', place: 'Piazzale Slovenia, Sella Nevea',
    feature: 'Pod masívom Canin', coordinates: [46.38742, 13.47317],
    photo: { file: 'sella-nevea.jpg', width: 960, height: 662, alt: 'Zasnežená dolina pri Sella Nevea s masívom Jôf di Montasio', author: 'Johann Jaritz', source: 'https://commons.wikimedia.org/wiki/File:Tarvisio_Sella_Nevea_mit_J%C3%B4f_di_Montasio_10032015_0529.jpg', license: '4.0' },
    description: 'Lanovka z Piazzale Slovenia k chate Rifugio Celso Gilberti. Návrat po Canin Turistica, cvičná zóna pri dolnej stanici.',
    videos: [
      { id: '5g_w4J5CnaY', title: 'Canin Turistica' },
      { id: 'LZLK7tQGWmU', title: 'Gilberti' },
    ],
    map: 'https://www.turismofvg.it/it/montagna365/sella-nevea/ski-map-sella-nevea',
    skiEmbed: 'https://winter.intermaps.com/sella_nevea?ctrlZoom=true&lang=en&show=slopes&zoomCalculationMode=fit',
    skiPdf: 'https://www.turismofvg.it/proxyvfs.axd/null/r381023',
    skiImage: { file: 'piste-sella-nevea.jpg', width: 3400, height: 2075 },
    weather: 'https://www.bergfex.com/sella-nevea/wetter/prognose/',
    cameraImage: 'https://www.meteo.fvg.it/webcam/img/ext/sella_nevea_canin_arrivo_funivia.webp',
    cameraArchive: { provider: 'panomax', id: 1984 },
    cameraPage: 'https://2665.panomax.com/', cameraLabel: 'Horná stanica Canin',
    forecastPoint: [46.3717, 13.4613, 1850],
  },
  {
    name: 'Tarvisio', id: 'tarvisio', place: 'Telecabina Monte Lussari, Camporosso',
    feature: 'Monte Lussari a Di Prampero', coordinates: [46.5065, 13.53464],
    photo: { file: 'tarvisio.jpg', width: 960, height: 540, alt: 'Zasnežená horská osada na Monte Lussari nad Tarvisiom', author: 'Lidia.costalonga', source: 'https://commons.wikimedia.org/wiki/File:Monte_Lussari_con_neve_20170205.jpg', license: '4.0' },
    description: 'Nástup z Tarvisia alebo Camporossa. Z Monte Lussari vedie náročný zjazd Di Prampero. Ľahšie trate sú dole pri Tarvisiu.',
    map: 'https://www.turismofvg.it/en/mountain365/tarvisio/ski-map-tarvisio?LangSetCMS=en',
    skiEmbed: 'https://winter.intermaps.com/tarvisio?ctrlZoom=true&lang=en&show=slopes',
    skiPdf: 'https://www.turismofvg.it/proxyvfs.axd/null/r381024',
    skiImage: { file: 'piste-tarvisio.jpg', width: 3169, height: 3400 },
    weather: 'https://www.bergfex.com/tarvisio/wetter/prognose/',
    cameraImage: 'https://www.meteo.fvg.it/webcam/img/ext/monte_lussari_santuario.webp',
    cameraArchive: { provider: 'tourispo', id: 12848 },
    cameraPage: 'https://webtv.feratel.com/webtv/?design=v4&t=1&cam=6270',
    cameraLabel: 'Svätyňa na Monte Lussari',
    forecastPoint: [46.4800, 13.5228, 1790],
  },
];

export const apresSki = {
  id: 'apreski', resort: 'sella-nevea', name: 'apreskii pre Maťu', place: 'Bar Funivia',
  coordinates: [46.3870485, 13.4730724],
};

export const cavePhoto = { file: 'cave-del-predil.jpg', width: 960, height: 720, alt: 'Cave del Predil pri vstupe do obce', author: 'ЭЯMДИИФ БIFFI', source: 'https://commons.wikimedia.org/wiki/File:Cave_del_Predil_-_panoramio.jpg', license: '3.0' };

export const days = [
  ['2027-02-05', 'Pi 5. 2.', 'Príchod', 'Žilina a Bratislava → Cave del Predil. Ubytovanie a nákup.'],
  ['2027-02-06', 'So 6. 2.', 'Sella Nevea', 'Vyzdvihnutie skipasov alebo výstroja.'],
  ['2027-02-07', 'Ne 7. 2.', 'Tarvisio', 'Nástup z Camporossa smerom na Monte Lussari.'],
  ['2027-02-08', 'Po 8. 2.', 'Oddych', 'Voľný deň.'],
  ['2027-02-09', 'Ut 9. 2.', 'Sella Nevea', ''],
  ['2027-02-10', 'St 10. 2.', 'Výlet', 'Jazero Predil, baňa Raibl alebo jazerá Fusine.'],
  ['2027-02-11', 'Št 11. 2.', 'Sella Nevea / Tarvisio', 'Výber podľa podmienok.'],
  ['2027-02-12', 'Pi 12. 2.', 'Návrat domov', 'Odovzdanie ubytovania a cesta na Slovensko.'],
];

export const mealOptions = {
  breakfast: [
    ['eggs', 'Vajíčka, párky, zelenina a pečivo'],
    ['cereal', 'Cereálie s mliekom, napríklad Cini Minis'],
    ['rice', 'Ryžová kaša s mliekom'],
    ['ham', 'Pečivo so šunkou a zeleninou'],
  ],
  dinner: [
    ['soup', 'Zeleninová polievka a pečivo'],
    ['chicken', 'Pečené kura'],
    ['tortillas', 'Tortily s kuracinou a zeleninou'],
    ['pork', 'Trhané bravčové mäso'],
    ['pizza', 'Pizza v Tarvisiu'],
  ],
};

// Each date contains breakfast and early dinner. An empty value is still to be decided.
export const mealSchedule = {
  '2027-02-05': ['', 'Zeleninová polievka a pečivo'],
  '2027-02-06': ['', 'Pečené kura'],
  '2027-02-07': ['', 'Tortily s kuracinou a zeleninou'],
  '2027-02-08': ['', 'Trhané bravčové mäso'],
  '2027-02-09': ['', 'Pizza v Tarvisiu je zatiaľ možnosť'],
  '2027-02-10': ['', 'Zeleninová polievka alebo pečené kura'],
  '2027-02-11': ['', 'Náhradný termín na pizzu v Tarvisiu'],
  '2027-02-12': ['', 'Upresníme podľa času návratu'],
};

export const sharedGear = [
  ['speaker', 'Reproduktor'], ['laptop', 'Notebook'], ['games', 'Spoločenské hry'],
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
