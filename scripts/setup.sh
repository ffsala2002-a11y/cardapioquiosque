#!/usr/bin/env bash
# Prepara o projeto no Linux: cria os .env (se faltarem) e instala as dependências.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v node >/dev/null || { echo "Node.js não encontrado. Instale o Node 18+ (recomendado 20)."; exit 1; }

for app in web admin; do
  echo "==> $app"
  [ -f "$app/.env" ] || { cp "$app/.env.example" "$app/.env"; echo "   criado $app/.env (preencha URL e chave anon do Supabase)"; }
  (cd "$app" && npm install)
done

echo
echo "Pronto. Preencha web/.env e admin/.env, depois:"
echo "  cd web   && npm run dev   # http://localhost:5173"
echo "  cd admin && npm run dev   # http://localhost:5174"
