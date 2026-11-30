import { db, json, membroDaEquipe, catalogo } from '@/lib/servidor';
import { instante, somaDias, validaData, hojeBR } from '@/lib/tempo';

export const dynamic = 'force-dynamic';

// GET /api/painel/agenda?de=AAAA-MM-DD&ate=AAAA-MM-DD
export async function GET(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const u = new URL(req.url);
  const de = u.searchParams.get('de') || hojeBR(), ate = u.searchParams.get('ate') || de;
  if (!validaData(de) || !validaData(ate) || ate < de || ate > somaDias(de, 62)) return json({ erro: 'Período inválido.' }, 400);
  const a = instante(de, 0).toISOString(), b = instante(somaDias(ate, 1), 0).toISOString();
  const s = db();
  const [ag, bl, cat] = await Promise.all([
    s.from('agendamentos').select('id,codigo,inicio,fim,status,servicos,total_centavos,a_partir_de,sinal_centavos,pago_centavos,forma_pagamento,presenca_confirmada_em,lembrete_enviado_em,sem_preferencia,observacao,profissional_id,cliente_id,criado_em,clientes(nome,telefone)')
      .lt('inicio', b).gte('inicio', a).order('inicio'),
    s.from('bloqueios').select('*').lt('inicio', b).gt('fim', a).order('inicio'),
    catalogo(),
  ]);
  if (ag.error || bl.error) return json({ erro: 'Erro ao carregar a agenda.' }, 500);
  return json({
    eu, agendamentos: ag.data, bloqueios: bl.data,
    profissionais: cat.profissionais, horarios: cat.horarios, config: cat.config,
  });
}
