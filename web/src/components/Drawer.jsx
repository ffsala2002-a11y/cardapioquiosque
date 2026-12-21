import { useState } from "react";
import { supabase } from "../supabase";
import { money, WHATSAPP } from "../utils";
import OrderTracker from "./OrderTracker";
import { gerarToken, gerarChave, salvarAcompanhado } from "../tracking";

const TIPOS = ["Mesa", "Guarda-sol", "Retirar no balcão"];
const PGTOS = ["Pix", "Cartão", "Dinheiro"];

export default function Drawer({ nome, lines, total, onClose, setCart, clearCart, onTracked }) {
  const [f, setF] = useState({ nome: "", local: "", tipo: TIPOS[0], pgto: PGTOS[0], obs: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const upd = (id, p) => setCart((c) => ({ ...c, [id]: { ...c[id], ...p } }));
  const del = (id) => setCart((c) => { const n = { ...c }; delete n[id]; return n; });
  const pronto = lines.length > 0 && f.nome.trim() && f.local.trim();

  const resumo = (code) =>
    `*Pedido #${code} — ${nome}*\n${f.tipo}: ${f.local}\nCliente: ${f.nome}\n\n` +
    lines.map((l) => `${l.qty}x ${l.item.name}${l.note ? ` (${l.note})` : ""} — ${money(l.qty * l.item.price)}`).join("\n") +
    `\n\n*Total: ${money(total)}*\nPagamento: ${f.pgto}${f.obs ? `\nObs: ${f.obs}` : ""}`;

  async function finalizar() {
    setBusy(true); setErr("");
    const code = String(Math.floor(100 + Math.random() * 900));
    const token = gerarToken();
    const key = gerarChave();
    const itens = lines.map((l) => ({ id: l.item.id, name: l.item.name, qty: l.qty, price: l.item.price, note: l.note || "" }));
    const base = {
      code,
      customer_name: f.nome.trim(),
      place: f.local.trim(),
      kind: f.tipo,
      payment: f.pgto,
      notes: f.obs || null,
      total,
      items: itens,
    };
    let trackable = true;
    let { error } = await supabase.from("orders").insert({ ...base, track_token: token, track_key: key });
    if (error && /track_|column|schema cache/i.test(error.message || "")) {
      // Banco ainda sem o SQL de acompanhamento: o pedido continua funcionando, só sem acompanhamento.
      console.warn("Acompanhamento indisponível: rode supabase/tracking.sql no Supabase.", error.message);
      trackable = false;
      ({ error } = await supabase.from("orders").insert(base));
    }
    setBusy(false);
    if (error) return setErr("Não foi possível enviar o pedido. Tente de novo.");

    const agora = new Date().toISOString();
    if (trackable) onTracked && onTracked(salvarAcompanhado({ token, code, key }));
    setDone({
      code,
      text: resumo(code),
      trackable,
      token,
      key,
      initial: {
        code, customer_name: base.customer_name, kind: base.kind, place: base.place, total,
        items: itens, status: "novo", created_at: agora, status_changed_at: agora, track_token: token,
      },
    });
  }

  const wa = done && WHATSAPP ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(done.text)}` : null;

  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h2>{done ? "Pedido enviado" : "Meu pedido"}</h2>
          <button className="x" onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        {done ? (
          <>
            {done.trackable ? (
              <OrderTracker token={done.token} chave={done.key} initial={done.initial} compact />
            ) : (
              <p>Sua senha: <b className="code">#{done.code}</b></p>
            )}
            <details className="trk-items">
              <summary>Resumo do pedido</summary>
              <pre className="sum">{done.text}</pre>
            </details>
            {wa && <a className="cta green" href={wa} target="_blank" rel="noopener noreferrer">Enviar também pelo WhatsApp</a>}
            <button className="cta" onClick={() => { clearCart(); onClose(); }}>Novo pedido</button>
          </>
        ) : lines.length === 0 ? (
          <p className="empty">Seu pedido está vazio. Toque em “Adicionar” nos itens do cardápio.</p>
        ) : (
          <>
            {lines.map((l) => (
              <div className="line" key={l.item.id}>
                <div className="row"><b>{l.item.name}</b><span>{money(l.qty * l.item.price)}</span></div>
                <div className="row">
                  <div className="qty">
                    <button onClick={() => (l.qty > 1 ? upd(l.item.id, { qty: l.qty - 1 }) : del(l.item.id))}>−</button>
                    <b>{l.qty}</b>
                    <button onClick={() => upd(l.item.id, { qty: l.qty + 1 })}>+</button>
                  </div>
                  <button className="link" onClick={() => del(l.item.id)}>Remover</button>
                </div>
                <input className="f" placeholder="Observação (ex.: sem gelo)" value={l.note || ""} onChange={(e) => upd(l.item.id, { note: e.target.value })} />
              </div>
            ))}

            <h3 className="sec">Configurações do pedido</h3>
            <label>Seu nome<input className="f" value={f.nome} onChange={set("nome")} /></label>
            <label>Onde você está?
              <select className="f" value={f.tipo} onChange={set("tipo")}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
            <label>{f.tipo === "Retirar no balcão" ? "Telefone ou referência" : "Número ou referência"}
              <input className="f" value={f.local} onChange={set("local")} placeholder="Ex.: 7" />
            </label>
            <label>Forma de pagamento
              <select className="f" value={f.pgto} onChange={set("pgto")}>{PGTOS.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
            <label>Observações gerais<textarea className="f" rows="2" value={f.obs} onChange={set("obs")} /></label>

            <div className="row total"><span>Total</span><b>{money(total)}</b></div>
            {err && <p className="error" role="alert">{err}</p>}
            <button className="cta green" disabled={!pronto || busy} onClick={finalizar}>
              {busy ? "Enviando…" : "Enviar pedido"}
            </button>
            {!pronto && <p className="hint">Informe seu nome e onde você está para enviar.</p>}
          </>
        )}
      </aside>
    </div>
  );
}
