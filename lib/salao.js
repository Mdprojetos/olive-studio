export const SALAO = {
  nome: 'Olive Studio',
  whats: '5561984863710',
  whatsTxt: '(61) 98486-3710',
  endereco: 'QS 102, Conj. 1, Lote 1, Samambaia Sul, Brasília-DF, 72300-601',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Olive+Studio+Edilene+Oliveira+QS+102+Conjunto+1+Samambaia+DF',
};
export const waLink = (txt, numero = SALAO.whats) => `https://wa.me/${numero}?text=${encodeURIComponent(txt)}`;
export const iniciais = n => n.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
