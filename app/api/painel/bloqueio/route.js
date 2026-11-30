import { db, json, membroDaEquipe } from '@/lib/servidor';
import { instante, validaData, somaDias } from '@/lib/tempo';

export const dynamic = 'force-dynamic';

// POST { pro: id|null, de, ate, diaInteiro, abre, fecha, motivo }  -> cria um bloqueio por dia
export async function POST(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const b = await req.json().catch(() => ({}));
  if (!validaData(b.de) || !validaData(b.ate) || b.ate < b.de || b.ate > somaDias(b.de, 90)) return json({ erro: 'Confira as datas.' }, 400);
  const abre = b.diaInteiro ? 0 : b.abre, fecha = b.diaInteiro ? 1440 : b.fecha;
  if (!Number.isInteger(abre) || !Number.isInteger(fecha) || fecha <= abre || abre < 0 || fecha > 1440) return json({ erro: 'Confira os horários.' }, 400);
  const s = db();
  if (b.pro) {
    const { data } = await s.from('profissionais').select('id').eq('id', b.pro).maybeSingle();
    if (!data) return json({ erro: 'Profissional inválida.' }, 400);
  }
  const motivo = String(b.motivo || '').trim().slice(0, 80) || null;
  const linhas = [];
  for (let d = b.de; d <= b.ate; d = somaDias(d, 1)) {
    const fimDia = fecha === 1440 ? instante(somaDias(d, 1), 0) : instante(d, fecha);
    linhas.push({ profissional_id: b.pro || null, inicio: instante(d, abre).toISOString(), fim: fimDia.toISOString(), motivo });
  }
  // Avisa se já há clientes marcadas nesse período (o bloqueio não cancela ninguém)
  let conflitos = [];
  for (const l of linhas) {
    let q = s.from('agendamentos').select('inicio,profissional_id,clientes(nome)').eq('status', 'confirmado').lt('inicio', l.fim).gt('fim', l.inicio);
    if (l.profissional_id) q = q.eq('profissional_id', l.profissional_id);
    const { data } = await q;
    conflitos = conflitos.concat(data || []);
  }
  if (conflitos.length && !b.confirmar) return json({ conflitos });
  const r = await s.from('bloqueios').insert(linhas);
  if (r.error) return json({ erro: 'Não deu para salvar o bloqueio.' }, 500);
  return json({ ok: true, criados: linhas.length });
}

export async function DELETE(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ erro: 'Bloqueio inválido.' }, 400);
  await db().from('bloqueios').delete().eq('id', id);
  return json({ ok: true });
}
