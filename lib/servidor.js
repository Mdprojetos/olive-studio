import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { instante, somaDias } from './tempo.js';

let _db;
export function db() {
  if (!_db) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltam as variáveis do Supabase na Vercel.');
    _db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return _db;
}

function ok({ data, error }) {
  if (error) throw error;
  return data;
}

export async function catalogo() {
  const s = db();
  const [profissionais, servicos, ps, horarios, config] = await Promise.all([
    s.from('profissionais').select('*').eq('ativo', true).order('ordem').then(ok),
    s.from('servicos').select('*').eq('ativo', true).order('ordem').then(ok),
    s.from('profissional_servicos').select('*').then(ok),
    s.from('horarios').select('*').then(ok),
    s.from('config').select('*').eq('id', 1).single().then(ok),
  ]);
  const habilita = new Map(profissionais.map(p => [p.id, new Set()]));
  ps.forEach(r => habilita.get(r.profissional_id)?.add(r.servico_id));
  return { profissionais, servicos, horarios, config, habilita };
}

// O que ocupa a agenda entre duas datas (inclusive): agendamentos ativos + bloqueios
export async function ocupados(de, ate) {
  const s = db();
  const a = instante(de, 0).toISOString(), b = instante(somaDias(ate, 1), 0).toISOString();
  const [ag, bl] = await Promise.all([
    s.from('agendamentos').select('id,profissional_id,inicio,fim').neq('status', 'cancelado').lt('inicio', b).gt('fim', a).then(ok),
    s.from('bloqueios').select('id,profissional_id,inicio,fim').lt('inicio', b).gt('fim', a).then(ok),
  ]);
  return [...ag.map(x => ({ ...x, tipo: 'agendamento' })), ...bl.map(x => ({ ...x, tipo: 'bloqueio' }))];
}

// Painel: confere o login (token do Supabase Auth) e se o e-mail está na tabela equipe
export async function membroDaEquipe(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token) return null;
  const { data, error } = await db().auth.getUser(token);
  if (error || !data?.user?.email) return null;
  const email = data.user.email.toLowerCase();
  const { data: m } = await db().from('equipe').select('email,nome').eq('email', email).maybeSingle();
  return m ? { email, nome: m.nome } : null;
}

export const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
