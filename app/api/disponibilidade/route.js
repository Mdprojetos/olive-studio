import { catalogo, ocupados, db, json } from '@/lib/servidor';
import { horariosLivres } from '@/lib/agenda';
import { hojeBR, somaDias } from '@/lib/tempo';

export const dynamic = 'force-dynamic';

// GET /api/disponibilidade?servicos=corte,escova&pro=edi|any&remarcar=<codigo>
export async function GET(req) {
  const u = new URL(req.url);
  const ids = (u.searchParams.get('servicos') || '').split(',').filter(Boolean).slice(0, 6);
  const pro = u.searchParams.get('pro') || 'any';
  const cat = await catalogo();
  const svcs = ids.map(id => cat.servicos.find(s => s.id === id && !s.orcamento));
  if (!svcs.length || svcs.some(s => !s)) return json({ erro: 'Escolha os serviços de novo.' }, 400);
  if (pro !== 'any' && !cat.profissionais.some(p => p.id === pro)) return json({ erro: 'Profissional não encontrada.' }, 400);
  const duracao = svcs.reduce((a, s) => a + s.duracao_min, 0);

  let ignorarId = null;
  const rc = u.searchParams.get('remarcar');
  if (rc && /^[0-9a-f-]{36}$/i.test(rc)) {
    const { data } = await db().from('agendamentos').select('id').eq('codigo', rc).maybeSingle();
    ignorarId = data?.id ?? null;
  }

  const hoje = hojeBR();
  const ate = somaDias(hoje, cat.config.dias_a_frente);
  const occ = await ocupados(hoje, ate);
  const dias = [];
  for (let d = hoje; d <= ate; d = somaDias(d, 1)) {
    const aberto = cat.horarios.some(h => h.dia_semana === new Date(d + 'T12:00:00Z').getUTCDay());
    const hs = horariosLivres({ data: d, duracao, servicoIds: ids, proId: pro === 'any' ? null : pro, cat, ocupados: occ, ignorarId });
    dias.push({ data: d, aberto, horarios: hs.map(h => ({ min: h.min, livre: h.pros.length > 0 })) });
  }
  return json({ duracao, dias });
}
