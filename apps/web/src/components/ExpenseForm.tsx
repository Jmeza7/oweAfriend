import {
  formatCents,
  parseAmount,
  SPLIT_LABELS,
  SPLIT_TYPES,
  type Share,
  type Split,
  type SplitType,
  splitAmount,
} from '@oweafriend/core';
import { type FormEvent, useMemo, useState } from 'react';
import { api, type GroupDetail } from '../api';
import { todayIso } from '../format';

interface Props {
  group: GroupDetail;
  onSaved: () => void | Promise<void>;
  onCancel: () => void;
}

const VALUE_HINT: Record<Exclude<SplitType, 'equal'>, { placeholder: string; suffix: string }> = {
  exact: { placeholder: '0,00', suffix: '€' },
  percent: { placeholder: '0', suffix: '%' },
  shares: { placeholder: '0', suffix: 'parts' },
};

function parseNumber(text: string): number {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error(`"${text}" no es un número válido.`);
  return n;
}

export function ExpenseForm({ group, onSaved, onCancel }: Props) {
  const memberIds = useMemo(() => group.members.map((m) => m.id), [group.members]);
  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');
  const [paidBy, setPaidBy] = useState(memberIds[0] ?? '');
  const [date, setDate] = useState(todayIso());
  const [type, setType] = useState<SplitType>('equal');
  const [included, setIncluded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(memberIds.map((id) => [id, true])),
  );
  // Un texto por miembro y tipo, para no perder lo escrito al cambiar de pestaña.
  const [values, setValues] = useState<Record<Exclude<SplitType, 'equal'>, Record<string, string>>>(() => ({
    exact: {},
    percent: {},
    shares: Object.fromEntries(memberIds.map((id) => [id, '1'])),
  }));
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Construye el reparto y lo valida con el core en cada pulsación. */
  const preview = useMemo((): { amountCents: number; split: Split; shares: Share[] } | { error: string } => {
    try {
      const amountCents = parseAmount(amountText);
      let split: Split;
      if (type === 'equal') {
        split = { type, parts: memberIds.filter((id) => included[id]).map((memberId) => ({ memberId })) };
      } else {
        const texts = values[type];
        split = {
          type,
          parts: memberIds
            .filter((id) => (texts[id] ?? '').trim() !== '')
            .map((memberId) => ({
              memberId,
              value: type === 'exact' ? parseAmount(texts[memberId]!) : parseNumber(texts[memberId]!),
            })),
        };
      }
      return { amountCents, split, shares: splitAmount(amountCents, split) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [amountText, type, included, values, memberIds]);

  const ok = !('error' in preview);
  const shareOf = (id: string) => (ok ? preview.shares.find((s) => s.memberId === id)?.amountCents : undefined);

  function setValue(id: string, text: string) {
    if (type === 'equal') return;
    setValues((v) => ({ ...v, [type]: { ...v[type], [id]: text } }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    setServerError(null);
    try {
      await api.addExpense(group.id, {
        description,
        amountCents: preview.amountCents,
        paidBy,
        date,
        split: preview.split,
      });
      await onSaved();
    } catch (err) {
      setServerError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={onSubmit}>
      <h2>Nuevo gasto</h2>
      <div className="row">
        <label className="grow">
          Descripción
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cena" required />
        </label>
        <label>
          Importe (€)
          <input
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="0,00"
            inputMode="decimal"
            required
          />
        </label>
      </div>
      <div className="row">
        <label className="grow">
          Pagó
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {group.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fecha
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
      </div>

      <fieldset>
        <legend>Reparto</legend>
        <div className="segmented" role="radiogroup">
          {SPLIT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              className={type === t ? 'active' : ''}
              onClick={() => setType(t)}
            >
              {SPLIT_LABELS[t]}
            </button>
          ))}
        </div>

        <table className="split-table">
          <tbody>
            {group.members.map((m) => (
              <tr key={m.id}>
                <td>
                  {type === 'equal' ? (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!included[m.id]}
                        onChange={(e) => setIncluded((s) => ({ ...s, [m.id]: e.target.checked }))}
                      />
                      {m.name}
                    </label>
                  ) : (
                    m.name
                  )}
                </td>
                <td>
                  {type !== 'equal' && (
                    <span className="value-input">
                      <input
                        aria-label={`${SPLIT_LABELS[type]} de ${m.name}`}
                        value={values[type][m.id] ?? ''}
                        onChange={(e) => setValue(m.id, e.target.value)}
                        placeholder={VALUE_HINT[type].placeholder}
                        inputMode="decimal"
                      />
                      <span className="muted">{VALUE_HINT[type].suffix}</span>
                    </span>
                  )}
                </td>
                <td className="num muted">{shareOf(m.id) !== undefined ? formatCents(shareOf(m.id)!) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!ok && amountText.trim() !== '' && <p className="hint">{preview.error}</p>}
      </fieldset>

      {serverError && <p className="error">{serverError}</p>}
      <div className="actions">
        <button type="button" className="link" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="primary" disabled={!ok || busy}>
          Guardar gasto
        </button>
      </div>
    </form>
  );
}
