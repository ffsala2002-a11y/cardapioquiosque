import { supabase } from "./supabase";

// ---------- Status (os mesmos valores do select do Admin) ----------
export const ETAPAS = [
  { id: "novo", label: "Novo" },
  { id: "preparando", label: "Preparando" },
  { id: "pronto", label: "Pronto" },
  { id: "entregue", label: "Entregue" },
];

export const MENSAGENS = {
  novo: { titulo: "Recebemos seu pedido", detalhe: "Aguarde: o quiosque vai começar o preparo em instantes." },
  preparando: { titulo: "Seu pedido está sendo preparado", detalhe: "Assim que ficar pronto, este aviso muda sozinho." },
  pronto: { titulo: "Seu pedido está pronto", detalhe: null }, // detalhe depende do tipo (ver mensagemDe)
  entregue: { titulo: "Pedido entregue", detalhe: "Bom proveito! Obrigado pela preferência." },
  cancelado: { titulo: "Pedido cancelado", detalhe: "Seu pedido foi cancelado. Se tiver dúvidas, fale com o atendimento do quiosque." },
};

export function mensagemDe(order) {
  const base = MENSAGENS[order.status] || { titulo: `Status: ${order.status}`, detalhe: null };
  if (order.status === "pronto") {
    return {
      titulo: base.titulo,
      detalhe: order.kind === "Retirar no balcão" ? "Pode retirar no balcão." : "Já vamos levar até você.",
    };
  }
  return base;
}

// ---------- Segredos gerados no aparelho do cliente ----------
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem I, L, O, 0 e 1 (evita confusão ao digitar)

const bytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export const gerarToken = () => Array.from(bytes(16), (b) => b.toString(16).padStart(2, "0")).join("");

export function gerarChave() {
  let out = "";
  while (out.length < 8) {
    for (const b of bytes(16)) {
      if (b < 248 && out.length < 8) out += ALFABETO[b % 31]; // 248 = 31 * 8 (sem viés)
    }
  }
  return out;
}

export const formatarChave = (k) => (k && k.length === 8 ? `${k.slice(0, 4)}-${k.slice(4)}` : k || "");
export const tokenValido = (t) => typeof t === "string" && /^[a-f0-9]{32}$/.test(t);

// ---------- Pedidos acompanhados neste aparelho ----------
const LS = "tracked-orders";
const MAX = 5;
const VALIDADE_MS = 24 * 60 * 60 * 1000;

export function lerAcompanhados() {
  try {
    const lista = JSON.parse(localStorage.getItem(LS)) || [];
    return lista.filter((t) => tokenValido(t.token) && Date.now() - t.savedAt < VALIDADE_MS);
  } catch {
    return [];
  }
}

function gravar(lista) {
  try { localStorage.setItem(LS, JSON.stringify(lista.slice(0, MAX))); } catch { /* armazenamento indisponível */ }
}

export function salvarAcompanhado({ token, code, key }) {
  const resto = lerAcompanhados().filter((t) => t.token !== token);
  const antigo = lerAcompanhados().find((t) => t.token === token);
  const novo = { token, code, key: key || antigo?.key || "", savedAt: antigo?.savedAt || Date.now() };
  const lista = [novo, ...resto];
  gravar(lista);
  return lista.slice(0, MAX);
}

export function removerAcompanhado(token) {
  const lista = lerAcompanhados().filter((t) => t.token !== token);
  gravar(lista);
  return lista;
}

// ---------- Consultas (funções seguras no Supabase; a tabela orders não é pública) ----------
export async function buscarPorToken(token) {
  const { data, error } = await supabase.rpc("track_order_by_token", { p_token: token });
  if (error) return { error: "network" };
  if (!data) return { error: "not_found" };
  return { order: data };
}

export async function buscarPorCodigo(code, key) {
  const { data, error } = await supabase.rpc("track_order", { p_code: code, p_key: key });
  if (error) return { error: "network" };
  if (data?.error) return { error: data.error };
  return { order: data };
}

// ---------- Tempo real (Broadcast em canal privado, protegido por RLS) ----------
export function escutarPedido(token, { onStatus, onLive }) {
  let canal = null;
  let cancelado = false;

  (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      await supabase.realtime.setAuth(data.session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY);
    } catch { /* segue com a chave anon */ }
    if (cancelado) return;
    canal = supabase
      .channel(`order:${token}`, { config: { private: true } })
      .on("broadcast", { event: "status" }, ({ payload }) => payload && onStatus(payload))
      .subscribe((estado) => onLive(estado === "SUBSCRIBED"));
  })();

  return () => {
    cancelado = true;
    if (canal) supabase.removeChannel(canal);
  };
}

export const dataHora = (iso) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const hora = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
