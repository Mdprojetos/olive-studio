import { catalogo, db, json } from '@/lib/servidor';
import { validaData, hojeBR, somaDias, diaSemana } from '@/lib/tempo';
import { telDigitos, telErro } from '@/lib/telefone';
import { passouDoLimite } from '@/lib/limite';

export const dynamic = 'force-dynamic';
const limpa = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

// POST { nome, telefone, data, periodo, servicos:[ids], pro, site }
export async function POST(req) {
  const b = await req.json().catch(() => null);
  if (!b || b.site) return json({ erro: 'Pedido inválido.' }, 400);
  if (await passouDoLimite(req, 'espera', 8)) return json({ erro: 'Muitos pedidos seguidos. Espere um pouco ou fale com o salão pelo WhatsApp.' }, 429);
  const nome = limpa(b.nome, 80), tel = telDigitos(b.telefone);
  if (nome.length < 2) return json({ erro: 'Escreva seu nome.' }, 400);
  const te = telErro(tel); if (te) return json({ erro: te }, 400);
  if (!['manha', 'tarde', 'qualquer'].includes(b.periodo)) return json({ erro: 'Escolha o período.' }, 400);
  const cat = await catalogo();
  const hoje = hojeBR();
  if (!validaData(b.data) || b.data <= hoje || b.data > somaDias(hoje, cat.config.dias_a_frente) || !cat.horarios.some(h => h.dia_semana === diaSemana(b.data)))
    return json({ erro: 'Escolha um dia em que o salão abre, dentro dos próximos ' + cat.config.dias_a_frente + ' dias.' }, 400);
  const ids = Array.isArray(b.servicos) ? b.servicos.map(String).slice(0, 6) : [];
  const servicos = ids.map(id => cat.servicos.find(s => s.id === id)).filter(Boolean).map(s => ({ id: s.id, nome: s.nome }));
  const pro = b.pro && cat.profissionais.some(p => p.id === b.pro) ? b.pro : null;
  const r = await db().from('lista_espera').insert({ nome, telefone: tel, data: b.data, periodo: b.periodo, servicos, profissional_id: pro });
  if (r.error?.code === '23505') return json({ ok: true, jaEstava: true });
  if (r.error) { console.error('espera', r.error); return json({ erro: 'Não deu para salvar. Tente de novo.' }, 500); }
  return json({ ok: true });
}
