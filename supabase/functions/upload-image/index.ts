// Recebe a imagem do Admin (só usuário logado) e grava no GitHub.
// O token do GitHub fica APENAS aqui, como secret. Nunca no front.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Não autorizado. Faça login no admin." }, 401);

    const { filename = "foto", contentType, contentBase64 } = await req.json();
    const ext = ({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" } as Record<string, string>)[contentType];
    if (!ext || !contentBase64) return json({ error: "Envie imagem JPG, PNG ou WebP." }, 400);
    if (contentBase64.length > 2_000_000) return json({ error: "Imagem muito grande (máx. ~1,5 MB)." }, 400);

    const owner = Deno.env.get("GITHUB_OWNER")!;
    const repo = Deno.env.get("GITHUB_REPO")!;
    const branch = Deno.env.get("GITHUB_BRANCH") ?? "main";
    const slug = filename.replace(/\.[^.]+$/, "").normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase().slice(0, 40) || "foto";
    const path = `cardapio/${Date.now()}-${slug}.${ext}`;

    const gh = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "cardapio-quiosque",
      },
      body: JSON.stringify({ message: `Imagem do cardápio: ${slug}`, content: contentBase64, branch }),
    });
    if (!gh.ok) return json({ error: "GitHub recusou o envio.", detail: await gh.text() }, 502);

    return json({ url: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`, path });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
