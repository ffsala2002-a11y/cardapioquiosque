export default function Navbar({ nome, q, setQ, count, onMenu }) {
  return (
    <header className="nav">
      <div className="nav-in">
        <div className="brand" title={nome}>
          <span aria-hidden="true">🏖️</span>
          <strong>{nome}</strong>
        </div>
        <input
          className="search"
          type="search"
          placeholder="Buscar no cardápio"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar no cardápio"
        />
        <button className="menu-btn" onClick={onMenu} aria-label="Abrir meu pedido">
          <span aria-hidden="true">☰</span>
          {count > 0 && <span className="badge">{count}</span>}
        </button>
      </div>
    </header>
  );
}
