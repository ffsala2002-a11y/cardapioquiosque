
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// CORS
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Resposta JSON
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
    },
  });

// UID autorizado
const ADMIN_UID = "6329a80a-bc74-4a59-9c1a-cee9325b4013";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405);
  }

  try {
    // Verificar variáveis do Supabase
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !supabaseKey) {
      console.error("Configuração Supabase ausente.");
      return json({ error: "Configuração do Supabase incompleta." }, 500);
    }

    // Verificar autenticação
    const authorization = req.headers.get("Authorization");

    if (!authorization) {
      return json({ error: "Token de autenticação ausente." }, 401);
    }

    const sb = createClient(supabaseUrl, supabaseKey, {
      global: {
        headers: { Authorization: authorization },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await sb.auth.getUser();

    if (authError || !user) {
      console.error("Erro de autenticação:", authError?.message);
      return json({ error: "Não autorizado. Faça login novamente." }, 401);
    }

    // Verificar administrador
    if (user.id !== ADMIN_UID) {
      return json(
        { error: "Acesso permitido somente ao administrador." },
        403
      );
    }

    // Receber imagem
    const body = await req.json();

    const {
      filename = "foto",
      contentType,
      contentBase64,
    } = body;

    if (!contentBase64 || !contentType) {
      return json({ error: "Imagem ou formato não informado." }, 400);
    }

    // Validar formato
    const extensions: Record<string, string> = {
      "image/webp": "webp",
      "image/jpeg": "jpg",
      "image/png": "png",
    };

    const ext = extensions[contentType];

    if (!ext) {
      return json(
        { error: "Formato inválido. Use JPG, PNG ou WebP." },
        400
      );
    }

    // Validar tamanho
    if (
      typeof contentBase64 !== "string" ||
      contentBase64.length > 2_000_000
    ) {
      return json(
        { error: "Imagem muito grande. Limite aproximado de 1,5 MB." },
        400
      );
    }

    // Secrets do GitHub
    const owner = Deno.env.get("GITHUB_OWNER");
    const repo = Deno.env.get("GITHUB_REPO");
    const token = Deno.env.get("GITHUB_TOKEN");
    const branch = Deno.env.get("GITHUB_BRANCH") || "main";

    if (!owner || !repo || !token) {
      console.error("Secrets do GitHub incompletos.");

      return json(
        { error: "Configuração do GitHub incompleta." },
        500
      );
    }

    // Preparar nome do arquivo
    const slug =
      String(filename)
        .replace(/\.[^.]+$/, "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\w]+/g, "-")
        .toLowerCase()
        .slice(0, 40) || "foto";

    const path = `cardapio/${Date.now()}-${slug}.${ext}`;

    // Enviar para GitHub
    const githubResponse = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${path}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
          "User-Agent": "cardapio-quiosque",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: JSON.stringify({
          message: `Imagem do cardápio: ${slug}`,
          content: contentBase64,
          branch,
        }),
      }
    );

    // Diagnóstico de erro do GitHub
    if (!githubResponse.ok) {
      const detail = await githubResponse.text();

      console.error("ERRO GITHUB:", {
        status: githubResponse.status,
        detail,
      });

      return json(
        {
          error: "GitHub recusou o envio.",
          github_status: githubResponse.status,
          detail,
        },
        502
      );
    }

    // Sucesso
    const imageUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;

    console.log("Imagem enviada com sucesso:", path);

    return json({
      success: true,
      url: imageUrl,
      path,
    });

  } catch (error) {
    console.error("ERRO NA EDGE FUNCTION:", error);

    return json(
      {
        error: "Erro interno ao processar imagem.",
        detail:
          error instanceof Error ? error.message : String(error),
      },
      500
    );
  }
});
