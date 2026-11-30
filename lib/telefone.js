const DDD = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));

export function telDigitos(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  if (d.length > 10 && d.startsWith('0')) d = d.slice(1);
  return d;
}

// Devolve '' se o número é um celular brasileiro plausível, senão a mensagem de erro.
export function telErro(v) {
  const d = telDigitos(v);
  if (!d) return 'Escreva seu WhatsApp com DDD.';
  if (d.length !== 11) return 'O número precisa ter DDD + 9 dígitos, por exemplo (61) 98486-3710.';
  if (!DDD.has(d.slice(0, 2))) return 'O DDD ' + d.slice(0, 2) + ' não existe. Confira os dois primeiros números.';
  const n = d.slice(2);
  if (n[0] !== '9') return 'Celular começa com 9 depois do DDD, por exemplo (61) 9 8486-3710.';
  const r = n.slice(1);
  if (/^(\d)\1+$/.test(r) || '0123456789'.includes(r) || '9876543210'.includes(r)) return 'Esse número não parece verdadeiro. Escreva o seu WhatsApp de uso.';
  return '';
}

export function telFormata(v) {
  const d = telDigitos(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
