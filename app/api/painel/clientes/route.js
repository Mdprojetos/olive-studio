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
