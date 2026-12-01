-- Olive Studio · proteção contra robôs (limite de pedidos por hora)
-- Como usar: Supabase > SQL Editor > New query > colar tudo > Run.
-- Guarda só um código embaralhado do endereço de internet, nunca o endereço em si. Apaga sozinho depois de 1 dia.

create table if not exists tentativas (
  chave text not null,
  criado_em timestamptz not null default now()
);
create index if not exists tentativas_idx on tentativas (chave, criado_em);
alter table tentativas enable row level security;
