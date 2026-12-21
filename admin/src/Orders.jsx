import { useEffect, useState } from "react";
import { supabase, money } from "./supabase";

const STATUS = ["novo", "preparando", "pronto", "entregue", "cancelado"];

export default function Orders() {
  const [list, setList] = useState([]);
  const [filtro, setFiltro] = useState("ativos");

  const load = async () => {
    const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(60);
    setList(data || []);
  };
  useEffect(() => {
    load();
    const ch = supabase.channel("orders-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const mudar = async (o, status) => { await supabase.from("orders").update({ status }).eq("id", o.id); load(); };
  const visiveis = list.filter((o) => filtro === "todos" || !["entregue", "cancelado"].includes(o.status));

  return (
    <section>
      <div className="row">
        <h2>Pedidos</h2>
        <select className="f narrow" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="ativos">Em andamento</option><option value="todos">Todos</option>
        </select>
      </div>
      {visiveis.length === 0 && <p className="muted">Nenhum pedido por aqui. Novos pedidos aparecem sozinhos.</p>}
      {visiveis.map((o) => (
        <div className="box" key={o.id}>
          <div className="row">
            <b>#{o.code} — {o.customer_name}</b>
            <span className="muted">{new Date(o.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
          <div className="muted">{o.kind}: {o.place} · {o.payment}</div>
          <ul>
            {o.items.map((it, k) => <li key={k}>{it.qty}x {it.name}{it.note ? ` (${it.note})` : ""}</li>)}
          </ul>
          {o.notes && <div className="muted">Obs: {o.notes}</div>}
          <div className="row">
            <b>{money(o.total)}</b>
            <select className="f narrow" value={o.status} onChange={(e) => mudar(o, e.target.value)}>
              {STATUS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>
      ))}
    </section>
  );
}
