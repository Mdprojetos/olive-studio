'use client';
import { useEffect, useMemo, useState } from 'react';
import { brl, duracaoTxt, hhmm, dataLonga, DIAS_CURTO, MESES, diaSemana, instante } from '@/lib/tempo';
import { telErro, telFormata, telDigitos } from '@/lib/telefone';
import { SALAO, waLink, iniciais } from '@/lib/salao';

const PASSOS = ['Serviço', 'Profissional', 'Dia e horário', 'Seus dados', 'Confirmar'];
const precoTxt = s => (s.orcamento ? 'Orçamento' : (s.a_partir_de ? 'a partir de ' : '') + brl(s.preco_centavos));

export default function Agendar({ servicos, profissionais, config, inicial, remarcar }) {
  const [passo, setPasso] = useState(remarcar ? 1 : (inicial ? 0 : -1));
  const [cadForm, setCadForm] = useState(false);
  const [cad, setCad] = useState(null); // dados do cadastro feito agora
  const [sel, setSel] = useState(() => new Set(servicos.some(s => s.id === inicial && !s.orcamento) ? [inicial] : []));
  const [pro, setPro] = useState(null);
  const [disp, setDisp] = useState(null); // { duracao, dias }
  const [dia, setDia] = useState(null);
  const [min, setMin] = useState(null);
  const [form, setForm] = useState({ nome: '', telefone: '', email: '', aniversario: '', privacidade: false, promocoes: false, site: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(null);
  const [antigo, setAntigo] = useState(null);
  const [espera, setEspera] = useState({ data: '', periodo: 'qualquer', ok: false });

  const itens = servicos.filter(s => sel.has(s.id));
  const duracao = itens.reduce((a, s) => a + s.duracao_min, 0);
  const total = itens.reduce((a, s) => a + s.preco_centavos, 0);
  const aPartir = itens.some(s => s.a_partir_de);
  const prosAptos = profissionais.filter(p => itens.every(s => p.faz.includes(s.id)));

  // Remarcar: carrega o agendamento atual
  useEffect(() => {
    if (!remarcar) return;
    fetch(`/api/reserva/${remarcar}`).then(r => r.json()).then(a => {
      if (a.erro || !a.podeMudar) { setErro(a.erro || `Esse agendamento não pode mais ser remarcado pelo site (só até ${config.cancelar_ate_horas}h antes).`); setPasso(-3); return; }
      setAntigo(a); setSel(new Set(a.servicoIds));
    }).catch(() => { setErro('Sem conexão. Tente de novo.'); setPasso(-3); });
  }, [remarcar, config.cancelar_ate_horas]);

  // Carrega dias e horários livres quando chega no passo 2
  useEffect(() => {
    if (passo !== 2) return;
    setDisp(null);
    const q = new URLSearchParams({ servicos: [...sel].join(','), pro: pro || 'any' });
    if (remarcar) q.set('remarcar', remarcar);
    fetch('/api/disponibilidade?' + q).then(r => r.json()).then(d => {
      if (d.erro) { setErro(d.erro); return; }
      setDisp(d);
    }).catch(() => setErro('Sem conexão. Tente de novo.'));
  }, [passo, sel, pro, remarcar]);

  const diaInfo = disp?.dias.find(d => d.data === dia);
  const voltar = () => { setErro(''); if (passo === 10) setPasso(2); else if (passo === -1 && cadForm) setCadForm(false); else if (passo === 4 && cad) setPasso(2); else setPasso(p => p - 1); };

  async function confirmar() {
    setErro(''); setEnviando(true);
    try {
      const dados = cad || form;
      const r = await fetch('/api/agendar', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...dados, cadastro: !!cad, servicos: [...sel], pro: pro || 'any', data: dia, min, remarcar: remarcar || undefined }),
      });
      const j = await r.json();
      if (!r.ok) {
        setErro(j.erro || 'Não deu para agendar.');
        if (j.ocupado) { setMin(null); setPasso(2); }
        return;
      }
      setFeito(j); setPasso(5);
      window.scrollTo(0, 0);
    } catch { setErro('Sem conexão. Tente de novo.'); }
    finally { setEnviando(false); }
  }

  let titulo = passo === 10 ? 'Lista de espera' : passo < 0 ? 'Antes de começar' : passo < 5 ? `Passo ${passo + 1} de 5 · ${PASSOS[passo]}` : remarcar ? 'Remarcado' : 'Agendamento concluído';
  if (remarcar && passo >= 0 && passo < 5 && passo !== 10) titulo = 'Remarcar · ' + PASSOS[passo];

  let corpo = null, rodape = null;
  const podeVoltar = (passo >= 0 && passo < 5 && !(remarcar && passo === 1)) || (passo === -1 && cadForm) || (passo === 10 && !espera.ok);

  if (passo === -3) {
    corpo = <><h2>Não foi possível remarcar</h2><p className="err">{erro}</p>
      <a className="cta" href={waLink('Olá! Preciso remarcar meu horário.')}>Falar com o salão no WhatsApp</a></>;
  } else if (passo === -1 && !cadForm) {
    corpo = <>
      <h2>Olá! Vamos agendar seu horário</h2>
      <p className="muted" style={{ margin: 0 }}>Com cadastro, seus dados ficam salvos e os próximos agendamentos são mais rápidos.</p>
      <button className="opt" onClick={() => setCadForm(true)}><span><b>Criar meu cadastro</b><small>Nome e WhatsApp, leva 30 segundos</small></span><span className="price">→</span></button>
      <button className="opt" onClick={() => setPasso(0)}><span><b>Agendar sem cadastro</b><small>Você informa seus dados no final</small></span><span className="price">→</span></button>
    </>;
  } else if (passo === -1) {
    corpo = <>
      <h2>Criar cadastro</h2>
      <Campos form={form} setForm={setForm} cadastro />
      <p className="err" role="alert">{erro}</p>
    </>;
    rodape = <button className="cta" onClick={() => {
      const e = validar(form, true); if (e) { setErro(e); return; }
      setErro(''); setCad({ ...form }); setCadForm(false); setPasso(0);
    }}>Criar cadastro e continuar</button>;
  } else if (passo === 0) {
    corpo = <>
      {cad && <p className="summary" style={{ margin: 0 }}>Cadastro pronto. Olá, {cad.nome.trim().split(' ')[0]}!</p>}
      <h2>Escolha os serviços</h2>
      <p className="legend">Pode marcar mais de um. Eles são feitos em sequência, no mesmo horário.</p>
      {servicos.map(s => s.orcamento
        ? <a key={s.id} className="opt" href={waLink(`Olá! Quero um orçamento para ${s.nome}.`)} target="_blank" rel="noopener"><span><b>{s.nome}</b><small>Pedido de orçamento pelo WhatsApp</small></span><span className="price">Orçamento</span></a>
        : <button key={s.id} className="opt" aria-pressed={sel.has(s.id)} onClick={() => setSel(v => { const n = new Set(v); n.has(s.id) ? n.delete(s.id) : n.add(s.id); return n; })}>
            <span className="opt-l"><span className="box" aria-hidden="true">{sel.has(s.id) ? '✓' : ''}</span><span><b>{s.nome}</b><small>{duracaoTxt(s.duracao_min)}{s.a_partir_de ? ' · valor final na avaliação' : ''}</small></span></span>
            <span className="price">{precoTxt(s)}</span>
          </button>)}
    </>;
    rodape = <button className="cta" disabled={!itens.length} onClick={() => { setPro(null); setDia(null); setMin(null); setPasso(1); }}>
      {itens.length ? `Continuar · ${duracaoTxt(duracao)} · ${aPartir ? 'a partir de ' : ''}${brl(total)}` : 'Escolha pelo menos um serviço'}
    </button>;
  } else if (passo === 1) {
    corpo = <>
      {antigo && <p className="summary" style={{ margin: 0 }}>Seu horário atual: <b>{dataLonga(antigo.data)}, {hhmm(antigo.min)}</b>. Ele só é liberado quando você confirmar o novo.</p>}
      <h2>Com quem?</h2>
      {prosAptos.length > 1 && <button className="opt" onClick={() => { setPro(null); setDia(null); setMin(null); setPasso(2); }}>
        <span className="opt-l"><span className="avatar" style={{ background: 'var(--muted)' }}>?</span><span><b>Sem preferência</b><small>Mostra todos os horários livres</small></span></span>
      </button>}
      {prosAptos.map(p => <button key={p.id} className="opt" onClick={() => { setPro(p.id); setDia(null); setMin(null); setPasso(2); }}>
        <span className="opt-l"><span className="avatar" style={{ background: p.cor }}>{iniciais(p.nome)}</span><span><b>{p.nome}</b><small>{p.papel}</small></span></span>
      </button>)}
      {!prosAptos.length && <p className="alert">Nenhuma profissional faz todos esses serviços juntos. Volte e escolha menos serviços, ou fale com o salão.</p>}
    </>;
  } else if (passo === 2) {
    corpo = <>
      <h2>Escolha o dia</h2>
      {!disp && !erro && <p className="muted">Carregando horários…</p>}
      {erro && <p className="err" role="alert">{erro}</p>}
      {disp && <>
        <div className="days" role="group" aria-label="Dias">
          {disp.dias.map(d => {
            const livre = d.horarios.some(h => h.livre);
            const st = !d.aberto ? 'Fechado' : !livre ? 'Lotado' : '';
            const [, m, dd] = d.data.split('-').map(Number);
            return <button key={d.data} className="day" disabled={!!st} aria-pressed={dia === d.data} onClick={() => { setDia(d.data); setMin(null); setErro(''); }}
              aria-label={`${dataLonga(d.data)}${st ? ', ' + st : ''}`}>
              <small>{DIAS_CURTO[diaSemana(d.data)]}</small><b>{dd}</b><em>{st || MESES[m - 1].slice(0, 3)}</em>
            </button>;
          })}
        </div>
        <p className="legend">A agenda abre até {config.dias_a_frente} dias à frente.</p>
        {diaInfo && <>
          <h2 style={{ fontSize: '1.3rem' }}>Horários de {dataLonga(dia)}</h2>
          <div className="slots">
            {diaInfo.horarios.map(h => <button key={h.min} className="slot" disabled={!h.livre} aria-pressed={min === h.min} onClick={() => setMin(h.min)}
              aria-label={`${hhmm(h.min)}${h.livre ? '' : ', ocupado'}`}>{hhmm(h.min)}</button>)}
          </div>
          <p className="legend">Duração: {duracaoTxt(disp.duracao)}. Horários riscados já estão ocupados.</p>
        </>}
        {!remarcar && <button className="ghost" onClick={() => { setErro(''); setEspera(e => ({ ...e, ok: false, data: dia || disp.dias.find(d => d.aberto && !d.horarios.some(h => h.livre))?.data || '' })); setPasso(10); }}>
          Não achou um horário bom? Entrar na lista de espera</button>}
      </>}
    </>;
    rodape = <button className="cta" disabled={min === null} onClick={() => { setErro(''); setPasso(cad || remarcar ? 4 : 3); }}>
      {min === null ? 'Escolha o dia e o horário' : `Continuar · ${dataLonga(dia)}, ${hhmm(min)}`}
    </button>;
  } else if (passo === 10 && espera.ok) {
    corpo = <>
      <div className="okmsg"><b>Você está na lista de espera!</b>
        <p>Se abrir um horário em {dataLonga(espera.data)}, o salão te chama no WhatsApp. Quem responder primeiro fica com a vaga.</p></div>
      <div className="actions"><a className="ghost" href="/">Voltar ao site</a></div>
    </>;
  } else if (passo === 10) {
    const dados = cad || form;
    const abertos = (disp?.dias || []).filter(d => d.aberto && d.data > (disp?.dias[0]?.data || ''));
    corpo = <>
      <h2>Lista de espera</h2>
      <p className="legend">Se alguém cancelar no dia que você quer, o salão te avisa pelo WhatsApp.</p>
      <div><label htmlFor="e-dia">Dia</label>
        <select id="e-dia" value={espera.data} onChange={e => setEspera(v => ({ ...v, data: e.target.value }))}>
          <option value="">Escolha o dia</option>
          {abertos.map(d => <option key={d.data} value={d.data}>{dataLonga(d.data)}{d.horarios.some(h => h.livre) ? '' : ' (lotado)'}</option>)}
        </select></div>
      <div><span style={{ fontWeight: 600, fontSize: '.9rem', display: 'block', marginBottom: 4 }}>Período</span>
        <div className="seg" role="group" aria-label="Período">{[['manha', 'Manhã'], ['tarde', 'Tarde'], ['qualquer', 'Qualquer horário']].map(([k, t]) =>
          <button key={k} type="button" aria-pressed={espera.periodo === k} onClick={() => setEspera(v => ({ ...v, periodo: k }))}>{t}</button>)}</div></div>
      {!cad && <Campos form={form} setForm={setForm} semEmail />}
      <p className="err" role="alert">{erro}</p>
    </>;
    rodape = <button className="cta" disabled={enviando} onClick={async () => {
      if (!espera.data) { setErro('Escolha o dia.'); return; }
      const e = validar({ ...dados, email: '', aniversario: '' }, false); if (e) { setErro(e); return; }
      setErro(''); setEnviando(true);
      try {
        const r = await fetch('/api/espera', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nome: dados.nome, telefone: dados.telefone, site: dados.site, data: espera.data, periodo: espera.periodo, servicos: [...sel], pro: pro || null }) });
        const j = await r.json();
        if (!r.ok) setErro(j.erro || 'Não deu para salvar.'); else setEspera(v => ({ ...v, ok: true }));
      } catch { setErro('Sem conexão. Tente de novo.'); } finally { setEnviando(false); }
    }}>{enviando ? 'Salvando…' : 'Entrar na lista de espera'}</button>;
  } else if (passo === 3) {
    corpo = <>
      <h2>Seus dados</h2>
      <Campos form={form} setForm={setForm} />
      <p className="err" role="alert">{erro}</p>
    </>;
    rodape = <button className="cta" onClick={() => { const e = validar(form, false); if (e) { setErro(e); return; } setErro(''); setPasso(4); }}>Continuar</button>;
  } else if (passo === 4) {
    const exigeSinal = duracao > config.sinal_acima_min;
    const sinal = Math.round(total * config.sinal_pct / 100);
    const p = profissionais.find(x => x.id === pro);
    corpo = <>
      <h2>Confira e confirme</h2>
      <div className="summary">
        <div><span>Serviço</span><span>{itens.map(s => s.nome).join(' + ')}</span></div>
        <div><span>Profissional</span><span>{p ? p.nome : 'Sem preferência'}</span></div>
        <div><span>Quando</span><span>{dataLonga(dia)}, {hhmm(min)}</span></div>
        <div><span>Duração</span><span>{duracaoTxt(duracao)}</span></div>
        <div><span>Valor</span><span>{aPartir ? 'a partir de ' : ''}{brl(total)}</span></div>
      </div>
      <h3 style={{ fontFamily: 'var(--sans)', fontSize: '1rem', fontWeight: 700 }}>Pagamento</h3>
      <div className="opt" aria-pressed="true" style={{ cursor: 'default' }}><span><b>Pagar no salão</b><small>Pix, cartão ou dinheiro no dia do atendimento</small></span></div>
      <div className="opt" style={{ opacity: .55, cursor: 'default' }}><span><b>Pagar agora pelo site</b><small>Pix ou cartão · em breve</small></span></div>
      {exigeSinal && <p className="alert">Serviços acima de {duracaoTxt(config.sinal_acima_min)} pedem um sinal de {config.sinal_pct}% ({brl(sinal)}) para garantir o horário. O salão vai te mandar o Pix do sinal pelo WhatsApp.</p>}
      <p className="legend">Pode cancelar ou remarcar até {config.cancelar_ate_horas}h antes, pelo link que você vai receber.</p>
      <p className="err" role="alert">{erro}</p>
    </>;
    rodape = <button className="cta" disabled={enviando} onClick={confirmar}>{enviando ? 'Confirmando…' : remarcar ? 'Confirmar novo horário' : 'Confirmar agendamento'}</button>;
  } else if (passo === 5 && feito) {
    const ini = instante(feito.data, feito.min), fim = new Date(ini.getTime() + feito.duracao * 60000);
    const z = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Olive Studio · ' + feito.servicos.join(' + '))}&dates=${z(ini)}/${z(fim)}&details=${encodeURIComponent('Com ' + feito.profissional + '. Para cancelar ou remarcar: ' + location.origin + '/b/' + feito.codigo)}&location=${encodeURIComponent(SALAO.endereco)}`;
    corpo = <>
      <div className="okmsg"><b>{remarcar ? 'Horário remarcado!' : 'Agendamento concluído!'}</b>
        <p>{feito.cliente.split(' ')[0]}, te esperamos {dataLonga(feito.data)}, às {hhmm(feito.min)}, com {feito.profissional}.{feito.semPreferencia ? ' Ela foi escolhida para você porque está livre nesse horário.' : ''}</p></div>
      <div className="summary">
        <div><span>Serviço</span><span>{feito.servicos.join(' + ')}</span></div>
        <div><span>Valor</span><span>{feito.aPartirDe ? 'a partir de ' : ''}{brl(feito.total)}</span></div>
        <div><span>Pagamento</span><span>{feito.sinal ? `Sinal de ${brl(feito.sinal)} pelo WhatsApp` : 'No salão'}</span></div>
      </div>
      <p className="legend">Guarde o link abaixo: por ele você confirma presença, cancela ou remarca até {config.cancelar_ate_horas}h antes. Dois dias antes você também recebe um lembrete no WhatsApp.</p>
      <div className="actions">
        <a className="cta" href={`/b/${feito.codigo}`}>Ver meu agendamento</a>
        <a className="ghost" href={gcal} target="_blank" rel="noopener">Adicionar ao Google Agenda</a>
        <a className="ghost" href={SALAO.mapa} target="_blank" rel="noopener">Ver no mapa</a>
        <a className="ghost" href="/">Voltar ao site</a>
      </div>
    </>;
  }

  return (
    <main className="shell">
      <header className="head">
        <div className="brand"><a href="/">Olive Studio</a><small>Agendamento online</small></div>
        {passo >= 0 && passo < 5 && <div className="steps" aria-hidden="true">{PASSOS.map((_, i) => <span key={i} className={i <= passo ? 'on' : ''} />)}</div>}
        <div className="step-label">{titulo}</div>
      </header>
      <section className="body" aria-live="polite">
        {podeVoltar && <button className="back" onClick={voltar}>← Voltar</button>}
        {corpo}
      </section>
      {rodape && <footer className="foot">{rodape}</footer>}
    </main>
  );
}

