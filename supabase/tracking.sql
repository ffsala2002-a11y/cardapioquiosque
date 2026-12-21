-- ACOMPANHAMENTO DE PEDIDOS PELO CLIENTE
-- Rode UMA vez: Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema (é idempotente).
-- NÃO remove nem altera nenhuma política existente de categories, items ou orders.
--
-- Como funciona (resumo):
--  * Cada pedido novo ganha um token secreto longo (128 bits) e uma chave curta (8 caracteres).
--  * O cliente (anon) continua SEM poder ler a tabela orders. Ele só consegue
--    consultar UM pedido por meio de funções que exigem o segredo do pedido.
--  * Quando o admin muda o status, um gatilho envia um aviso (Realtime Broadcast)
--    para um canal PRIVADO cujo nome contém o token. Só quem conhece o token
--    consegue entrar nesse canal (política RLS em realtime.messages).

-- 1) Novas colunas em orders (todas opcionais, pedidos antigos continuam válidos)
alter table public.orders add column if not exists track_token text;
alter table public.orders add column if not exists track_key text;
alter table public.orders add column if not exists status_changed_at timestamptz not null default now();

create unique index if not exists orders_track_token_key on public.orders (track_token);
create index if not exists orders_code_idx on public.orders (code);

-- 2) Esquema privado (não exposto pela API REST) para apoio e controle de tentativas
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create table if not exists private.order_lookup_failures (
  code text not null,
  at timestamptz not null default now()
);
create index if not exists order_lookup_failures_idx on private.order_lookup_failures (code, at);
alter table private.order_lookup_failures enable row level security; -- sem políticas: ninguém lê pela API

-- 3) Gatilho de preparação: valida/gera os segredos e marca a hora da mudança de status
create or replace function private.orders_prepare()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- o front envia os segredos; se faltar (front antigo), o servidor gera
    if new.track_token is null or new.track_token !~ '^[a-f0-9]{32}$' then
      new.track_token := replace(gen_random_uuid()::text, '-', '');
    end if;
    if new.track_key is not null then
      new.track_key := upper(new.track_key);
      if new.track_key !~ '^[A-HJKMNP-Z2-9]{8}$' then
        new.track_key := null;
      end if;
    end if;
    new.status_changed_at := now();
  elsif tg_op = 'UPDATE' then
    -- ninguém troca os segredos depois de criados
    new.track_token := old.track_token;
    new.track_key := old.track_key;
    if new.status is distinct from old.status then
      new.status_changed_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_prepare on public.orders;
create trigger orders_prepare
  before insert or update on public.orders
  for each row execute function private.orders_prepare();

-- 4) Gatilho de aviso em tempo real quando o status muda
create or replace function private.orders_broadcast_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.track_token is not null then
    begin
      perform realtime.send(
        jsonb_build_object('status', new.status, 'status_changed_at', new.status_changed_at),
        'status',
        'order:' || new.track_token,
        true  -- canal privado
      );
    exception when others then
      null; -- um problema no aviso nunca pode impedir o admin de salvar o status
    end;
  end if;
  return null;
end;
$$;

drop trigger if exists orders_broadcast_status on public.orders;
create trigger orders_broadcast_status
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function private.orders_broadcast_status();

-- 5) Autorização do canal privado: só entra quem sabe o token do pedido
create or replace function private.can_listen_order(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_topic like 'order:%'
     and exists (select 1 from public.orders o where o.track_token = substr(p_topic, 7));
$$;
revoke all on function private.can_listen_order(text) from public;
grant execute on function private.can_listen_order(text) to anon, authenticated;

drop policy if exists "acompanhamento: ouvir o proprio pedido" on realtime.messages;
create policy "acompanhamento: ouvir o proprio pedido"
  on realtime.messages for select
  to anon, authenticated
  using (realtime.messages.extension = 'broadcast' and private.can_listen_order(realtime.topic()));

-- 6) Consultas seguras de UM pedido (o que o cliente pode ver)
create or replace function private.order_view(o public.orders)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code,
    'customer_name', o.customer_name,
    'kind', o.kind,
    'place', o.place,
    'total', o.total,
    'items', o.items,
    'status', o.status,
    'created_at', o.created_at,
    'status_changed_at', o.status_changed_at,
    'track_token', o.track_token
  );
$$;

-- 6a) por token (link / aparelho que fez o pedido). Token de 128 bits: não dá para adivinhar.
create or replace function public.track_order_by_token(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare o public.orders;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{32}$' then
    return null;
  end if;
  select * into o from public.orders where track_token = p_token;
  if not found then return null; end if;
  return private.order_view(o);
end;
$$;

-- 6b) por número do pedido + chave de acompanhamento (outro aparelho), com limite de tentativas
create or replace function public.track_order(p_code text, p_key text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_code text := btrim(coalesce(p_code, ''), ' #');
  v_key text := upper(regexp_replace(coalesce(p_key, ''), '[^A-Za-z0-9]', '', 'g'));
  v_fails int;
begin
  if v_code = '' or char_length(v_code) > 12 or v_key !~ '^[A-HJKMNP-Z2-9]{8}$' then
    return jsonb_build_object('error', 'invalid');
  end if;

  select count(*) into v_fails from private.order_lookup_failures
   where code = v_code and at > now() - interval '10 minutes';
  if v_fails >= 8 then
    return jsonb_build_object('error', 'too_many');
  end if;

  select * into o from public.orders
   where code = v_code and track_key = v_key
   order by created_at desc limit 1;

  if not found then
    delete from private.order_lookup_failures where at < now() - interval '1 hour';
    insert into private.order_lookup_failures (code) values (v_code);
    return jsonb_build_object('error', 'not_found');
  end if;

  return private.order_view(o);
end;
$$;

revoke all on function public.track_order_by_token(text) from public;
revoke all on function public.track_order(text, text) from public;
grant execute on function public.track_order_by_token(text) to anon, authenticated;
grant execute on function public.track_order(text, text) to anon, authenticated;

-- 7) Atualiza o cache da API
notify pgrst, 'reload schema';
