// Regras de disponibilidade. Usado pelo servidor (fonte da verdade).
import { instante, local, diaSemana, somaDias, hojeBR } from './tempo.js';

const sobrepoe = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

// Monta os horários livres de um dia.
// cat: { horarios, config, profissionais, habilita: Map(proId -> Set(servicoIds)) }
// ocupados: [{ profissional_id|null, inicio, fim }] (agendamentos não cancelados + bloqueios; null = salão todo)
// Retorna [{ min, pros: [proIds livres] }]
export function horariosLivres({ data, duracao, servicoIds, proId, cat, ocupados, agora = Date.now(), ignorarId = null }) {
  const h = cat.horarios.find(x => x.dia_semana === diaSemana(data));
  if (!h || duracao <= 0) return [];
  const { config } = cat;
  const hoje = hojeBR(agora);
  if (data <= hoje && data !== hoje) return [];
  if (data > somaDias(hoje, config.dias_a_frente)) return [];
  const limite = agora + config.antecedencia_min * 60000;
  const pros = cat.profissionais.filter(p => p.ativo && (!proId || p.id === proId) && servicoIds.every(s => cat.habilita.get(p.id)?.has(s)));
  const occ = ocupados.filter(o => o.id !== ignorarId).map(o => ({ pro: o.profissional_id, a: new Date(o.inicio).getTime(), b: new Date(o.fim).getTime() }));
  const out = [];
  for (let m = h.abre_min; m + duracao <= h.fecha_min; m += config.intervalo_min) {
    const a = instante(data, m).getTime(), b = a + duracao * 60000;
    if (a < limite) continue;
    const livres = pros.filter(p => !occ.some(o => (o.pro === null || o.pro === p.id) && sobrepoe(a, b, o.a, o.b))).map(p => p.id);
    out.push({ min: m, pros: livres });
  }
  return out;
}

// Para "Sem preferência": quem tem menos atendimentos no dia; empate -> ordem da equipe
export function escolhePro(livres, ocupados, data, cat) {
  const conta = id => ocupados.filter(o => o.profissional_id === id && o.tipo === 'agendamento' && local(o.inicio).data === data).length;
  const ordem = id => cat.profissionais.findIndex(p => p.id === id);
  return [...livres].sort((x, y) => conta(x) - conta(y) || ordem(x) - ordem(y));
}

// Sinal: serviço(s) acima do limite ou cliente com faltas
export function sinalExigido({ duracao, total, faltas, config }) {
  if (duracao > config.sinal_acima_min || faltas >= config.faltas_para_sinal) return Math.round(total * config.sinal_pct / 100);
  return 0;
}
