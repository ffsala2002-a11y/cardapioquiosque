-- Rode este arquivo no Supabase: SQL Editor > New query > Run

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  position int not null default 0
);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete set null,
  name text not null,
  description text,
  price numeric(10,2) not null check (price >= 0),
  image_url text,
  active boolean not null default true,
  featured boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  customer_name text not null,
  place text not null,
  kind text not null default 'Mesa',
  payment text not null default 'Pix',
  notes text,
  total numeric(10,2) not null,
  items jsonb not null,
  status text not null default 'novo',
  created_at timestamptz not null default now()
);

alter table categories enable row level security;
alter table items enable row level security;
alter table orders enable row level security;

-- Cardápio: qualquer pessoa lê; só admin (logado) escreve
create policy "categorias: leitura publica" on categories for select using (true);
create policy "categorias: admin escreve" on categories for all to authenticated using (true) with check (true);
create policy "itens: leitura publica" on items for select using (true);
create policy "itens: admin escreve" on items for all to authenticated using (true) with check (true);

-- Pedidos: cliente (anon) só cria; admin lê e atualiza
create policy "pedidos: cliente cria" on orders for insert to anon, authenticated
  with check (status = 'novo' and total >= 0 and char_length(customer_name) between 1 and 80);
create policy "pedidos: admin le" on orders for select to authenticated using (true);
create policy "pedidos: admin atualiza" on orders for update to authenticated using (true) with check (true);
create policy "pedidos: admin apaga" on orders for delete to authenticated using (true);

-- Pedidos novos aparecem em tempo real no admin
alter publication supabase_realtime add table orders;
