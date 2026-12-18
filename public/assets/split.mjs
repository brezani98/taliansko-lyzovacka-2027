export const nameKey = (name) => name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('sk');
const exactLimit = 20;

function balancedGroups(people) {
  const size = 1 << people.length;
  const sums = new Float64Array(size);
  const scores = new Uint8Array(size);
  const choices = new Uint8Array(size);
  // Every zero-sum prefix ends a separate group. Maximize their number over all orderings.
  for (let mask = 1; mask < size; mask++) {
    const first = mask & -mask;
    sums[mask] = sums[mask ^ first] + people[31 - Math.clz32(first)].cents;
    let remaining = mask;
    let best = -1;
    while (remaining) {
      const bit = remaining & -remaining;
      const score = scores[mask ^ bit];
      if (score > best) {
        best = score;
        choices[mask] = 31 - Math.clz32(bit);
      }
      remaining ^= bit;
    }
    scores[mask] = best + Number(sums[mask] === 0);
  }
  const groups = [];
  let group = [];
  for (let mask = size - 1; mask; ) {
    const index = choices[mask];
    group.push(people[index]);
    mask ^= 1 << index;
    if (sums[mask] === 0) {
      groups.push(group);
      group = [];
    }
  }
  return groups;
}

function settleGroup(people) {
  const owed = people.filter(({ cents }) => cents > 0).sort((a, b) => b.cents - a.cents);
  const owing = people.filter(({ cents }) => cents < 0).sort((a, b) => a.cents - b.cents);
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
  return transfers;
}

export function calculateSettlement(expenses) {
  const balance = new Map();
  let included = 0;
  function add(name, adjustment) {
    const key = nameKey(name);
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
  const people = [...balance.values()].filter(({ cents }) => cents !== 0)
    .sort((first, second) => first.name.localeCompare(second.name, 'sk'));
  const minimum = people.length <= exactLimit;
  const groups = minimum ? balancedGroups(people) : [people];
  return { transfers: groups.flatMap(settleGroup), included, minimum };
}
