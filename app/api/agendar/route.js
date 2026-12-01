import { catalogo, ocupados, db, json } from '@/lib/servidor';
import { horariosLivres, escolhePro, sinalExigido } from '@/lib/agenda';
import { instante, validaData, local } from '@/lib/tempo';
import { telDigitos, telErro } from '@/lib/telefone';
import { passouDoLimite } from '@/lib/limite';

const MAX_FUTUROS = 3; // horários marcados ao mesmo tempo pelo mesmo WhatsApp

export const dynamic = 'force-dynamic';

const limpa = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return json({ erro: 'Pedido inválido.' }, 400); }
  if (b.site) return json({ erro: 'Pedido inválido.' }, 400); // campo-isca contra robôs
  if (await passouDoLimite(req, 'agendar', 8)) return json({ erro: 'Muitos pedidos seguidos. Espere um pouco ou fale com o salão pelo WhatsApp.' }, 429);
  if (b.remarcar && !/^[0-9a-f-]{36}$/i.test(String(b.remarcar))) return json({ erro: 'Link inválido.' }, 400);

  const nome = limpa(b.nome, 80);
  const tel = telDigitos(b.telefone);
  const email = limpa(b.email, 120).toLowerCase();
  const aniv = limpa(b.aniversario, 5);
  const remarcando = !!b.remarcar;
  if (!remarcando) {
    if (nome.length < 2) return json({ erro: 'Escreva seu nome.' }, 400);
    const te = telErro(tel); if (te) return json({ erro: te }, 400);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ erro: 'Confira o e-mail.' }, 400);
    if (aniv && !/^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])$/.test(aniv)) return json({ erro: 'Escreva o aniversário como dia/mês, por exemplo 15/03.' }, 400);
    if (b.cadastro && !b.privacidade) return json({ erro: 'Para criar o cadastro, aceite a política de privacidade.' }, 400);
  }
  if (!validaData(b.data) || !Number.isInteger(b.min)) return json({ erro: 'Escolha o dia e o horário de novo.' }, 400);

  const cat = await catalogo();
  const ids = Array.isArray(b.servicos) ? [...new Set(b.servicos.map(String))].slice(0, 6) : [];
  const svcs = ids.map(id => cat.servicos.find(s => s.id === id && !s.orcamento));
  if (!svcs.length || svcs.some(s => !s)) return json({ erro: 'Escolha os serviços de novo.' }, 400);
  const pro = b.pro === 'any' ? null : String(b.pro || '');
  if (pro && !cat.profissionais.some(p => p.id === pro)) return json({ erro: 'Profissional não encontrada.' }, 400);
  const duracao = svcs.reduce((a, s) => a + s.duracao_min, 0);
  const total = svcs.reduce((a, s) => a + s.preco_centavos, 0);
  const s = db();

  // Remarcação: confere o agendamento antigo e o prazo
  let antigo = null;
  if (b.remarcar) {
    const { data } = await s.from('agendamentos').select('id,status,inicio,cliente_id').eq('codigo', String(b.remarcar)).maybeSingle();
    if (!data || data.status !== 'confirmado') return json({ erro: 'Esse agendamento não pode mais ser remarcado.' }, 400);
    if (new Date(data.inicio) - Date.now() < cat.config.cancelar_ate_horas * 3600000)
      return json({ erro: `Remarcação só até ${cat.config.cancelar_ate_horas}h antes. Fale com o salão pelo WhatsApp.` }, 400);
    antigo = data;
  }

  const occ = await ocupados(b.data, b.data);
  const slot = horariosLivres({ data: b.data, duracao, servicoIds: ids, proId: pro, cat, ocupados: occ, ignorarId: antigo?.id }).find(h => h.min === b.min);
  if (!slot) return json({ erro: 'Esse dia ou horário não está aberto para agendamento. Escolha outro.', ocupado: true }, 400);
  if (!slot.pros.length) return json({ erro: 'Esse horário acabou de ser ocupado. Escolha outro.', ocupado: true }, 409);

  let cli;
  if (antigo) {
    cli = (await s.from('clientes').select('*').eq('id', antigo.cliente_id).single()).data;
  } else {
    // Cliente: o telefone identifica. Atualiza os dados que vierem preenchidos.
    const { data: existente } = await s.from('clientes').select('*').eq('telefone', tel).maybeSingle();
    const dados = { nome, telefone: tel };
    if (email) dados.email = email;
    if (aniv) dados.aniversario = aniv;
    if (b.cadastro) { dados.cadastro = true; dados.aceita_promocoes = !!b.promocoes; dados.aceitou_privacidade_em = new Date().toISOString(); }
    // Cliente que já existe: não troca o nome nem dados já salvos (outra pessoa poderia digitar o telefone dela)
    if (existente) { delete dados.nome; if (existente.email) delete dados.email; if (existente.aniversario) delete dados.aniversario; }
    cli = existente
      ? (await s.from('clientes').update(dados).eq('id', existente.id).select().single()).data
      : (await s.from('clientes').insert(dados).select().single()).data;
    if (!cli) return json({ erro: 'Não deu para salvar seus dados. Tente de novo.' }, 500);
    // Ninguém reserva 10 horários "por garantia"
    const { count: futuros } = await s.from('agendamentos').select('id', { count: 'exact', head: true })
      .eq('cliente_id', cli.id).eq('status', 'confirmado').gt('inicio', new Date().toISOString());
    if ((futuros || 0) >= MAX_FUTUROS)
      return json({ erro: `Esse WhatsApp já tem ${MAX_FUTUROS} horários marcados. Para marcar mais, fale com o salão pelo WhatsApp.` }, 400);
  }
  const { count: faltas } = await s.from('agendamentos').select('id', { count: 'exact', head: true }).eq('cliente_id', cli.id).eq('status', 'faltou');
  const sinal = sinalExigido({ duracao, total, faltas: faltas || 0, config: cat.config });
  const inicio = instante(b.data, b.min), fim = new Date(inicio.getTime() + duracao * 60000);

  // Se antigo está sendo remarcado, libera o horário dele antes (volta se der errado)
  if (antigo) await s.from('agendamentos').update({ status: 'cancelado', cancelado_em: new Date().toISOString() }).eq('id', antigo.id);

  const candidatos = pro ? [pro] : escolhePro(slot.pros, occ, b.data, cat);
  let novo = null, erro = null;
  for (const p of candidatos) {
    const r = await s.from('agendamentos').insert({
      cliente_id: cli.id, profissional_id: p, inicio: inicio.toISOString(), fim: fim.toISOString(),
      servicos: svcs.map(x => ({ id: x.id, nome: x.nome, duracao_min: x.duracao_min, preco_centavos: x.preco_centavos, a_partir_de: x.a_partir_de })),
      total_centavos: total, a_partir_de: svcs.some(x => x.a_partir_de), sinal_centavos: sinal,
      sem_preferencia: !pro, remarcado_de: antigo?.id ?? null,
    }).select('codigo,profissional_id,inicio,fim').single();
    if (!r.error) { novo = r.data; break; }
    erro = r.error;
    if (r.error.code !== '23P01') break; // 23P01 = a trava pegou: alguém marcou no mesmo instante
  }
  if (!novo) {
    if (antigo) await s.from('agendamentos').update({ status: 'confirmado', cancelado_em: null }).eq('id', antigo.id);
    if (erro?.code === '23P01') return json({ erro: 'Esse horário acabou de ser ocupado. Escolha outro.', ocupado: true }, 409);
    console.error('agendar', erro);
    return json({ erro: 'Não deu para agendar agora. Tente de novo em instantes.' }, 500);
  }
  const p = cat.profissionais.find(x => x.id === novo.profissional_id);
  return json({
    codigo: novo.codigo, profissional: p.nome, semPreferencia: !pro,
    ...local(novo.inicio), duracao, total, aPartirDe: svcs.some(x => x.a_partir_de), sinal,
    servicos: svcs.map(x => x.nome), cliente: antigo ? cli.nome.split(' ')[0] : nome,
  });
}
