import type { Repo } from './repo';

/**
 * Datos falsos de ejemplo. Cubren los 4 tipos de reparto, céntimos sueltos
 * y algún pago de liquidación ya registrado.
 */
export function seed(repo: Repo): void {
  // ── Viaje a Lisboa ──────────────────────────────────────────────
  const trip = repo.createGroup({ name: 'Viaje a Lisboa', members: ['Ana', 'Luis', 'Marta', 'Jorge'] });
  const [ana, luis, marta, jorge] = trip.members.map((m) => m.id) as [string, string, string, string];
  const all = [ana, luis, marta, jorge];
  const equal = (ids: string[]) => ({ type: 'equal' as const, parts: ids.map((memberId) => ({ memberId })) });

  repo.addExpense(trip.id, {
    description: 'Apartamento (3 noches)',
    amountCents: 42000,
    paidBy: ana,
    split: equal(all),
    date: '2026-10-02',
  });
  repo.addExpense(trip.id, {
    description: 'Cena en Alfama',
    amountCents: 10000, // 100 € / 3 → 33,34 + 33,33 + 33,33
    paidBy: luis,
    split: equal([ana, luis, marta]),
    date: '2026-10-02',
  });
  repo.addExpense(trip.id, {
    description: 'Tranvía 28 y metro',
    amountCents: 3260,
    paidBy: marta,
    split: { type: 'exact', parts: [
      { memberId: ana, value: 815 },
      { memberId: luis, value: 815 },
      { memberId: marta, value: 1080 },
      { memberId: jorge, value: 550 },
    ] },
    date: '2026-10-03',
  });
  repo.addExpense(trip.id, {
    description: 'Alquiler de coche a Sintra',
    amountCents: 8999,
    paidBy: jorge,
    split: { type: 'percent', parts: [
      { memberId: ana, value: 25 },
      { memberId: luis, value: 25 },
      { memberId: marta, value: 10 },
      { memberId: jorge, value: 40 },
    ] },
    date: '2026-10-03',
  });
  repo.addExpense(trip.id, {
    description: 'Pastéis de nata para casa',
    amountCents: 2450,
    paidBy: ana,
    split: { type: 'shares', parts: [
      { memberId: ana, value: 1 },
      { memberId: luis, value: 2 },
      { memberId: marta, value: 1 },
      { memberId: jorge, value: 3 },
    ] },
    date: '2026-10-04',
  });
  repo.addPayment(trip.id, { fromId: marta, toId: ana, amountCents: 5000, date: '2026-10-06' });

  // ── Piso compartido ─────────────────────────────────────────────
  const flat = repo.createGroup({ name: 'Piso calle Pez', members: ['Lucía', 'Pablo', 'Sara'] });
  const [lucia, pablo, sara] = flat.members.map((m) => m.id) as [string, string, string];

  repo.addExpense(flat.id, {
    description: 'Luz noviembre',
    amountCents: 8733,
    paidBy: lucia,
    split: equal([lucia, pablo, sara]),
    date: '2026-11-30',
  });
  repo.addExpense(flat.id, {
    description: 'Internet noviembre',
    amountCents: 3990,
    paidBy: pablo,
    split: equal([lucia, pablo, sara]),
    date: '2026-11-28',
  });
  repo.addExpense(flat.id, {
    description: 'Compra Mercadona',
    amountCents: 6420,
    paidBy: sara,
    // Pablo come en casa el doble de días
    split: { type: 'shares', parts: [
      { memberId: lucia, value: 1 },
      { memberId: pablo, value: 2 },
      { memberId: sara, value: 1 },
    ] },
    date: '2026-12-05',
  });

  // ── Cena de Navidad ─────────────────────────────────────────────
  const dinner = repo.createGroup({ name: 'Cena de Navidad', members: ['Carmen', 'Diego', 'Elena', 'Fran', 'Gema'] });
  const ids = dinner.members.map((m) => m.id);
  repo.addExpense(dinner.id, {
    description: 'Restaurante',
    amountCents: 23750,
    paidBy: ids[0]!,
    split: equal(ids),
    date: '2026-12-12',
  });
  repo.addExpense(dinner.id, {
    description: 'Vino y cava',
    amountCents: 4180,
    paidBy: ids[3]!,
    split: equal(ids.slice(0, 4)), // Gema no bebe
    date: '2026-12-12',
  });
}
