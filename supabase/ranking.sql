-- =====================================================================
-- ESCOLA BE SMART · Ranking dos comerciais
-- Rode uma vez no Supabase: SQL Editor > New query > colar > Run.
-- Pode rodar de novo sem problema (não apaga nada que já exista).
-- =====================================================================

-- Quem é admin da Escola
create or replace function public.ranking_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Vínculo entre o usuário da Escola e o nome dele no ranking
create table if not exists public.ranking_vinculos (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  nome text not null,
  papel text not null default 'comercial' check (papel in ('comercial', 'lider')),
  criado_em timestamptz not null default now()
);

-- Quem pode ver o ranking: admin ou quem tem vínculo
create or replace function public.ranking_tem_acesso() returns boolean
language sql stable security definer set search_path = public as $$
  select public.ranking_is_admin() or exists (select 1 from public.ranking_vinculos where profile_id = auth.uid());
$$;

-- Regras (critérios, tabela, horário, ocultos)
create table if not exists public.ranking_config (
  id int primary key default 1 check (id = 1),
  horarios text[] not null default '{14:00}',
  minimos jsonb not null default '{}',
  tabela jsonb not null default '{}',
  ocultos text[] not null default '{}',
  atualizado_em timestamptz not null default now()
);
insert into public.ranking_config (id) values (1) on conflict (id) do nothing;

-- Link da planilha (só a administração vê)
create table if not exists public.ranking_fonte (
  id int primary key default 1 check (id = 1),
  planilha_url text,
  ultima_busca jsonb
);
insert into public.ranking_fonte (id) values (1) on conflict (id) do nothing;

-- Base publicada do mês
create table if not exists public.ranking_base (
  id int primary key default 1 check (id = 1),
  mes text, ano text,
  comerciais jsonb not null default '[]',
  fonte text,
  atualizado_em timestamptz not null default now()
);

alter table public.ranking_vinculos enable row level security;
alter table public.ranking_config enable row level security;
alter table public.ranking_fonte enable row level security;
alter table public.ranking_base enable row level security;

drop policy if exists rk_vinc_ler on public.ranking_vinculos;
create policy rk_vinc_ler on public.ranking_vinculos for select using (profile_id = auth.uid() or public.ranking_is_admin());
drop policy if exists rk_vinc_admin on public.ranking_vinculos;
create policy rk_vinc_admin on public.ranking_vinculos for all using (public.ranking_is_admin()) with check (public.ranking_is_admin());

drop policy if exists rk_cfg_ler on public.ranking_config;
create policy rk_cfg_ler on public.ranking_config for select using (public.ranking_tem_acesso());
drop policy if exists rk_cfg_admin on public.ranking_config;
create policy rk_cfg_admin on public.ranking_config for all using (public.ranking_is_admin()) with check (public.ranking_is_admin());

drop policy if exists rk_fonte_admin on public.ranking_fonte;
create policy rk_fonte_admin on public.ranking_fonte for all using (public.ranking_is_admin()) with check (public.ranking_is_admin());

drop policy if exists rk_base_ler on public.ranking_base;
create policy rk_base_ler on public.ranking_base for select using (public.ranking_tem_acesso());
drop policy if exists rk_base_admin on public.ranking_base;
create policy rk_base_admin on public.ranking_base for all using (public.ranking_is_admin()) with check (public.ranking_is_admin());

grant select, insert, update, delete on public.ranking_vinculos, public.ranking_config, public.ranking_fonte, public.ranking_base to authenticated;
grant execute on function public.ranking_is_admin(), public.ranking_tem_acesso() to authenticated;
