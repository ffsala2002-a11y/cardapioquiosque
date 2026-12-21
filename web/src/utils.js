export const money = (v) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const NOME = import.meta.env.VITE_NOME_QUIOSQUE || "Quiosque";
export const WHATSAPP = (import.meta.env.VITE_WHATSAPP || "").replace(/\D/g, "");
