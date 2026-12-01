-- Olive Studio · banco de dados do agendamento
-- Como usar: Supabase > SQL Editor > New query > colar tudo > Run.
-- Pode rodar de novo sem problema (não apaga dados que já existem).

create extension if not exists btree_gist;

-- Profissionais da equipe
create table if not exists profissionais (
  id text primary key,
  nome text not null,
  papel text,
  cor text default '#4f5d2f',
  ativo boolean not null default true,
  ordem int not null default 0
);

-- Serviços (preço em centavos; duração em minutos)
create table if not exists servicos (
  id text primary key,
  nome text not null,
  duracao_min int not null check (duracao_min >= 0),
  preco_centavos int not null default 0,
  a_partir_de boolean not null default false,   -- "a partir de R$ ..."
  orcamento boolean not null default false,     -- noiva/debutantes: pedido pelo WhatsApp
  ativo boolean not null default true,
  ordem int not null default 0
);

-- Quem faz qual serviço
create table if not exists profissional_servicos (
  profissional_id text references profissionais(id) on delete cascade,
  servico_id text references servicos(id) on delete cascade,
  primary key (profissional_id, servico_id)
);

-- Horário de funcionamento (0 = domingo ... 6 = sábado), em minutos desde 00:00
create table if not exists horarios (
  dia_semana int primary key check (dia_semana between 0 and 6),
  abre_min int not null,
  fecha_min int not null check (fecha_min > abre_min)
);

-- Regras ajustáveis pela Edilene
create table if not exists config (
  id int primary key default 1 check (id = 1),
  dias_a_frente int not null default 30,          -- até quantos dias pode agendar
  antecedencia_min int not null default 120,      -- aviso mínimo para agendar (minutos)
  intervalo_min int not null default 30,          -- de quanto em quanto tempo aparecem os horários
  cancelar_ate_horas int not null default 24,     -- cancelar/remarcar até X horas antes
  sinal_pct int not null default 30,              -- % do sinal
  sinal_acima_min int not null default 120,       -- serviços acima disso exigem sinal
  faltas_para_sinal int not null default 2        -- cliente com X faltas sempre paga sinal
);
insert into config (id) values (1) on conflict do nothing;

-- Clientes (o telefone, só números com DDD, identifica a cliente)
create table if not exists clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone text not null unique check (telefone ~ '^[0-9]{10,11}$'),
  email text,
  aniversario text check (aniversario is null or aniversario ~ '^[0-3][0-9]/[01][0-9]$'),
  cadastro boolean not null default false,        -- fez o cadastro opcional
  aceita_promocoes boolean not null default false,
  aceitou_privacidade_em timestamptz,
  criado_em timestamptz not null default now()
);

-- Agendamentos
create table if not exists agendamentos (
  id uuid primary key default gen_random_uuid(),
  codigo uuid not null unique default gen_random_uuid(), -- link secreto da cliente
  cliente_id uuid not null references clientes(id),
  profissional_id text not null references profissionais(id),
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  servicos jsonb not null,                         -- [{id,nome,duracao_min,preco_centavos}]
  total_centavos int not null default 0,
  a_partir_de boolean not null default false,
  sinal_centavos int not null default 0,           -- sinal exigido (0 = não exige)
  pago_centavos int not null default 0,
  forma_pagamento text,                            -- Pix / Cartão / Dinheiro
  sem_preferencia boolean not null default false,
  status text not null default 'confirmado'
    check (status in ('confirmado','concluido','faltou','cancelado')),
  presenca_confirmada_em timestamptz,
  lembrete_enviado_em timestamptz,
  cancelado_em timestamptz,
  remarcado_de uuid references agendamentos(id),
  observacao text,
  criado_em timestamptz not null default now(),
  -- A TRAVA: a mesma profissional nunca tem dois atendimentos que se encostam no tempo
  constraint sem_horario_duplicado exclude using gist (
    profissional_id with =,
    tstzrange(inicio, fim) with &&
  ) where (status <> 'cancelado')
);
create index if not exists agendamentos_inicio_idx on agendamentos (inicio);
create index if not exists agendamentos_cliente_idx on agendamentos (cliente_id);

-- Bloqueios de horário (profissional_id vazio = salão inteiro)
create table if not exists bloqueios (
  id uuid primary key default gen_random_uuid(),
  profissional_id text references profissionais(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  motivo text,
  criado_em timestamptz not null default now()
);
create index if not exists bloqueios_inicio_idx on bloqueios (inicio);

-- Quem pode entrar no painel do salão (e-mail do login)
create table if not exists equipe (
  email text primary key check (email = lower(email)),
  nome text,
  criado_em timestamptz not null default now()
);

-- Segurança: ninguém de fora lê ou escreve direto nas tabelas.
-- Tudo passa pelo servidor do site, que confere as regras antes.
alter table profissionais enable row level security;
alter table servicos enable row level security;
alter table profissional_servicos enable row level security;
alter table horarios enable row level security;
alter table config enable row level security;
alter table clientes enable row level security;
alter table agendamentos enable row level security;
alter table bloqueios enable row level security;
alter table equipe enable row level security;

-- ===== Lista de espera (igual ao 002_lista_espera.sql) =====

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

-- ===== Proteção contra robôs (igual ao 003_protecao.sql) =====

create table if not exists tentativas (
  chave text not null,
  criado_em timestamptz not null default now()
);
create index if not exists tentativas_idx on tentativas (chave, criado_em);
alter table tentativas enable row level security;

-- ===== Apagar cliente pela LGPD (igual ao 004_apagar_cliente.sql) =====
alter table agendamentos alter column cliente_id drop not null;

-- ===== Dados de exemplo (trocar pelos reais da Edilene) =====
insert into profissionais (id, nome, papel, cor, ordem) values
  ('edi', 'Edilene Oliveira', 'Loiros e coloração', '#4f5d2f', 1),
  ('car', 'Carla (exemplo)', 'Cortes e escova', '#b07a35', 2),
  ('jul', 'Júlia (exemplo)', 'Tratamentos e spa', '#5b6f8a', 3)
on conflict (id) do nothing;

insert into servicos (id, nome, duracao_min, preco_centavos, a_partir_de, orcamento, ordem) values
  ('corte', 'Corte feminino', 60, 9000, false, false, 1),
  ('escova', 'Escova', 45, 6000, false, false, 2),
  ('mechas', 'Mechas e loiros', 240, 45000, true, false, 3),
  ('morena', 'Morena iluminada', 210, 42000, true, false, 4),
  ('hidratacao', 'Hidratação', 60, 11000, false, false, 5),
  ('spa', 'Spa infantil', 60, 8000, false, false, 6),
  ('noiva', 'Dia da noiva e debutantes', 0, 0, false, true, 7)
on conflict (id) do nothing;

insert into profissional_servicos (profissional_id, servico_id)
  select p.id, s.id from profissionais p cross join servicos s where not s.orcamento
on conflict do nothing;

insert into horarios (dia_semana, abre_min, fecha_min) values
  (1, 540, 1140), (3, 540, 1140), (4, 540, 1140), (5, 540, 1140), (6, 540, 1200)
on conflict (dia_semana) do nothing;
