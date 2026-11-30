// Brasília (America/Sao_Paulo) não tem horário de verão desde 2019: sempre UTC-3.
export const TZ_OFFSET = '-03:00';
const OFF_MS = 3 * 3600 * 1000;

export const pad = n => String(n).padStart(2, '0');
export const hhmm = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);

// 'AAAA-MM-DD' de hoje no horário de Brasília
export function hojeBR(agora = Date.now()) {
  return new Date(agora - OFF_MS).toISOString().slice(0, 10);
}
export function somaDias(data, n) {
  const d = new Date(data + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function diaSemana(data) {
  return new Date(data + 'T12:00:00Z').getUTCDay();
}
export function validaData(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return false;
  const d = new Date(data + 'T12:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === data;
}
// data + minutos do dia -> Date (instante real)
export function instante(data, min) {
  return new Date(`${data}T${hhmm(min)}:00${TZ_OFFSET}`);
}
// instante -> { data, min } em Brasília
export function local(ts) {
  const d = new Date(new Date(ts).getTime() - OFF_MS);
  return { data: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const DIAS_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function dataLonga(data) {
  const [, m, d] = data.split('-').map(Number);
  return `${DIAS[diaSemana(data)]}, ${d} de ${MESES[m - 1]}`;
}
export function dataCurta(data) {
  const [, m, d] = data.split('-');
  return `${d}/${m}`;
}
export const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const duracaoTxt = m => (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? pad(m % 60) : '') : m + ' min');
