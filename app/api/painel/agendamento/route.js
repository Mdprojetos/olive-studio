import { db, json, membroDaEquipe } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
const FORMAS = ['Pix', 'Cartão', 'Dinheiro'];

// POST { id, acao: 'recebido'|'faltou'|'concluido'|'cancelar'|'lembrete'|'reabrir', forma?, valor? }
export async function POST(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/i.test(b.id || '')) return json({ erro: 'Agendamento inválido.' }, 400);
  const s = db();
  const { data: a } = await s.from('agendamentos').select('id,total_centavos,pago_centavos,status').eq('id', b.id).maybeSingle();
  if (!a) return json({ erro: 'Agendamento não encontrado.' }, 404);
  const agora = new Date().toISOString();
  let up;
  switch (b.acao) {
    case 'recebido': {
      if (!FORMAS.includes(b.forma)) return json({ erro: 'Escolha Pix, Cartão ou Dinheiro.' }, 400);
      const valor = Number.isInteger(b.valor) && b.valor > 0 ? b.valor : Math.max(a.total_centavos - a.pago_centavos, 0);
      up = { pago_centavos: a.pago_centavos + valor, forma_pagamento: b.forma, status: 'concluido' };
      break;
    }
    case 'concluido': up = { status: 'concluido' }; break;
    case 'faltou': up = { status: 'faltou' }; break;
    case 'cancelar': up = { status: 'cancelado', cancelado_em: agora }; break;
    case 'reabrir': up = { status: 'confirmado', cancelado_em: null }; break;
    case 'lembrete': up = { lembrete_enviado_em: agora }; break;
    default: return json({ erro: 'Ação inválida.' }, 400);
  }
  const r = await s.from('agendamentos').update(up).eq('id', a.id).select('id,status,pago_centavos,forma_pagamento,lembrete_enviado_em').single();
  if (r.error) {
    if (r.error.code === '23P01') return json({ erro: 'Esse horário já foi ocupado por outro agendamento.' }, 409);
    return json({ erro: 'Não deu para salvar.' }, 500);
  }
  return json(r.data);
}
