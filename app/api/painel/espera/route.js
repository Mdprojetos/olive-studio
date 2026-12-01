import { db, json, membroDaEquipe } from '@/lib/servidor';
import { hojeBR, instante, somaDias } from '@/lib/tempo';

export const dynamic = 'force-dynamic';

// GET -> pedidos de hoje em diante, com "vagou" = houve cancelamento naquele dia depois que a pessoa entrou na lista
export async function GET(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const s = db(), hoje = hojeBR();
  const { data: lista, error } = await s.from('lista_espera').select('*').gte('data', hoje).neq('status', 'removida').order('data').order('criado_em');
  if (error) return json({ erro: 'Erro ao carregar a lista de espera.' }, 500);
  if (!lista.length) return json({ espera: [] });
  const ate = lista.at(-1).data;
  const { data: canc } = await s.from('agendamentos').select('inicio,cancelado_em,profissional_id').eq('status', 'cancelado')
    .gte('inicio', instante(hoje, 0).toISOString()).lt('inicio', instante(somaDias(ate, 1), 0).toISOString());
  const espera = lista.map(e => ({
    ...e,
    vagou: (canc || []).some(c => new Date(new Date(c.inicio).getTime() - 3 * 3600000).toISOString().slice(0, 10) === e.data
      && c.cancelado_em && new Date(c.cancelado_em) > new Date(e.criado_em) && (!e.profissional_id || e.profissional_id === c.profissional_id)),
  }));
  return json({ espera });
}

// POST { id, acao: 'avisada' | 'remover' }
export async function POST(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/i.test(b.id || '')) return json({ erro: 'Pedido inválido.' }, 400);
  const up = b.acao === 'avisada' ? { status: 'avisada', avisada_em: new Date().toISOString() } : b.acao === 'remover' ? { status: 'removida' } : null;
  if (!up) return json({ erro: 'Ação inválida.' }, 400);
  const r = await db().from('lista_espera').update(up).eq('id', b.id);
  if (r.error) return json({ erro: 'Não deu para salvar.' }, 500);
  return json({ ok: true });
}
