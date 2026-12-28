-- =====================================================================
-- ESCOLA BE SMART · Encontros, NPS, avisos, dúvidas, líderes e módulos com data
-- Rode uma vez no Supabase: SQL Editor > New query > colar > Run.
-- Só acrescenta. Não apaga nem altera dados que já existem. Pode rodar de novo.
-- Depende de public.ranking_is_admin() (supabase/ranking.sql).
-- =====================================================================
begin;

-- ---------- módulos com data de abertura ----------
alter table public.modules add column if not exists abre_em timestamptz;
alter table public.modules add column if not exists abre_apos_dias int check (abre_apos_dias between 0 and 365);

-- ---------- tabelas ----------
create table if not exists public.encontros (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) > 0),
  descricao text not null default '',
  inicio timestamptz not null,
  fim timestamptz not null,
  local text not null default '',
  link text not null default '' check (link = '' or link ~* '^https://'),
  especialista text not null default '',
  facilitador text not null default '',
  pesquisa boolean not null default true,
  cancelado boolean not null default false,
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);
-- O código do check-in fica separado para o aluno nunca conseguir ler
create table if not exists public.encontro_codigos (
  encontro_id uuid primary key references public.encontros(id) on delete cascade,
  codigo text not null
);
create table if not exists public.encontro_presencas (
  encontro_id uuid not null references public.encontros(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vai boolean,
  presente boolean not null default false,
  checkin_em timestamptz,
  origem text check (origem in ('codigo', 'admin')),
  erros int not null default 0,
  respondeu boolean not null default false,
  primary key (encontro_id, user_id)
);
-- Respostas anônimas: sem usuário e sem horário, de propósito
create table if not exists public.encontro_respostas (
  id uuid primary key default gen_random_uuid(),
  encontro_id uuid not null references public.encontros(id) on delete cascade,
  nps int not null check (nps between 0 and 10),
  nota_especialista int check (nota_especialista between 0 and 10),
  nota_facilitador int check (nota_facilitador between 0 and 10),
  comentario text not null default '' check (length(comentario) <= 1000)
);
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) > 0),
  texto text not null default '',
  link text not null default '' check (link = '' or link ~* '^(https://|#/)'),
  publica_em timestamptz not null default now(),
  expira_em timestamptz,
  criado_em timestamptz not null default now()
);
create table if not exists public.aviso_lidos (
  aviso_id uuid not null references public.avisos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lido_em timestamptz not null default now(),
  primary key (aviso_id, user_id)
);

