import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { NOME } from "./utils";
import Navbar from "./components/Navbar";
import ItemCard from "./components/ItemCard";
import Drawer from "./components/Drawer";
import TrackPanel from "./components/TrackPanel";
import { lerAcompanhados, salvarAcompanhado, tokenValido } from "./tracking";

const lerCarrinho = () => {
  try { return JSON.parse(localStorage.getItem("cart")) || {}; } catch { return {}; }
};

export default function App() {
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("todos");
  const [cart, setCart] = useState(lerCarrinho);
  const [open, setOpen] = useState(false);
  const [tracked, setTracked] = useState(lerAcompanhados);
  const [trackOpen, setTrackOpen] = useState(false);

  // Link de acompanhamento: ?pedido=<token>
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("pedido");
    if (!t) return;
    if (tokenValido(t)) { setTracked(salvarAcompanhado({ token: t, code: "" })); setTrackOpen(true); }
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
  }, []);

  useEffect(() => { localStorage.setItem("cart", JSON.stringify(cart)); }, [cart]);

  useEffect(() => {
    (async () => {
      const [c, i] = await Promise.all([
        supabase.from("categories").select("*").order("position").order("name"),
        supabase.from("items").select("*").order("position").order("name"),
      ]);
      if (c.error || i.error) return setStatus("error");
      setCats(c.data); setItems(i.data); setStatus("ok");
    })();
  }, []);

  const add = (id) => setCart((c) => ({ ...c, [id]: { note: "", ...c[id], qty: (c[id]?.qty || 0) + 1 } }));
  const dec = (id) => setCart((c) => {
    const n = { ...c };
    if (n[id].qty <= 1) delete n[id]; else n[id] = { ...n[id], qty: n[id].qty - 1 };
    return n;
  });

  const lines = useMemo(
    () => Object.entries(cart).map(([id, v]) => ({ item: items.find((i) => i.id === id), ...v })).filter((l) => l.item && l.item.active),
    [cart, items]
  );
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.qty * Number(l.item.price), 0);

  const filtrados = items.filter((i) => {
    const txt = `${i.name} ${i.description || ""}`.toLowerCase();
    return (!q || txt.includes(q.toLowerCase())) && (cat === "todos" || i.category_id === cat);
  });
  const grupos = [
    ...cats.map((c) => ({ id: c.id, name: c.name, list: filtrados.filter((i) => i.category_id === c.id) })),
    { id: "sem", name: "Outros", list: filtrados.filter((i) => !i.category_id) },
  ].filter((g) => g.list.length);

  return (
    <>
      <Navbar nome={NOME} q={q} setQ={setQ} count={count} onMenu={() => setOpen(true)} tracked={tracked.length} onTrack={() => setTrackOpen(true)} />
      <div className="chips-wrap">
        <div className="chips">
          <button className={"chip" + (cat === "todos" ? " on" : "")} onClick={() => setCat("todos")}>Todos</button>
          {cats.map((c) => (
            <button key={c.id} className={"chip" + (cat === c.id ? " on" : "")} onClick={() => setCat(c.id)}>{c.name}</button>
          ))}
        </div>
      </div>

      <main className="wrap">
        {status === "loading" && <p className="empty">Carregando cardápio…</p>}
        {status === "error" && <p className="empty">Não foi possível carregar o cardápio. Verifique a conexão e atualize a página.</p>}
        {status === "ok" && grupos.length === 0 && <p className="empty">Nenhum item encontrado.</p>}
        {grupos.map((g) => (
          <section key={g.id}>
            <h2>{g.name}</h2>
            <div className="grid">
              {g.list.map((i) => (
                <ItemCard key={i.id} item={i} qty={cart[i.id]?.qty} onAdd={() => add(i.id)} onDec={() => dec(i.id)} />
              ))}
            </div>
          </section>
        ))}
      </main>

      {count > 0 && !open && (
        <div className="bar"><button onClick={() => setOpen(true)}><span>Ver pedido ({count})</span><b>{total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</b></button></div>
      )}

      {open && (
        <Drawer nome={NOME} lines={lines} total={total} onClose={() => setOpen(false)} setCart={setCart} clearCart={() => setCart({})} onTracked={setTracked} />
      )}

      {trackOpen && <TrackPanel lista={tracked} setLista={setTracked} onClose={() => setTrackOpen(false)} />}
    </>
  );
}
