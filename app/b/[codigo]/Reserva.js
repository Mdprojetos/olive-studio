'use client';
import { useEffect, useState } from 'react';
import { brl, hhmm, dataLonga, duracaoTxt } from '@/lib/tempo';
import { SALAO, waLink } from '@/lib/salao';

export default function Reserva({ codigo }) {
  const [a, setA] = useState(null);
  const [erro, setErro] = useState('');
  const [pergunta, setPergunta] = useState(false);
  const [certeza, setCerteza] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    fetch(`/api/reserva/${codigo}`).then(r => r.json()).then(j => j.erro ? setErro(j.erro) : setA(j)).catch(() => setErro('Sem conexão. Tente de novo.'));
  }, [codigo]);

  async function acao(acao) {
    setOcupado(true); setErro('');
    try {
      const r = await fetch(`/api/reserva/${codigo}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao }) });
      const j = await r.json();
      if (!r.ok) setErro(j.erro); else { setA(j); setPergunta(false); setCerteza(false); }
    } catch { setErro('Sem conexão. Tente de novo.'); }
    finally { setOcupado(false); }
  }

  let corpo;
  if (!a) corpo = erro ? <><h2>Não encontramos</h2><p className="err">{erro}</p><a className="ghost" href={waLink('Olá! Preciso de ajuda com meu agendamento.')}>Falar com o salão</a></> : <p className="muted">Carregando…</p>;
  else if (a.status === 'cancelado') corpo = <>
    <div className="okmsg"><b>Atendimento cancelado</b><p>O horário de {dataLonga(a.data)}, às {hhmm(a.min)}, foi liberado.</p></div>
    <a className="cta" href="/agendar">Agendar outro horário</a>
    <a className="ghost" href="/">Voltar ao site</a>
  </>;
  else {
    const pagto = a.sinal && a.pago >= a.sinal ? `Sinal pago · falta ${brl(Math.max(a.total - a.pago, 0))} no salão` : a.sinal ? `Sinal de ${brl(a.sinal)} pendente` : `Pagamento no salão · ${a.aPartirDe ? 'a partir de ' : ''}${brl(a.total)}`;
    corpo = <>
      <h2>{a.cliente ? `${a.cliente}, seu horário` : 'Seu horário'}</h2>
      <div className="summary">
        <div><span>Quando</span><span>{dataLonga(a.data)}, {hhmm(a.min)}</span></div>
        <div><span>Serviço</span><span>{a.servicos.join(' + ')}</span></div>
        <div><span>Com</span><span>{a.profissional}</span></div>
        <div><span>Duração</span><span>{duracaoTxt(a.duracao)}</span></div>
        <div><span>Pagamento</span><span>{pagto}</span></div>
      </div>
      {a.status === 'confirmado' && <>
        {a.confirmado ? <p className="summary" style={{ margin: 0 }}>✓ Presença confirmada. Obrigada!</p>
          : <button className="cta" disabled={ocupado} onClick={() => acao('confirmar')}>Confirmo presença</button>}
        {a.podeMudar && !pergunta && <button className="ghost" onClick={() => setPergunta(true)}>Preciso cancelar ou remarcar</button>}
        {pergunta && !certeza && <div className="card" style={{ display: 'grid', gap: 8 }}>
          <b>Cancelar ou remarcar?</b>
          <a className="ghost" href={`/agendar?remarcar=${codigo}`}>Remarcar para outro dia</a>
          <button className="ghost" onClick={() => setCerteza(true)}>Cancelar o atendimento</button>
          <button className="back" onClick={() => setPergunta(false)}>Deixa como está</button>
        </div>}
        {certeza && <div className="card" style={{ display: 'grid', gap: 8 }}>
          <b>Tem certeza? O horário fica livre para outra cliente.</b>
          <button className="cta" style={{ background: 'var(--bad)' }} disabled={ocupado} onClick={() => acao('cancelar')}>Sim, cancelar</button>
          <button className="back" onClick={() => { setCerteza(false); setPergunta(false); }}>Não, manter</button>
        </div>}
        {!a.podeMudar && <p className="legend">Faltam menos de {a.horas}h. Para mudar, fale com o salão pelo WhatsApp.</p>}
      </>}
      {a.status === 'concluido' && <p className="summary" style={{ margin: 0 }}>Atendimento concluído. Obrigada pela visita!</p>}
      <p className="err" role="alert">{erro}</p>
      <a className="ghost" href={SALAO.mapa} target="_blank" rel="noopener">Ver no mapa</a>
      <a className="ghost" href={waLink('Olá! Tenho uma dúvida sobre meu agendamento.')} target="_blank" rel="noopener">WhatsApp do salão</a>
    </>;
  }
  return (
    <main className="shell">
      <header className="head"><div className="brand"><a href="/">Olive Studio</a><small>Meu agendamento</small></div></header>
      <section className="body" aria-live="polite">{corpo}</section>
    </main>
  );
}
