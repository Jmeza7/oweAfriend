import { formatCents, parseAmount } from '@oweafriend/core';
import { type FormEvent, useEffect, useState } from 'react';
import { api, type GroupBalances, type Payment } from '../api';
import { formatDate, todayIso } from '../format';
import { useGroup } from './GroupLayout';

export function BalancesView() {
  const { group, names, reload } = useGroup();
  const [data, setData] = useState<GroupBalances | null>(null);
  const [error, setError] = useState<string | null>(null);

  // `group` cambia tras cada reload(), así que los balances se recalculan solos.
  useEffect(() => {
    api.getBalances(group.id).then(setData, (e: Error) => setError(e.message));
  }, [group]);

  async function pay(fromId: string, toId: string, amountCents: number) {
    try {
      await api.addPayment(group.id, { fromId, toId, amountCents, date: todayIso() });
      await reload();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async function removePayment(p: Payment) {
    if (!confirm('¿Borrar este pago?')) return;
    await api.deletePayment(group.id, p.id);
    await reload();
  }

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Calculando…</p>;

  const maxAbs = Math.max(1, ...data.balances.map((b) => Math.abs(b.balanceCents)));

  return (
    <section className="balances">
      <h2>Balance de cada persona</h2>
      <div className="card">
        <table className="balance-table">
          <thead>
            <tr>
              <th>Persona</th>
              <th className="num">Pagó</th>
              <th className="num">Consumió</th>
              <th className="num">Pagos netos</th>
              <th className="num">Saldo</th>
              <th className="bar-col" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {data.balances.map((b) => {
              const cls = b.balanceCents > 0 ? 'pos' : b.balanceCents < 0 ? 'neg' : '';
              return (
                <tr key={b.memberId}>
                  <td>{names[b.memberId]}</td>
                  <td className="num">{formatCents(b.paidCents)}</td>
                  <td className="num">{formatCents(b.shareCents)}</td>
                  <td className="num">{formatCents(b.sentCents - b.receivedCents)}</td>
                  <td className={`num strong ${cls}`}>{formatCents(b.balanceCents)}</td>
                  <td className="bar-col" aria-hidden>
                    <div className="bar">
                      <span
                        className={cls}
                        style={{
                          width: `${(Math.abs(b.balanceCents) / maxAbs) * 50}%`,
                          [b.balanceCents >= 0 ? 'left' : 'right']: '50%',
                        }}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted small">
          Saldo positivo: le deben dinero. Negativo: debe dinero. La suma siempre es 0 €.
        </p>
      </div>

      <h2>Cómo saldar las cuentas</h2>
      {data.settlements.length === 0 ? (
        <p className="card ok">🎉 Todo el mundo está en paz.</p>
      ) : (
        <ul className="list">
          {data.settlements.map((t) => (
            <li key={`${t.fromId}-${t.toId}`} className="card settlement">
              <span>
                <strong>{names[t.fromId]}</strong> paga <strong>{formatCents(t.amountCents)}</strong> a{' '}
                <strong>{names[t.toId]}</strong>
              </span>
              <button onClick={() => pay(t.fromId, t.toId, t.amountCents)}>Marcar como pagado</button>
            </li>
          ))}
        </ul>
      )}
      {data.settlements.length > 0 && (
        <p className="muted small">
          {data.settlements.length} {data.settlements.length === 1 ? 'pago' : 'pagos'} para dejar a todos a 0.
        </p>
      )}

      <PaymentForm onSave={pay} />

      {group.payments.length > 0 && (
        <>
          <h2>Pagos registrados</h2>
          <ul className="list">
            {group.payments.map((p) => (
              <li key={p.id} className="card settlement">
                <span>
                  {formatDate(p.date)} · <strong>{names[p.fromId]}</strong> pagó{' '}
                  <strong>{formatCents(p.amountCents)}</strong> a <strong>{names[p.toId]}</strong>
                </span>
                <button className="link danger" onClick={() => removePayment(p)}>
                  Borrar
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function PaymentForm({ onSave }: { onSave: (fromId: string, toId: string, amountCents: number) => Promise<void> }) {
  const { group } = useGroup();
  const [fromId, setFromId] = useState(group.members[0]?.id ?? '');
  const [toId, setToId] = useState(group.members[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      if (fromId === toId) throw new Error('Elige dos personas distintas.');
      const cents = parseAmount(amount);
      if (cents <= 0) throw new Error('El importe debe ser mayor que 0.');
      setError(null);
      await onSave(fromId, toId, cents);
      setAmount('');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const options = group.members.map((m) => (
    <option key={m.id} value={m.id}>
      {m.name}
    </option>
  ));

  return (
    <form className="card form" onSubmit={onSubmit}>
      <h2>Registrar un pago</h2>
      <div className="row">
        <label className="grow">
          Quién paga
          <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {options}
          </select>
        </label>
        <label className="grow">
          A quién
          <select value={toId} onChange={(e) => setToId(e.target.value)}>
            {options}
          </select>
        </label>
        <label>
          Importe (€)
          <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" inputMode="decimal" required />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary">
          Registrar pago
        </button>
      </div>
    </form>
  );
}
