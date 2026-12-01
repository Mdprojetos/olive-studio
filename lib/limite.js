import 'server-only';
import { createHmac } from 'node:crypto';
import { db } from './servidor.js';

// Freio contra robôs: quantos pedidos o mesmo aparelho/internet pode fazer por hora.
// O endereço (IP) não é guardado: só um código embaralhado dele, que não dá para desfazer.
export async function passouDoLimite(req, rota, max, janelaMin = 60) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'sem-ip';
  const chave = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || 'olive').update(rota + '|' + ip).digest('hex').slice(0, 32);
  const s = db();
  const desde = new Date(Date.now() - janelaMin * 60000).toISOString();
  try {
    const { count, error } = await s.from('tentativas').select('chave', { count: 'exact', head: true }).eq('chave', chave).gte('criado_em', desde);
    if (error) throw error;
    if ((count || 0) >= max) return true;
    await s.from('tentativas').insert({ chave });
    if (Math.random() < 0.05) await s.from('tentativas').delete().lt('criado_em', new Date(Date.now() - 86400000).toISOString());
  } catch (e) {
    // Se a tabela ainda não existe (003 não rodado), não trava o agendamento
    console.error('limite', e?.message || e);
  }
  return false;
}
