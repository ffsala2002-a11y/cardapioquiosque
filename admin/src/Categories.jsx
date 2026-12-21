import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export default function Categories() {
  const [list, setList] = useState([]);
  const [nome, setNome] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const { data } = await supabase.from("categories").select("*").order("position").order("name");
    setList(data || []);
  };
  useEffect(() => { load(); }, []);

  async function add(e) {
    e.preventDefault();
    if (!nome.trim()) return;
    const { error } = await supabase.from("categories").insert({ name: nome.trim(), position: list.length });
    if (error) return setMsg(error.message);
    setNome(""); setMsg(""); load();
  }
  async function rename(c) {
    const novo = prompt("Novo nome da categoria", c.name);
    if (!novo || novo.trim() === c.name) return;
    await supabase.from("categories").update({ name: novo.trim() }).eq("id", c.id);
    load();
  }
  async function move(c, dir) {
    const i = list.findIndex((x) => x.id === c.id);
    const o = list[i + dir];
    if (!o) return;
    await Promise.all([
      supabase.from("categories").update({ position: i + dir }).eq("id", c.id),
      supabase.from("categories").update({ position: i }).eq("id", o.id),
    ]);
    load();
  }
  async function remove(c) {
    if (!confirm(`Excluir “${c.name}”? Os itens ficam em “Outros”.`)) return;
    await supabase.from("categories").delete().eq("id", c.id);
    load();
  }

  return (
    <section>
      <h2>Categorias</h2>
      <form className="row" onSubmit={add}>
        <input className="f" placeholder="Nova categoria (ex.: Porções)" value={nome} onChange={(e) => setNome(e.target.value)} />
        <button className="btn">Adicionar</button>
      </form>
      {msg && <p className="error">{msg}</p>}
      {list.length === 0 && <p className="muted">Nenhuma categoria. Crie a primeira acima.</p>}
      {list.map((c, i) => (
        <div className="box row" key={c.id}>
          <b>{c.name}</b>
          <span className="actions">
            <button className="btn ghost" disabled={i === 0} onClick={() => move(c, -1)} aria-label="Subir">↑</button>
            <button className="btn ghost" disabled={i === list.length - 1} onClick={() => move(c, 1)} aria-label="Descer">↓</button>
            <button className="btn ghost" onClick={() => rename(c)}>Renomear</button>
            <button className="btn danger" onClick={() => remove(c)}>Excluir</button>
          </span>
        </div>
      ))}
    </section>
  );
}
