import { useState } from "react";
import { supabase } from "./supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setBusy(true); setErro("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setBusy(false);
    if (error) setErro("E-mail ou senha incorretos.");
  }

  return (
    <form className="login" onSubmit={entrar}>
      <h1>Admin do cardápio</h1>
      <label>E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required autoComplete="current-password" /></label>
      {erro && <p className="error" role="alert">{erro}</p>}
      <button className="btn" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
