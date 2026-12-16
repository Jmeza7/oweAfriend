import { formatCents, SPLIT_LABELS } from '@oweafriend/core';
import { useState } from 'react';
import { api, type Expense } from '../api';
import { ExpenseForm } from '../components/ExpenseForm';
import { formatDate } from '../format';
import { useGroup } from './GroupLayout';

export function ExpensesView() {
  const { group, names, reload } = useGroup();
  const [showForm, setShowForm] = useState(false);

  async function remove(expense: Expense) {
    if (!confirm(`¿Borrar el gasto «${expense.description}»?`)) return;
    try {
      await api.deleteExpense(group.id, expense.id);
      await reload();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  const total = group.expenses.reduce((s, e) => s + e.amountCents, 0);

  return (
    <section>
      <div className="section-head">
        <p className="muted">
          {group.expenses.length} gastos · total <strong>{formatCents(total)}</strong>
        </p>
        {!showForm && (
          <button className="primary" onClick={() => setShowForm(true)}>
            + Añadir gasto
          </button>
        )}
      </div>

      {showForm && (
        <ExpenseForm
          group={group}
          onCancel={() => setShowForm(false)}
          onSaved={async () => {
            setShowForm(false);
            await reload();
          }}
        />
      )}

      {group.expenses.length === 0 && !showForm && <p className="muted">Aún no hay gastos.</p>}

      <ul className="list">
        {group.expenses.map((e) => (
          <li key={e.id} className="card expense">
            <details>
              <summary>
                <div className="expense-main">
                  <strong>{e.description}</strong>
                  <span className="muted">
                    {formatDate(e.date)} · pagó {names[e.paidBy]} · {SPLIT_LABELS[e.split.type].toLowerCase()}
                  </span>
                </div>
                <span className="amount">{formatCents(e.amountCents)}</span>
              </summary>
              <table className="shares">
                <tbody>
                  {e.shares.map((s) => (
                    <tr key={s.memberId}>
                      <td>{names[s.memberId]}</td>
                      <td className="num">{formatCents(s.amountCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="link danger" onClick={() => remove(e)}>
                Borrar gasto
              </button>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
