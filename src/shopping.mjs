export const shoppingPriceSource = 'https://lidl.akcneletaky.sk/lidl-letak-od-21-12-2026_27442/';

// Each amount is the estimated total in cents for the quantity shown.
export const shoppingCategories = [
  { title: 'Raňajky', icon: 'sun', groups: [
    ['eggs', 'Vajíčka s párkami a zeleninou', [
      ['eggs', 'Vajcia M', '3 × 30 ks', 1647],
      ['sausages', 'Párky', '1 veľké balenie, cca 1 kg', 550],
      ['cucumber', 'Uhorky', '3 ks', 300],
      ['tomato', 'Paradajky aj do tortíl', '2 kg', 600],
      ['sauces', 'Horčica a kečup', 'po 1 balení', 320],
    ]],
    ['toast', 'Toasty so šunkou, syrom a zeleninou', [
      ['toast', 'Toastový chlieb aj k vajíčkam', '4 balenia', 520],
      ['ham', 'Šunka', '600 g', 660],
      ['cheese', 'Tvrdý syr na toasty, carbonaru a tortily', '1 kg', 1000],
      ['butter', 'Maslo', '2 × 250 g', 320],
    ]],
    ['porridge', 'Krupicová kaša s kakaom a škoricové cereálie', [
      ['semolina', 'Krupica', '2 × 500 g', 190],
      ['cocoa', 'Granko alebo kakaový nápoj', '1 balenie', 340],
      ['milk', 'Polotučné mlieko', '6 × 1 l', 534],
      ['hazelnut', 'Lieskový nápoj', '2 × 1 l', 420],
      ['cereal', 'Škoricové cereálie', '2 balenia', 600],
    ]],
  ] },
  { title: 'Obed a skorá večera', icon: 'food', groups: [
    ['soup', 'Zeleninová polievka s pečivom', [
      ['soup-veg', 'Mrkva, kaleráb a karfiol', 'cca 2 kg spolu', 550],
      ['potatoes', 'Zemiaky do polievky a k pečenému kuraťu', '3 kg', 420],
      ['peas', 'Hrášok aj do rizota', '2 balenia', 300],
      ['rolls', 'Pečivo k polievke', '12 ks', 360],
    ]],
    ['roast', 'Pečené kuracie stehná so zemiakmi', [
      ['thighs', 'Kuracie stehná aj do rizota', '4 kg', 1560],
    ]],
    ['tortillas', 'Kuracie tortily so šalátom a dresingom', [
      ['wraps', 'Tortily', '3 × 8 ks', 690],
      ['breast', 'Kuracie prsia', '2 kg', 1398],
      ['salad', 'Šalátový mix', '3 balenia', 510],
      ['dressing', 'Dresing', '2 balenia', 440],
      ['mozzarella', 'Mozzarella', '4 × 125 g', 440],
    ]],
    ['risotto', 'Kuracie rizoto so zeleninou', [
      ['rice', 'Ryža', '2 kg', 440],
      ['frozen-veg', 'Mrazená zelenina', '3 × 450 g', 510],
    ]],
    ['carbonara', 'Špagety carbonara so slaninou', [
      ['pasta', 'Špagety', '3 × 500 g', 360],
      ['bacon', 'Slanina', '600 g', 720],
    ]],
    ['pork', 'Trhané bravčové v žemli', [
      ['pork', 'Bravčové pliecko', '2,5 kg', 1500],
      ['buns', 'Žemle', '12 ks', 480],
      ['bbq', 'BBQ omáčka', '2 balenia', 480],
    ]],
  ] },
  { title: 'Jedlo na svah a šmaky', icon: 'mountain', groups: [
    ['snacks', 'Na svah a na večer', [
      ['energy', 'Energetický nápoj Kong Strong alebo alternatíva', '24 plechoviek', 1440],
      ['bars', 'Tyčinky a sladkosti', '24 porcií', 1400],
      ['chips', 'Chipsy, chrumky a slané snacky', '8 balení', 1560],
      ['fruit', 'Ovocie', '4 kg', 840],
      ['poppy', 'Makovník', '2 ks', 680],
    ]],
  ] },
  { title: 'Alkohol', icon: 'gear', groups: [
    ['alcohol', 'Pivo, víno a Jägermeister', [
      ['jager', 'Jägermeister alebo alternatíva', '1 × 0,7 l', 1700],
      ['beer', 'Pivo', '24 × 0,5 l', 2400],
      ['wine', 'Víno (voliteľné)', '2 × 0,75 l', 1100],
    ]],
  ] },
  { title: 'Voda', icon: 'snow', groups: [
    ['water', 'Pitná voda', [
      ['still', 'Neperlivá voda', '4 × 6 × 1,5 l', 1080],
      ['sparkling', 'Perlivá voda', '1 × 6 × 1,5 l', 300],
    ]],
  ] },
  { title: 'Ostatné', icon: 'checklist', groups: [
    ['pantry', 'Na spoločné varenie a teplé nápoje', [
      ['oil', 'Olej', '1 l', 230],
      ['spices', 'Korenie na kura a tortily, soľ a cukor', 'po 1 balení', 650],
      ['tea', 'Čaj', '2 balenia', 320],
      ['coffee', 'Káva', '500 g', 800],
    ]],
  ] },
];

export const shoppingGroups = new Set(shoppingCategories.flatMap(({ groups }) => groups.map(([id]) => id)));
export const shoppingDefaults = shoppingCategories.flatMap(({ groups }) => groups.flatMap(([group, , items]) =>
  items.map(([id, title, quantity, cents]) => ({ id: `base-${id}`, group, title, quantity, cents }))));
