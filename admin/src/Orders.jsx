import { useEffect, useState, useCallback } from "react";
import { supabase, money } from "./supabase";

const STATUS = [
  "novo",
  "preparando",
  "pronto",
  "entregue",
  "cancelado",
];

export default function Orders() {
  const [ list, setList ] = useState([]);
  const [ filtro, setFiltro ] = useState("ativos");
  const [ loading, setLoading ] = useState(true);
  const [ erro, setErro ] = useState("");
  const [ atualizando, setAtualizando ] = useState(null);

  const load = useCallback(async () => {
    setErro("");

    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60);

    if (error) {
      console.error("Erro ao carregar pedidos:", error);
      setErro(error.message);
      setLoading(false);
      return;
    }

    setList(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();

    const ch = supabase
      .channel("orders-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
        },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [ load ]);

  const mudar = async (pedido, status) => {
    setAtualizando(pedido.id);
    setErro("");

    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", pedido.id);

    if (error) {
      console.error("Erro ao atualizar pedido:", error);
      setErro(error.message);
      setAtualizando(null);
      return;
    }

    await load();
    setAtualizando(null);
  };

  const visiveis = list.filter(
    (o) =>
      filtro === "todos" ||
      ![ "entregue", "cancelado" ].includes(o.status)
  );

  return (
    <section>
      <div className="row">
        <h2>Pedidos</h2>

        <select
          className="f narrow"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
        >
          <option value="ativos">Em andamento</option>
          <option value="todos">Todos</option>
        </select>
      </div>

      <button
        className="cta"
        onClick={load}
        disabled={loading}
      >
        {loading ? "Carregando..." : "Atualizar pedidos"}
      </button>

      {erro && (
        <div className="error" role="alert">
          <b>Erro no carregamento:</b>
          <p>{erro}</p>
        </div>
      )}

      {loading && (
        <p className="muted">Carregando pedidos...</p>
      )}

      {!loading && !erro && visiveis.length === 0 && (
        <p className="muted">
          Nenhum pedido por aqui.
        </p>
      )}

      {visiveis.map((o) => (
        <div className="box" key={o.id}>
          <div className="row">
            <b>
              #{o.code} — {o.customer_name}
            </b>

            <span className="muted">
              {o.created_at
                ? new Date(o.created_at).toLocaleTimeString(
                  "pt-BR",
                  {
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                )
                : ""}
            </span>
          </div>

          <div className="muted">
            {o.kind}: {o.place} · {o.payment}
          </div>

          <ul>
            {(Array.isArray(o.items) ? o.items : []).map(
              (it, k) => (
                <li key={k}>
                  {it.qty}x {it.name}
                  {it.note ? ` (${it.note})` : ""}
                </li>
              )
            )}
          </ul>

          {o.notes && (
            <div className="muted">
              Obs: {o.notes}
            </div>
          )}

          <div className="row">
            <b>{money(o.total)}</b>

            <select
              className="f narrow"
              value={o.status || "novo"}
              disabled={atualizando === o.id}
              onChange={(e) =>
                mudar(o, e.target.value)
              }
            >
              {STATUS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {atualizando === o.id && (
            <p className="muted">
              Atualizando pedido...
            </p>
          )}
        </div>
      ))}
    </section>
  );
}