-- Tabelas ligadas a grupos e aulas usam o mesmo tipo de id que já existe
do $$
declare tg text; tl text;
begin
  select format_type(atttypid, atttypmod) into tg from pg_attribute where attrelid = 'public.groups'::regclass and attname = 'id';
  select format_type(atttypid, atttypmod) into tl from pg_attribute where attrelid = 'public.lessons'::regclass and attname = 'id';
  execute format('create table if not exists public.encontro_grupos (encontro_id uuid not null references public.encontros(id) on delete cascade, group_id %s not null references public.groups(id) on delete cascade, primary key (encontro_id, group_id))', tg);
  execute format('create table if not exists public.aviso_grupos (aviso_id uuid not null references public.avisos(id) on delete cascade, group_id %s not null references public.groups(id) on delete cascade, primary key (aviso_id, group_id))', tg);
  execute format('create table if not exists public.lideres (profile_id uuid not null references public.profiles(id) on delete cascade, group_id %s not null references public.groups(id) on delete cascade, primary key (profile_id, group_id))', tg);
  execute format('create table if not exists public.duvidas (
    id uuid primary key default gen_random_uuid(),
    lesson_id %s not null references public.lessons(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    autor text not null default '''',
    texto text not null check (length(trim(texto)) between 3 and 1000),
    resposta text not null default '''',
    respondida_em timestamptz,
    situacao text not null default ''pendente'' check (situacao in (''pendente'', ''publicada'', ''oculta'')),
    criado_em timestamptz not null default now())', tl);
end $$;
create index if not exists duvidas_aula on public.duvidas(lesson_id);
create index if not exists encontros_inicio on public.encontros(inicio);

-- ---------- quem vê o quê ----------
create or replace function public.escola_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;
create or replace function public.escola_ve_encontro(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.escola_ativo() and (public.ranking_is_admin()
    or not exists (select 1 from public.encontro_grupos where encontro_id = p_id)
    or exists (select 1 from public.encontro_grupos g join public.profile_groups pg on pg.group_id = g.group_id where g.encontro_id = p_id and pg.profile_id = auth.uid()));
$$;
create or replace function public.escola_ve_aviso(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.escola_ativo() and (not exists (select 1 from public.aviso_grupos where aviso_id = p_id)
    or exists (select 1 from public.aviso_grupos g join public.profile_groups pg on pg.group_id = g.group_id where g.aviso_id = p_id and pg.profile_id = auth.uid()));
$$;

-- ---------- regras de acesso (RLS) ----------
do $$
declare t text;
begin
  foreach t in array array['encontros','encontro_codigos','encontro_grupos','encontro_presencas','encontro_respostas','avisos','aviso_grupos','aviso_lidos','lideres','duvidas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    if t <> 'encontro_respostas' then
      execute format('drop policy if exists adm_tudo on public.%I', t);
      execute format('create policy adm_tudo on public.%I for all to authenticated using (public.ranking_is_admin()) with check (public.ranking_is_admin())', t);
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    end if;
  end loop;
end $$;
-- respostas: a administração lê, ninguém edita
grant select on public.encontro_respostas to authenticated;
drop policy if exists resp_ler on public.encontro_respostas;
create policy resp_ler on public.encontro_respostas for select to authenticated using (public.ranking_is_admin());

drop policy if exists enc_ler on public.encontros;
create policy enc_ler on public.encontros for select to authenticated using (public.escola_ve_encontro(id));
drop policy if exists pres_ler on public.encontro_presencas;
create policy pres_ler on public.encontro_presencas for select to authenticated using (user_id = auth.uid());
drop policy if exists av_ler on public.avisos;
create policy av_ler on public.avisos for select to authenticated using (publica_em <= now() and (expira_em is null or expira_em > now()) and public.escola_ve_aviso(id));
drop policy if exists avl_meu on public.aviso_lidos;
create policy avl_meu on public.aviso_lidos for select to authenticated using (user_id = auth.uid());
drop policy if exists avl_marcar on public.aviso_lidos;
create policy avl_marcar on public.aviso_lidos for insert to authenticated with check (user_id = auth.uid() and public.escola_ve_aviso(aviso_id));
drop policy if exists lid_meu on public.lideres;
create policy lid_meu on public.lideres for select to authenticated using (profile_id = auth.uid());
drop policy if exists duv_ler on public.duvidas;
create policy duv_ler on public.duvidas for select to authenticated using (public.escola_ativo() and (user_id = auth.uid() or situacao = 'publicada') and exists (select 1 from public.lessons l where l.id = lesson_id));
drop policy if exists duv_criar on public.duvidas;
create policy duv_criar on public.duvidas for insert to authenticated with check (public.escola_ativo() and user_id = auth.uid() and situacao = 'pendente' and resposta = '' and respondida_em is null and exists (select 1 from public.lessons l where l.id = lesson_id));

-- o nome do autor vem do cadastro, não do navegador
create or replace function public.duvida_autor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select split_part(trim(coalesce(full_name, '')), ' ', 1) into new.autor from public.profiles where id = new.user_id;
  new.autor := coalesce(new.autor, '');
  return new;
end $$;
drop trigger if exists duvida_autor on public.duvidas;
create trigger duvida_autor before insert on public.duvidas for each row execute function public.duvida_autor();

-- ---------- ações do aluno ----------
create or replace function public.encontro_confirmar(p_encontro uuid, p_vai boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.escola_ve_encontro(p_encontro) then raise exception 'SEM_ACESSO'; end if;
  if not exists (select 1 from public.encontros where id = p_encontro and not cancelado and fim > now()) then raise exception 'ENCONTRO_ENCERRADO'; end if;
  insert into public.encontro_presencas (encontro_id, user_id, vai) values (p_encontro, auth.uid(), p_vai)
  on conflict (encontro_id, user_id) do update set vai = excluded.vai;
end $$;

-- Check-in: de 30 minutos antes do início até 30 minutos depois do fim. Máximo de 10 códigos errados.
create or replace function public.encontro_checkin(p_encontro uuid, p_codigo text) returns text
language plpgsql security definer set search_path = public as $$
declare e record; c text; n int;
begin
  if not public.escola_ve_encontro(p_encontro) then raise exception 'SEM_ACESSO'; end if;
  select * into e from public.encontros where id = p_encontro;
  if e.cancelado or now() < e.inicio - interval '30 minutes' or now() > e.fim + interval '30 minutes' then return 'fora_do_horario'; end if;
  insert into public.encontro_presencas (encontro_id, user_id) values (p_encontro, auth.uid()) on conflict do nothing;
  select erros into n from public.encontro_presencas where encontro_id = p_encontro and user_id = auth.uid() for update;
  if n >= 10 then return 'bloqueado'; end if;
  select codigo into c from public.encontro_codigos where encontro_id = p_encontro;
  if c is null or upper(trim(coalesce(p_codigo, ''))) <> upper(c) then
    update public.encontro_presencas set erros = erros + 1 where encontro_id = p_encontro and user_id = auth.uid();
    return 'codigo_errado';
  end if;
  update public.encontro_presencas set presente = true, checkin_em = coalesce(checkin_em, now()), origem = coalesce(origem, 'codigo') where encontro_id = p_encontro and user_id = auth.uid();
  return 'ok';
end $$;

create or replace function public.encontro_responder(p_encontro uuid, p_nps int, p_especialista int, p_facilitador int, p_comentario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.escola_ativo() then raise exception 'SEM_ACESSO'; end if;
  if not exists (select 1 from public.encontros where id = p_encontro and pesquisa and not cancelado) then raise exception 'PESQUISA_FECHADA'; end if;
  update public.encontro_presencas set respondeu = true where encontro_id = p_encontro and user_id = auth.uid() and presente and not respondeu;
  if not found then raise exception 'PESQUISA_INDISPONIVEL'; end if;
  insert into public.encontro_respostas (encontro_id, nps, nota_especialista, nota_facilitador, comentario)
  values (p_encontro, p_nps, p_especialista, p_facilitador, left(trim(coalesce(p_comentario, '')), 1000));
end $$;

-- ---------- líder: só leitura e só dos grupos dele ----------
create or replace function public.lider_equipe() returns table (user_id uuid, nome text, grupo text, curso text, aulas_feitas bigint, aulas_total bigint, concluido_em timestamptz, ultima_atividade timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, g.name, c.title,
    (select count(*) from lesson_progress lp join lessons l on l.id = lp.lesson_id where lp.user_id = p.id and l.course_id = c.id and lp.completed),
    (select count(*) from lessons l where l.course_id = c.id),
    (select max(e.completed_at) from enrollments e where e.user_id = p.id and e.course_id = c.id),
    (select max(lp.updated_at) from lesson_progress lp where lp.user_id = p.id and lp.course_id = c.id)
  from lideres ld join groups g on g.id = ld.group_id join profile_groups pg on pg.group_id = ld.group_id join profiles p on p.id = pg.profile_id and p.active
  join courses c on c.published and (not exists (select 1 from course_groups cg where cg.course_id = c.id)
    or exists (select 1 from course_groups cg join profile_groups x on x.group_id = cg.group_id where cg.course_id = c.id and x.profile_id = p.id))
  where ld.profile_id = auth.uid() and public.escola_ativo()
  order by g.name, p.full_name, c.sort;
$$;
create or replace function public.lider_presenca() returns table (user_id uuid, encontros bigint, presencas bigint)
language sql stable security definer set search_path = public as $$
  select t.id, count(*), count(*) filter (where exists (select 1 from encontro_presencas ep where ep.encontro_id = e.id and ep.user_id = t.id and ep.presente))
  from (select distinct p.id, p.created_at from lideres ld join profile_groups pg on pg.group_id = ld.group_id join profiles p on p.id = pg.profile_id and p.active
        where ld.profile_id = auth.uid() and public.escola_ativo()) t
  join encontros e on not e.cancelado and e.fim < now() and e.fim > t.created_at and (not exists (select 1 from encontro_grupos eg where eg.encontro_id = e.id)
    or exists (select 1 from encontro_grupos eg join profile_groups x on x.group_id = eg.group_id where eg.encontro_id = e.id and x.profile_id = t.id))
  group by t.id;
$$;

do $$
declare f text;
begin
  foreach f in array array['escola_ativo()','escola_ve_encontro(uuid)','escola_ve_aviso(uuid)','encontro_confirmar(uuid,boolean)','encontro_checkin(uuid,text)','encontro_responder(uuid,int,int,int,text)','lider_equipe()','lider_presenca()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  revoke execute on function public.duvida_autor() from public, anon, authenticated;
end $$;

commit;
