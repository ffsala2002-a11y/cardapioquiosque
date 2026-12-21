import { useState } from "react";
import OrderTracker from "./OrderTracker";
import { buscarPorCodigo, salvarAcompanhado, removerAcompanhado } from "../tracking";

const ERROS = {
  invalid: "Confira o número do pedido e a chave (8 letras e números).",
  not_found: "Não encontramos um pedido com esses dados. Confira e tente de novo.",
  too_many: "Muitas tentativas para este pedido. Aguarde alguns minutos e tente de novo.",
  network: "Sem conexão com o servidor. Tente novamente.",
};

export default function TrackPanel({ lista, setLista, onClose }) {
  const [sel, setSel] = useState(lista[0]?.token || null);
  const [mostrarForm, setMostrarForm] = useState(lista.length === 0);
  const [code, setCode] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const atual = lista.find((t) => t.token === sel) || null;

  async function consultar(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await buscarPorCodigo(code, key);
    setBusy(false);
    if (r.error) return setErr(ERROS[r.error] || ERROS.network);
    const nova = salvarAcompanhado({ token: r.order.track_token, code: r.order.code, key: key.toUpperCase().replace(/[^A-Z0-9]/g, "") });
    setLista(nova);
    setSel(r.order.track_token);
    setMostrarForm(false);
    setCode(""); setKey("");
  }

  const esquecer = (token) => {
    const nova = removerAcompanhado(token);
    setLista(nova);
    setSel(nova[0]?.token || null);
    if (nova.length === 0) setMostrarForm(true);
  };

  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Acompanhar pedido">
        <div className="drawer-head">
          <h2>Meus pedidos</h2>
          <button className="x" onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        {lista.length > 1 && (
          <div className="chips tabs" role="tablist">
            {lista.map((t) => (
              <button
                key={t.token}
                role="tab"
                aria-selected={t.token === sel && !mostrarForm}
                className={"chip" + (t.token === sel && !mostrarForm ? " on" : "")}
                onClick={() => { setSel(t.token); setMostrarForm(false); }}
              >
                {t.code ? `#${t.code}` : "Pedido"}
              </button>
            ))}
          </div>
        )}

        {!mostrarForm && atual && (
          <OrderTracker
            key={atual.token}
            token={atual.token}
            chave={atual.key}
            onForget={esquecer}
            onNotFound={esquecer}
          />
        )}

        {mostrarForm ? (
          <form onSubmit={consultar}>
            <h3 className="sec">Acompanhar um pedido</h3>
            <p className="hint">Informe o número do pedido e a chave de acompanhamento que apareceram quando você o enviou.</p>
            <label>Número do pedido
              <input className="f" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex.: 482" />
            </label>
            <label>Chave de acompanhamento
              <input className="f mono" autoComplete="off" autoCapitalize="characters" spellCheck="false" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Ex.: K7M2-9QXA" />
            </label>
            {err && <p className="error" role="alert">{err}</p>}
            <button className="cta" disabled={busy || !code.trim() || !key.trim()}>{busy ? "Buscando…" : "Ver andamento"}</button>
            {lista.length > 0 && <button type="button" className="link plain" onClick={() => setMostrarForm(false)}>Voltar aos meus pedidos</button>}
          </form>
        ) : (
          <button className="cta ghost" onClick={() => { setMostrarForm(true); setErr(""); }}>Acompanhar outro pedido</button>
        )}
      </aside>
    </div>
  );
}
