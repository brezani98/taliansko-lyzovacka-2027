const keyFor = (name) => name.normalize('NFKC').trim().toLocaleLowerCase('sk');

export function calculateSettlement(expenses) {
  const balance = new Map();
  let included = 0;
  function add(name, adjustment) {
    const key = keyFor(name);
    const person = balance.get(key) ?? { name, cents: 0 };
    person.cents += adjustment;
    balance.set(key, person);
  }
  for (const expense of expenses) {
    const { state, cents, payer, participants } = expense;
    if (state !== 'paid' || !participants.length) continue;
    included += 1;
    add(payer, cents);
    const share = Math.floor(cents / participants.length);
    const remainder = cents % participants.length;
    participants.forEach((name, index) => add(name, -(share + Number(index < remainder))));
  }
  const sorted = [...balance.values()].sort((first, second) => first.name.localeCompare(second.name, 'sk'));
  const owed = sorted.filter(({ cents }) => cents > 0);
  const owing = sorted.filter(({ cents }) => cents < 0);
  const transfers = [];
  let payer = 0;
  let receiver = 0;
  while (payer < owing.length && receiver < owed.length) {
    const from = owing[payer];
    const to = owed[receiver];
    const cents = Math.min(-from.cents, to.cents);
    transfers.push({ from: from.name, to: to.name, cents });
    from.cents += cents;
    to.cents -= cents;
    if (!from.cents) payer += 1;
    if (!to.cents) receiver += 1;
  }
  return { transfers, included };
}
