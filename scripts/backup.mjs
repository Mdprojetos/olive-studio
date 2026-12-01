// Olive Studio · cópia de segurança do banco (Supabase)
// Baixa todas as tabelas em JSON para a pasta indicada (padrão: ./copia).
// Não imprime nenhum dado de cliente: só o nome da tabela e quantas linhas.
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup.mjs [pasta]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TABELAS, rest } from './banco.mjs';

const pasta = process.argv[2] || 'copia';
await mkdir(pasta, { recursive: true });
const resumo = { criado_em: new Date().toISOString(), tabelas: {} };

for (const { nome, ordem } of TABELAS) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const lote = await rest(`${nome}?select=*&order=${ordem}&offset=${de}&limit=1000`);
    linhas.push(...lote);
    if (lote.length < 1000) break;
  }
  await writeFile(join(pasta, `${nome}.json`), JSON.stringify(linhas));
  resumo.tabelas[nome] = linhas.length;
  console.log(`${nome}: ${linhas.length} linhas`);
}
await writeFile(join(pasta, 'resumo.json'), JSON.stringify(resumo, null, 2));
