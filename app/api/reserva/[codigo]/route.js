import { db, json } from '@/lib/servidor';
import { local } from '@/lib/tempo';

export const dynamic = 'force-dynamic';
const valido = c => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c);

async function busca(codigo) {
  const s = db();
  const { data } = await s.from('agendamentos')
    .select('id,codigo,inicio,fim,status,servicos,total_centavos,a_partir_de,sinal_centavos,pago_centavos,presenca_confirmada_em,profissional_id,profissionais(nome),clientes(nome)')
    .eq('codigo', codigo).maybeSingle();
  const { data: cfg } = await s.from('config').select('cancelar_ate_horas').eq('id', 1).single();
  return { a: data, horas: cfg?.cancelar_ate_horas ?? 24 };
}
function publico(a, horas) {
  const podeMudar = a.status === 'confirmado' && new Date(a.inicio) - Date.now() >= horas * 3600000;
  return {
    ...local(a.inicio), duracao: (new Date(a.fim) - new Date(a.inicio)) / 60000, status: a.status,
    servicos: a.servicos.map(s => s.nome), servicoIds: a.servicos.map(s => s.id), profissional: a.profissionais?.nome, proId: a.profissional_id,
    cliente: a.clientes?.nome?.split(' ')[0], total: a.total_centavos, aPartirDe: a.a_partir_de,
    sinal: a.sinal_centavos, pago: a.pago_centavos, confirmado: !!a.presenca_confirmada_em,
    podeMudar, horas,
  };
}

export async function GET(_req, { params }) {
  const { codigo } = await params;
  if (!valido(codigo)) return json({ erro: 'Link inválido.' }, 404);
  const { a, horas } = await busca(codigo);
  if (!a) return json({ erro: 'Agendamento não encontrado.' }, 404);
  return json(publico(a, horas));
}

export async function POST(req, { params }) {
  const { codigo } = await params;
  if (!valido(codigo)) return json({ erro: 'Link inválido.' }, 404);
  const { acao } = await req.json().catch(() => ({}));
  const { a, horas } = await busca(codigo);
  if (!a) return json({ erro: 'Agendamento não encontrado.' }, 404);
  if (a.status !== 'confirmado') return json({ erro: 'Esse agendamento já foi cancelado ou concluído.' }, 400);
  const s = db();
  if (acao === 'confirmar') {
    await s.from('agendamentos').update({ presenca_confirmada_em: new Date().toISOString() }).eq('id', a.id);
  } else if (acao === 'cancelar') {
    if (new Date(a.inicio) - Date.now() < horas * 3600000)
      return json({ erro: `Cancelamento pelo site só até ${horas}h antes. Fale com o salão pelo WhatsApp.` }, 400);
    await s.from('agendamentos').update({ status: 'cancelado', cancelado_em: new Date().toISOString() }).eq('id', a.id);
  } else return json({ erro: 'Ação inválida.' }, 400);
  return GET(req, { params: Promise.resolve({ codigo }) });
}
