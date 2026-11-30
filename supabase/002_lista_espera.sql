-- Olive Studio · lista de espera
-- Como usar: Supabase > SQL Editor > New query > colar tudo > Run.

create table if not exists lista_espera (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone text not null check (telefone ~ '^[0-9]{10,11}$'),
  data date not null,
  periodo text not null default 'qualquer' check (periodo in ('manha','tarde','qualquer')),
  servicos jsonb not null default '[]',            -- [{id,nome}]
  profissional_id text references profissionais(id) on delete set null,
  status text not null default 'aguardando' check (status in ('aguardando','avisada','removida')),
  avisada_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists lista_espera_data_idx on lista_espera (data);
-- a mesma pessoa não entra duas vezes no mesmo dia
create unique index if not exists lista_espera_unica on lista_espera (telefone, data) where status = 'aguardando';

alter table lista_espera enable row level security;
