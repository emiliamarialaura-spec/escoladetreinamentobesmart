-- ESCOLA BE SMART · Quiz por voz
alter table public.quizzes add column if not exists modo_voz boolean not null default false;

create table if not exists public.quiz_voz (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  quiz_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null,
  transcricao text,
  correta boolean not null default false,
  segundos int not null default 0,
  saidas_tela int not null default 0,
  alerta text,
  criado_em timestamptz not null default now()
);
create index if not exists quiz_voz_attempt on public.quiz_voz(attempt_id);
alter table public.quiz_voz enable row level security;
drop policy if exists qv_admin_ler on public.quiz_voz;
create policy qv_admin_ler on public.quiz_voz for select using (public.ranking_is_admin());
grant select on public.quiz_voz to authenticated;