function validar(f, cadastro) {
  if (f.nome.trim().length < 2) return 'Escreva seu nome.';
  const te = telErro(f.telefone); if (te) return te;
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'Confira o e-mail.';
  if (f.aniversario && !/^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])$/.test(f.aniversario)) return 'Escreva o aniversário como dia/mês, por exemplo 15/03. Ou deixe em branco.';
  if (cadastro && !f.privacidade) return 'Para criar o cadastro, aceite a política de privacidade.';
  return '';
}

function Campos({ form, setForm, cadastro, semEmail }) {
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return <>
    <div><label htmlFor="f-nome">Nome</label><input id="f-nome" type="text" autoComplete="name" value={form.nome} onChange={set('nome')} maxLength={80} /></div>
    <div><label htmlFor="f-tel">WhatsApp</label><input id="f-tel" type="tel" inputMode="numeric" autoComplete="tel" placeholder="(61) 90000-0000" value={form.telefone}
      onChange={e => setForm(f => ({ ...f, telefone: telFormata(e.target.value) }))} /></div>
    {!semEmail && <div><label htmlFor="f-email">E-mail (opcional)</label><input id="f-email" type="email" autoComplete="email" value={form.email} onChange={set('email')} maxLength={120} /></div>}
    {cadastro && <>
      <div><label htmlFor="f-aniv">Aniversário (opcional)</label><input id="f-aniv" type="text" inputMode="numeric" placeholder="dd/mm" maxLength={5} value={form.aniversario}
        onChange={e => { const d = e.target.value.replace(/\D/g, '').slice(0, 4); setForm(f => ({ ...f, aniversario: d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d })); }} />
        <small className="muted">Para receber um mimo no seu mês.</small></div>
      <label className="check"><input type="checkbox" checked={form.privacidade} onChange={set('privacidade')} /> <span>Li e aceito a <a className="inline-link" href="/privacidade" target="_blank" rel="noopener">política de privacidade</a>: meus dados são usados só para agendamentos no Olive Studio.</span></label>
      <label className="check"><input type="checkbox" checked={form.promocoes} onChange={set('promocoes')} /> Quero receber promoções e o mimo de aniversário pelo WhatsApp (opcional).</label>
    </>}
    {!cadastro && <p className="legend">Seus dados são usados só para o agendamento. <a className="inline-link" href="/privacidade" target="_blank" rel="noopener">Política de privacidade</a></p>}
    <div className="hp" aria-hidden="true"><label htmlFor="f-site">Site</label><input id="f-site" type="text" tabIndex={-1} autoComplete="off" value={form.site} onChange={set('site')} /></div>
  </>;
}
