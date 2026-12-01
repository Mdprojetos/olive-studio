-- Olive Studio · permitir apagar os dados de uma cliente (pedido pela LGPD)
-- Como usar: Supabase > SQL Editor > New query > colar tudo > Run.
-- Os atendimentos antigos ficam (serviço, dia, valor pago), mas sem nome nem telefone.

alter table agendamentos alter column cliente_id drop not null;
