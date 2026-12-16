import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { BalancesView } from './pages/BalancesView';
import { ExpensesView } from './pages/ExpensesView';
import { GroupLayout } from './pages/GroupLayout';
import { GroupsPage } from './pages/GroupsPage';
import './styles.css';

function App() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <span aria-hidden>🤝</span> oweAfriend
        </Link>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<GroupsPage />} />
          <Route path="/groups/:groupId" element={<GroupLayout />}>
            <Route index element={<ExpensesView />} />
            <Route path="balances" element={<BalancesView />} />
          </Route>
          <Route path="*" element={<p>Página no encontrada. <Link to="/">Volver</Link></p>} />
        </Routes>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
