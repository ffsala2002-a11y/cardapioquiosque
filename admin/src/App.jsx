import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import Login from "./Login";
import Items from "./Items";
import Categories from "./Categories";
import Orders from "./Orders";

const ABAS = [["itens", "Itens"], ["categorias", "Categorias"], ["pedidos", "Pedidos"]];

export default function App() {
  const [session, setSession] = useState(undefined);
  const [aba, setAba] = useState("itens");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <p className="muted center">Carregando…</p>;
  if (!session) return <Login />;

  return (
    <>
      <header className="top">
        <strong>Admin do cardápio</strong>
        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>
      <nav className="tabs">
        {ABAS.map(([k, n]) => <button key={k} className={aba === k ? "on" : ""} onClick={() => setAba(k)}>{n}</button>)}
      </nav>
      <main className="page">
        {aba === "itens" && <Items />}
        {aba === "categorias" && <Categories />}
        {aba === "pedidos" && <Orders />}
      </main>
    </>
  );
}
