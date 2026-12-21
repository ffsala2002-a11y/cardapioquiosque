# Cardápio de Quiosque — React + Supabase + GitHub (imagens)

Dois projetos **separados** (cada um com seu deploy e sua URL):

- `web/`   → site do cliente (público)
- `admin/` → painel do administrador (login obrigatório)
- `supabase/` → banco (SQL) e função que envia imagens ao GitHub

## 0. Linux + VS Code
```bash
chmod +x scripts/setup.sh   # só se o unzip não preservar a permissão
./scripts/setup.sh          # cria web/.env e admin/.env e roda npm install
code .                      # Terminal > Run Task: "web: dev" e "admin: dev"
```
Requer Node 18+ (`.nvmrc` indica o 20). Os arquivos usam quebra de linha LF.

## 1. Supabase (banco e login)
1. Crie um projeto em https://supabase.com.
2. SQL Editor → cole `supabase/schema.sql` → Run.
3. Authentication → Users → Add user (seu e-mail e senha). Esse é o admin.
4. Authentication → Sign In / Providers → desative "Allow new users to sign up".
5. Project Settings → API: copie `Project URL` e a chave `anon public`.

### 1.1 Acompanhamento de pedidos (cliente)
1. SQL Editor → New query → cole `supabase/tracking.sql` → Run (rode ANTES de publicar o novo `web/`).
2. Realtime já vem ativo; o aviso de status usa canal privado protegido por RLS (nada a configurar).
3. O cliente acompanha pelo botão 🧾 do cardápio, pelo link `?pedido=...` ou por número + chave.

## 2. GitHub (onde ficam as fotos)
1. Crie um repositório público (ex.: `cardapio-imagens`) com ao menos um arquivo (README).
2. Settings (da sua conta) → Developer settings → Fine-grained tokens → Generate:
   - Repository access: somente `cardapio-imagens`
   - Permissions → Contents: Read and write
3. Guarde o token. Ele NUNCA vai para o front.

## 3. Função de upload (Supabase Edge Function)
```bash
npm i -g supabase
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase secrets set GITHUB_TOKEN=ghp_xxx GITHUB_OWNER=seu-usuario GITHUB_REPO=cardapio-imagens GITHUB_BRANCH=main
supabase functions deploy upload-image
```

## 4. Rodar local
```bash
cd web   && cp .env.example .env && npm install && npm run dev     # http://localhost:5173
cd admin && cp .env.example .env && npm install && npm run dev     # http://localhost:5174
```
Preencha os `.env` com a URL e a chave anon do passo 1.

## 5. Usar
1. Admin → Categorias: crie Porções, Bebidas etc.
2. Admin → Itens: Novo item → escolha a foto (sobe para o GitHub) → Salvar.
3. Abra o site do cliente: os itens aparecem. Pedidos caem em Admin → Pedidos em tempo real.

## 6. Publicar (Vercel ou Netlify, um projeto para cada pasta)
- Root directory: `web` e depois `admin`; build `npm run build`; output `dist`.
- Em cada projeto, cadastre as variáveis do `.env.example`.
- Coloque o domínio do admin só com você (ex.: admin.seuquiosque.com).

## Segurança (resumo)
- A chave `anon` é pública por natureza; quem protege os dados são as políticas RLS do `schema.sql`.
- Cliente só lê o cardápio e cria pedidos. Só usuário logado altera itens e vê pedidos.
- O token do GitHub vive apenas como secret da Edge Function.
- Acompanhamento: o cliente NÃO lê a tabela `orders`. Ele só consulta um pedido por vez via funções
  (`track_order_by_token`, `track_order`) que exigem um segredo do pedido, e escuta um canal Realtime privado
  cujo nome contém esse segredo. Nenhuma chave secreta vai para o front.
