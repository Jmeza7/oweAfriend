import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router';
import { api, type GroupDetail } from '../api';

export interface GroupContext {
  group: GroupDetail;
  /** id → nombre de cada miembro. */
  names: Record<string, string>;
  /** Vuelve a pedir el grupo al servidor tras un cambio. */
  reload: () => Promise<void>;
}

export const useGroup = () => useOutletContext<GroupContext>();

export function GroupLayout() {
  const { groupId = '' } = useParams();
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setGroup(await api.getGroup(groupId));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [groupId]);

  useEffect(() => {
    setGroup(null);
    void reload();
  }, [reload]);

  const names = useMemo(
    () => Object.fromEntries((group?.members ?? []).map((m) => [m.id, m.name])),
    [group],
  );

  if (error && !group) {
    return (
      <>
        <p className="error">{error}</p>
        <Link to="/">← Volver a los grupos</Link>
      </>
    );
  }
  if (!group) return <p className="muted">Cargando…</p>;

  return (
    <>
      <Link to="/" className="back">
        ← Grupos
      </Link>
      <h1>{group.name}</h1>
      <Members group={group} onAdded={reload} />

      <nav className="tabs">
        <NavLink to="" end>
          Gastos
        </NavLink>
        <NavLink to="balances">Balances</NavLink>
      </nav>

      <Outlet context={{ group, names, reload } satisfies GroupContext} />
    </>
  );
}

function Members({ group, onAdded }: { group: GroupDetail; onAdded: () => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await api.addMember(group.id, name);
      setName('');
      setAdding(false);
      setError(null);
      await onAdded();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="members">
      {group.members.map((m) => (
        <span key={m.id} className="chip">
          {m.name}
        </span>
      ))}
      {adding ? (
        <form onSubmit={onSubmit} className="inline-form">
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" required />
          <button type="submit">Añadir</button>
          <button type="button" className="link" onClick={() => setAdding(false)}>
            Cancelar
          </button>
        </form>
      ) : (
        <button type="button" className="chip add" onClick={() => setAdding(true)}>
          + Miembro
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
