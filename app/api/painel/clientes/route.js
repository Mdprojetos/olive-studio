import { db, json, membroDaEquipe } from '@/lib/servidor';

export const dynamic = 'force-dynamic';

// GET ?q=texto  -> lista;  GET ?id=uuid -> ficha com os últimos 6 meses
export async function GET(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const u = new URL(req.url), s = db();
  const id = u.searchParams.get('id');
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ erro: 'Cliente inválida.' }, 400);
    const desde = new Date(Date.now() - 183 * 86400000).toISOString();
    const [c, h] = await Promise.all([
      s.from('clientes').select('*').eq('id', id).single(),
      s.from('agendamentos').select('id,inicio,status,servicos,total_centavos,pago_centavos,forma_pagamento,profissional_id,profissionais(nome)').eq('cliente_id', id).gte('inicio', desde).order('inicio', { ascending: false }),
    ]);
    if (c.error) return json({ erro: 'Cliente não encontrada.' }, 404);
    return json({ cliente: c.data, historico: h.data || [] });
  }
  const q = (u.searchParams.get('q') || '').replace(/[%_,()]/g, '').trim().slice(0, 40);
  let query = s.from('clientes').select('id,nome,telefone,email,aniversario,cadastro,aceita_promocoes,criado_em').order('criado_em', { ascending: false }).limit(200);
  if (q) query = /^\d+$/.test(q) ? query.like('telefone', `%${q}%`) : query.ilike('nome', `%${q}%`);
  if (u.searchParams.get('cadastros')) query = query.eq('cadastro', true);
  const { data, error } = await query;
  if (error) return json({ erro: 'Erro ao carregar clientes.' }, 500);
  return json({ clientes: data });
}

// DELETE ?id=uuid -> apaga os dados pessoais da cliente (pedido pela LGPD).
// Horários futuros são cancelados; atendimentos antigos ficam só com serviço, dia e valores, sem nome nem telefone.
export async function DELETE(req) {
  const eu = await membroDaEquipe(req);
  if (!eu) return json({ erro: 'Entre com seu login.' }, 401);
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ erro: 'Cliente inválida.' }, 400);
  const s = db();
  const { data: c } = await s.from('clientes').select('id,telefone').eq('id', id).maybeSingle();
  if (!c) return json({ erro: 'Cliente não encontrada.' }, 404);
  const agora = new Date().toISOString();
  const r1 = await s.from('agendamentos').update({ status: 'cancelado', cancelado_em: agora })
    .eq('cliente_id', id).eq('status', 'confirmado').gt('inicio', agora);
  if (r1.error) { console.error('apagar cliente', r1.error); return json({ erro: 'Não deu para apagar. Tente de novo.' }, 500); }
  const r2 = await s.from('agendamentos').update({ cliente_id: null, observacao: null }).eq('cliente_id', id);
  if (r2.error) {
    console.error('apagar cliente', r2.error);
    if (r2.error.code === '23502') return json({ erro: 'Falta rodar o arquivo 004_apagar_cliente.sql no Supabase.' }, 500);
    return json({ erro: 'Não deu para apagar. Tente de novo.' }, 500);
  }
  await s.from('lista_espera').delete().eq('telefone', c.telefone);
  const r3 = await s.from('clientes').delete().eq('id', id);
  if (r3.error) { console.error('apagar cliente', r3.error); return json({ erro: 'Não deu para apagar. Tente de novo.' }, 500); }
  console.log('cliente apagada (LGPD) por', eu.email);
  return json({ ok: true });
}
