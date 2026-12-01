import { test } from 'node:test';
import assert from 'node:assert/strict';
import { telErro } from './telefone.js';
import { horariosLivres, sinalExigido } from './agenda.js';
import { instante, hojeBR, somaDias } from './tempo.js';

test('telefone', () => {
  assert.equal(telErro('(61) 98153-2744'), '');
  assert.match(telErro('(20) 98153-2744'), /DDD 20/);
  assert.match(telErro('(61) 88153-2744'), /começa com 9/);
  assert.match(telErro('(61) 99999-9999'), /verdadeiro/);
});

test('horários respeitam duração, ocupados e bloqueios', () => {
  const agora = new Date('2026-12-01T12:00:00-03:00').getTime(); // terça
  const data = '2026-12-04'; // sexta
  const cat = {
    horarios: [{ dia_semana: 5, abre_min: 540, fecha_min: 1140 }],
    config: { dias_a_frente: 30, antecedencia_min: 120, intervalo_min: 30 },
    profissionais: [{ id: 'a', ativo: true }, { id: 'b', ativo: true }],
    habilita: new Map([['a', new Set(['corte'])], ['b', new Set(['corte'])]]),
  };
  const ocupados = [
    { profissional_id: 'a', inicio: instante(data, 600), fim: instante(data, 660) },
    { profissional_id: null, inicio: instante(data, 780), fim: instante(data, 840) }, // salão todo
  ];
  const hs = horariosLivres({ data, duracao: 60, servicoIds: ['corte'], proId: null, cat, ocupados, agora });
  const at = m => hs.find(h => h.min === m).pros;
  assert.deepEqual(at(570), ['b']);       // 9:30–10:30 bate com 10:00 da "a"
  assert.deepEqual(at(660), ['a', 'b']);  // 11:00 livre
  assert.deepEqual(at(780), []);          // bloqueio do salão
  assert.equal(hs.at(-1).min, 1080);      // último início cabe até 19:00
  assert.deepEqual(horariosLivres({ data: '2026-12-01', duracao: 60, servicoIds: ['corte'], cat, ocupados: [], agora }), []); // terça fechado
  assert.deepEqual(horariosLivres({ data: somaDias(hojeBR(agora), 31), duracao: 60, servicoIds: ['corte'], cat, ocupados: [], agora }), []); // além de 30 dias
});

test('sinal', () => {
  const config = { sinal_pct: 30, sinal_acima_min: 120, faltas_para_sinal: 2 };
  assert.equal(sinalExigido({ duracao: 240, total: 45000, faltas: 0, config }), 13500);
  assert.equal(sinalExigido({ duracao: 120, total: 20000, faltas: 0, config }), 0);
  assert.equal(sinalExigido({ duracao: 60, total: 9000, faltas: 2, config }), 2700);
});
