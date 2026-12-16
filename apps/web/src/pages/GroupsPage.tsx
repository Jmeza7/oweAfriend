import { formatCents } from '@oweafriend/core';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, type GroupSummary } from '../api';

export function GroupsPage() {
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listGroups().then(setGroups, (e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <h1>Tus grupos</h1>
      {error && <p className="error">{error}</p>}
      {groups === null && !error && <p className="muted">Cargando…</p>}
      {groups?.length === 0 && <p className="muted">Todavía no hay grupos. Crea el primero abajo.</p>}

      <ul className="group-list">
        {groups?.map((g) => (
          <li key={g.id}>
            <Link to={`/groups/${g.id}`} className="card group-card">
              <strong>{g.name}</strong>
              <span className="muted">
                {g.memberCount} {g.memberCount === 1 ? 'miembro' : 'miembros'} · {g.expenseCount}{' '}
                {g.expenseCount === 1 ? 'gasto' : 'gastos'}
              </span>
              <span className="amount">{formatCents(g.totalSpentCents)}</span>
            </Link>
          </li>
        ))}
      </ul>

      <NewGroupForm />
    </>
  );
}

function NewGroupForm() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [members, setMembers] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const names = members
      .split(/[,\n]/)
      .map((m) => m.trim())
      .filter(Boolean);
    if (names.length === 0) return setError('Añade al menos un miembro.');
    setBusy(true);
    try {
      const group = await api.createGroup({ name, members: names });
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={onSubmit}>
      <h2>Nuevo grupo</h2>
      <label>
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Viaje a Oporto" required />
      </label>
      <label>
        Miembros <span className="muted">(separados por comas)</span>
        <input value={members} onChange={(e) => setMembers(e.target.value)} placeholder="Ana, Luis, Marta" required />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        Crear grupo
      </button>
    </form>
  );
}
