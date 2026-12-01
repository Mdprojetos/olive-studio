// Olive Studio · restaurar uma cópia de segurança no banco.
// Grava por cima das linhas com o mesmo id e recria as que sumiram. Não apaga nada.
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/restaurar.mjs [pasta]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TABELAS, rest } from './banco.mjs';

const pasta = process.argv[2] || 'copia';
const CHAVES = { profissional_servicos: 'profissional_id,servico_id', horarios: 'dia_semana', equipe: 'email' };

for (const { nome, ordem } of TABELAS) {
  const linhas = JSON.parse(await readFile(join(pasta, `${nome}.json`), 'utf8'));
  // agendamentos vão num lote só, porque um remarcado aponta para o agendamento anterior
  const tamanho = nome === 'agendamentos' ? linhas.length || 1 : 500;
  for (let i = 0; i < linhas.length; i += tamanho) {
    await rest(`${nome}?on_conflict=${CHAVES[nome] || 'id'}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(linhas.slice(i, i + tamanho)),
    });
  }
  console.log(`${nome}: ${linhas.length} linhas restauradas`);
}
