import { useEffect, useState } from "react";
import { money } from "../utils";
import {
  ETAPAS, mensagemDe, buscarPorToken, escutarPedido, formatarChave, dataHora, hora,
} from "../tracking";

const POLL_MS = 20000; // rede de segurança caso o tempo real caia

export default function OrderTracker({ token, chave, initial, compact = false, onForget, onNotFound }) {
  const [order, setOrder] = useState(initial || null);
  const [live, setLive] = useState(false);
  const [state, setState] = useState(initial ? "ok" : "loading"); // loading | ok | error | gone
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let parou = false;

    const atualizar = async () => {
      const r = await buscarPorToken(token);
      if (parou) return;
      if (r.order) { setOrder(r.order); setState("ok"); }
      else if (r.error === "not_found") { setState("gone"); onNotFound && onNotFound(token); }
      else setState((s) => (s === "loading" ? "error" : s)); // falha de rede: mantém o último estado
    };

    atualizar();
    const parar = escutarPedido(token, {
      onStatus: (p) => {
        if (parou) return;
        setOrder((o) => (o ? { ...o, status: p.status, status_changed_at: p.status_changed_at || new Date().toISOString() } : o));
        atualizar(); // confirma com o servidor
      },
      onLive: (v) => !parou && setLive(v),
    });
    const timer = setInterval(() => { if (document.visibilityState === "visible") atualizar(); }, POLL_MS);
    const volta = () => { if (document.visibilityState === "visible") atualizar(); };
    document.addEventListener("visibilitychange", volta);

    return () => {
      parou = true;
      parar();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", volta);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (state === "loading") return <p className="empty">Buscando seu pedido…</p>;
  if (state === "gone") return <p className="empty">Não encontramos este pedido. Ele pode ter sido removido.</p>;
  if (state === "error" || !order) {
    return <p className="empty">Não foi possível buscar o pedido agora. Confira a conexão; vamos tentar de novo automaticamente.</p>;
  }

  const cancelado = order.status === "cancelado";
  const idx = ETAPAS.findIndex((e) => e.id === order.status);
  const msg = mensagemDe(order);
  const finalizado = cancelado || order.status === "entregue";
  const link = `${window.location.origin}${window.location.pathname}?pedido=${token}`;

  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sem permissão */ }
  };

  return (
    <div className="trk">
      <div className="trk-id">
        <div>
          <span className="trk-lbl">Pedido</span>
          <b className="code">#{order.code}</b>
        </div>
        <div className="trk-meta">
          <b>{order.customer_name}</b>
          <span>{dataHora(order.created_at)}</span>
        </div>
      </div>

      <div className={"trk-msg" + (cancelado ? " bad" : order.status === "entregue" ? " done" : "")} role="status" aria-live="polite">
        <strong>{msg.titulo}</strong>
        {msg.detalhe && <span>{msg.detalhe}</span>}
      </div>

      {cancelado ? (
        <div className="trk-cancel">
          <span aria-hidden="true">✕</span>
          <p>Pedido cancelado às {hora(order.status_changed_at)}. Ele não será preparado.</p>
        </div>
      ) : (
        <ol className="steps" aria-label="Andamento do pedido">
          {ETAPAS.map((e, i) => {
            const cls = i < idx || order.status === "entregue" ? "past" : i === idx ? "now" : "next";
            return (
              <li key={e.id} className={"step " + cls} aria-current={i === idx ? "step" : undefined}>
                <span className="dot" aria-hidden="true">{cls === "past" ? "✓" : ""}</span>
                <span className="step-lbl">{e.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      <p className="trk-live">
        <span className={"pulse" + (live ? " on" : "")} aria-hidden="true" />
        {live ? "Ao vivo" : "Atualizando a cada 20 segundos"} · última mudança às {hora(order.status_changed_at)}
      </p>

      {!compact && Array.isArray(order.items) && (
        <details className="trk-items">
          <summary>Itens do pedido ({money(order.total)})</summary>
          <ul>
            {order.items.map((it, k) => (
              <li key={k}>{it.qty}x {it.name}{it.note ? ` (${it.note})` : ""}</li>
            ))}
          </ul>
        </details>
      )}

      {chave && (
        <div className="trk-key">
          <p>
            Para acompanhar em outro aparelho, informe o pedido <b>#{order.code}</b> e a chave{" "}
            <b className="mono">{formatarChave(chave)}</b>.
          </p>
          <button className="cta ghost" onClick={copiar}>{copiado ? "Link copiado" : "Copiar link de acompanhamento"}</button>
          <p className="hint">Quem tiver o link ou a chave vê este pedido. Compartilhe só com quem você confia.</p>
        </div>
      )}

      {finalizado && onForget && (
        <button className="link plain" onClick={() => onForget(token)}>Parar de acompanhar este pedido</button>
      )}
    </div>
  );
}
