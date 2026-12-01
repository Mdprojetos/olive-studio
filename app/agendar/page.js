import { catalogo } from '@/lib/servidor';
import Agendar from './Agendar';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  let cat;
  try { cat = await catalogo(); } catch (e) {
    console.error(e);
    return <main className="shell"><div className="body"><h2>Agenda fora do ar</h2><p className="muted">Estamos ajustando o sistema. Agende pelo WhatsApp (61) 98486-3710.</p></div></main>;
  }
  const servicos = cat.servicos.map(({ id, nome, duracao_min, preco_centavos, a_partir_de, orcamento }) => ({ id, nome, duracao_min, preco_centavos, a_partir_de, orcamento }));
  const profissionais = cat.profissionais.map(p => ({ id: p.id, nome: p.nome, papel: p.papel, cor: p.cor, faz: [...(cat.habilita.get(p.id) || [])] }));
  const { dias_a_frente, sinal_pct, sinal_acima_min, cancelar_ate_horas } = cat.config;
  return <Agendar servicos={servicos} profissionais={profissionais} config={{ dias_a_frente, sinal_pct, sinal_acima_min, cancelar_ate_horas }}
    inicial={typeof sp.servico === 'string' ? sp.servico : ''} remarcar={typeof sp.remarcar === 'string' ? sp.remarcar : ''} />;
}
