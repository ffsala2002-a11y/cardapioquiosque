import { useEffect, useState } from "react";
import { supabase, money } from "./supabase";
import { uploadImage } from "./upload";

const vazio = { name: "", description: "", price: "", category_id: "", image_url: "", active: true, featured: false };

export default function Items() {
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState(null);

  const load = async () => {
    const [i, c] = await Promise.all([
      supabase.from("items").select("*").order("name"),
      supabase.from("categories").select("*").order("position"),
    ]);
    setItems(i.data || []); setCats(c.data || []);
  };
  useEffect(() => { load(); }, []);

  const catNome = (id) => cats.find((c) => c.id === id)?.name || "Outros";

  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true); setMsg("Enviando imagem…");
    try {
      const url = await uploadImage(file);
      setF((x) => ({ ...x, image_url: url }));
      setMsg("Imagem enviada. Agora clique em Salvar item.");
    } catch (err) {
      setMsg("Erro no envio: " + err.message);
    }
    setBusy(false);
    e.target.value = "";
  }

  async function save(e) {
    e.preventDefault();
    const price = parseFloat(String(f.price).replace(",", "."));
    if (!f.name.trim() || isNaN(price)) return setMsg("Informe o nome e um preço válido.");
    const row = {
      name: f.name.trim(), description: f.description || null, price,
      category_id: f.category_id || null, image_url: f.image_url || null,
      active: f.active, featured: f.featured,
    };
    const { error } = f.id
      ? await supabase.from("items").update(row).eq("id", f.id)
      : await supabase.from("items").insert(row);
    if (error) return setMsg(error.message);
    setF(null); setMsg("Item salvo."); load();
  }

  const toggle = async (i) => { await supabase.from("items").update({ active: !i.active }).eq("id", i.id); load(); };
  const remove = async (i) => { await supabase.from("items").delete().eq("id", i.id); setAsk(null); load(); };

  return (
    <section>
      <div className="row"><h2>Itens ({items.length})</h2>
        {!f && <button className="btn" onClick={() => { setF({ ...vazio }); setMsg(""); }}>Novo item</button>}
      </div>
      {msg && <p className="note" role="status">{msg}</p>}

      {f && (
        <form className="box" onSubmit={save}>
          <h3>{f.id ? "Editar item" : "Novo item"}</h3>
          <div className="photo">
            {f.image_url ? <img src={f.image_url} alt="Prévia" /> : <span>Sem foto</span>}
            <label className="btn ghost">
              {busy ? "Enviando…" : "Escolher foto"}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy} onChange={onFile} />
            </label>
            {f.image_url && <button type="button" className="btn ghost" onClick={() => setF({ ...f, image_url: "" })}>Tirar foto</button>}
          </div>
          <label>Nome<input className="f" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Descrição<input className="f" value={f.description || ""} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          <div className="two">
            <label>Preço (R$)<input className="f" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
            <label>Categoria
              <select className="f" value={f.category_id || ""} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
                <option value="">Outros</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Disponível para pedido</label>
          <label className="check"><input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} /> Marcar como “Mais pedido”</label>
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setF(null)}>Cancelar</button>
            <button className="btn" disabled={busy}>Salvar item</button>
          </div>
        </form>
      )}

      {items.length === 0 && !f && <p className="muted">Nenhum item ainda. Crie as categorias e cadastre o primeiro item.</p>}
      {items.map((i) => (
        <div className="box item" key={i.id}>
          <div className="th">{i.image_url ? <img src={i.image_url} alt="" /> : "🍽️"}</div>
          <div className="grow">
            <b>{i.name}</b> <span className="pill">{catNome(i.category_id)}</span>
            {!i.active && <span className="pill off">Oculto</span>}
            <div>{money(i.price)}</div>
            <div className="actions">
              <button className="btn ghost" onClick={() => { setF({ ...i, price: String(i.price).replace(".", ",") }); setMsg(""); window.scrollTo(0, 0); }}>Editar</button>
              <button className="btn ghost" onClick={() => toggle(i)}>{i.active ? "Ocultar" : "Disponibilizar"}</button>
              {ask === i.id
                ? <button className="btn danger" onClick={() => remove(i)}>Confirmar exclusão</button>
                : <button className="btn ghost" onClick={() => setAsk(i.id)}>Excluir</button>}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
