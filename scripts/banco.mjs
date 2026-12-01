// Acesso direto à API do Supabase, usado pela cópia de segurança e pela restauração.
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !chave) {
  console.error('Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

// Na ordem em que precisam ser restauradas (quem é referenciado vem antes).
// "tentativas" fica de fora: é só o controle anti-robô, apagado a cada dia.
export const TABELAS = [
  { nome: 'profissionais', ordem: 'id' },
  { nome: 'servicos', ordem: 'id' },
  { nome: 'profissional_servicos', ordem: 'profissional_id,servico_id' },
  { nome: 'horarios', ordem: 'dia_semana' },
  { nome: 'config', ordem: 'id' },
  { nome: 'clientes', ordem: 'id' },
  { nome: 'agendamentos', ordem: 'criado_em,id' },
  { nome: 'bloqueios', ordem: 'id' },
  { nome: 'equipe', ordem: 'email' },
  { nome: 'lista_espera', ordem: 'id' },
];

export async function rest(caminho, opcoes = {}) {
  const r = await fetch(`${url}/rest/v1/${caminho}`, {
    ...opcoes,
    headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json', ...opcoes.headers },
  });
  if (!r.ok) throw new Error(`${caminho.split('?')[0]}: erro ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 || r.status === 201 ? null : r.json();
}
