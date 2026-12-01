'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { brl, hhmm, dataLonga, dataCurta, hojeBR, somaDias, diaSemana, local, DIAS_CURTO, MESES, duracaoTxt } from '@/lib/tempo';
import { telFormata } from '@/lib/telefone';
import { waLink } from '@/lib/salao';

let _sb;
const sb = (url, chave) => (_sb ||= createClient(url, chave, { auth: { persistSession: true, autoRefreshToken: true } }));

export default function Painel({ url, chave }) {
  const [sessao, setSessao] = useState(undefined);
  useEffect(() => {
    if (!url || !chave) { setSessao(null); return; }
    const c = sb(url, chave);
    c.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data: sub } = c.auth.onAuthStateChange((_e, s) => setSessao(s));
    return () => sub.subscription.unsubscribe();
  }, [url, chave]);
  if (!url || !chave) return <main className="login"><h1>Painel</h1><p className="err">Faltam as variáveis do Supabase na Vercel.</p></main>;
  if (sessao === undefined) return <main className="login"><p className="muted">Carregando…</p></main>;
  if (!sessao) return <Login cliente={sb(url, chave)} />;
  return <Conteudo token={sessao.access_token} sair={() => sb(url, chave).auth.signOut()} />;
}

function Login({ cliente }) {
  const [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [erro, setErro] = useState(''), [ok, setOk] = useState(false);
  async function entrar(e) {
    e.preventDefault(); setErro(''); setOk(true);
    const { error } = await cliente.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
    if (error) setErro('E-mail ou senha incorretos.');
    setOk(false);
  }
  return <main className="login">
    <h1 style={{ color: 'var(--olive)' }}>Olive Studio · Painel</h1>
    <form onSubmit={entrar} style={{ display: 'grid', gap: 12 }}>
      <div><label htmlFor="l-email">E-mail</label><input id="l-email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></div>
      <div><label htmlFor="l-senha">Senha</label><input id="l-senha" type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></div>
      <p className="err" role="alert">{erro}</p>
      <button className="cta" disabled={ok}>{ok ? 'Entrando…' : 'Entrar'}</button>
    </form>
  </main>;
}

// ---------- utilidades ----------
const segunda = d => somaDias(d, -((diaSemana(d) + 6) % 7));
const nomeCli = a => a.clientes?.nome || (a.cliente_id ? 'Cliente' : 'Cliente (dados apagados)');
const svcTxt = a => a.servicos.map(s => s.nome).join(' + ');
function pagTag(a) {
  if (a.status === 'cancelado') return <span className="tag bad">Cancelado</span>;
  if (a.status === 'faltou') return <span className="tag bad">Faltou</span>;
  const falta = Math.max(a.total_centavos - a.pago_centavos, 0);
  if (a.pago_centavos >= a.total_centavos && a.total_centavos > 0) return <span className="tag ok">Pago · {a.forma_pagamento}</span>;
  if (a.sinal_centavos && a.pago_centavos >= a.sinal_centavos) return <span className="tag">Sinal pago · falta {brl(falta)} no salão</span>;
  if (a.sinal_centavos) return <span className="tag warn">Sinal de {brl(a.sinal_centavos)} pendente</span>;
  return <span className="tag warn">Pagamento no salão · {a.a_partir_de ? 'a partir de ' : ''}{brl(falta)}</span>;
}
function lembreteTxt(a, pro, origem) {
  const { data, min } = local(a.inicio);
  return `Olá, ${nomeCli(a).split(' ')[0]}! Lembrete do seu horário no Olive Studio: ${dataLonga(data)}, às ${hhmm(min)}, ${svcTxt(a)} com ${pro?.nome || 'a equipe'}.\n\nConfirme sua presença ou, se precisar, cancele ou remarque até 24h antes por aqui:\n${origem}/b/${a.codigo}`;
}

function Conteudo({ token, sair }) {
  const [aba, setAba] = useState('hoje');
  const [modo, setModo] = useState('semana');
  const [ref, setRef] = useState(hojeBR());
  const [diaSel, setDiaSel] = useState(hojeBR());
  const [filtro, setFiltro] = useState('todas');
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState(null);
  const detalheRef = useRef(null);
  const hoje = hojeBR();

  const api = useCallback(async (caminho, op = {}) => {
    const r = await fetch(caminho, { ...op, headers: { ...(op.headers || {}), authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw new Error(j.erro || 'Seu e-mail não está liberado no painel.');
    if (!r.ok) throw new Error(j.erro || 'Erro.');
    return j;
  }, [token]);

  // período carregado: semana ou mês atual + hoje+2 (lembretes)
  const periodo = useMemo(() => {
    if (aba === 'agenda' && modo === 'mes') { const [y, m] = ref.split('-'); const de = `${y}-${m}-01`; return [segunda(de), somaDias(segunda(de), 41)]; }
    if (aba === 'agenda') { const de = segunda(ref); return [de, somaDias(de, 6)]; }
    return [hoje, somaDias(hoje, 2)];
  }, [aba, modo, ref, hoje]);

  const carregar = useCallback(() => {
    setErro('');
    api(`/api/painel/agenda?de=${periodo[0]}&ate=${periodo[1]}`).then(setDados).catch(e => setErro(e.message));
  }, [api, periodo]);
  useEffect(() => { carregar(); }, [carregar]);

  async function acao(a, acao, extra = {}) {
    try { await api('/api/painel/agendamento', { method: 'POST', body: JSON.stringify({ id: a.id, acao, ...extra }) }); carregar(); }
    catch (e) { alertaErro(e.message); }
  }
  const [aviso, setAviso] = useState('');
  const alertaErro = m => { setAviso(m); setTimeout(() => setAviso(''), 5000); };

  if (erro) return <main className="login"><h1>Painel</h1><p className="err">{erro}</p><button className="ghost" onClick={sair}>Sair</button></main>;

  const pros = dados?.profissionais || [];
  const proDe = id => pros.find(p => p.id === id);
  const ags = (dados?.agendamentos || []).filter(a => filtro === 'todas' || a.profissional_id === filtro);
  const doDia = d => ags.filter(a => local(a.inicio).data === d);
  const bloqDoDia = d => (dados?.bloqueios || []).filter(b => (filtro === 'todas' || !b.profissional_id || b.profissional_id === filtro) && local(b.inicio).data <= d && local(new Date(new Date(b.fim).getTime() - 1)).data >= d);
  const abrir = a => { setAberto(a.id); setTimeout(() => detalheRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const agAberto = (dados?.agendamentos || []).find(a => a.id === aberto);

  const item = a => {
    const p = proDe(a.profissional_id), { min } = local(a.inicio), fimMin = local(a.fim).min;
    const ativo = a.status === 'confirmado';
    return <div className={'item ' + a.status} style={{ '--c': p?.cor }}>
      <div className="row"><span className="hora">{hhmm(min)}–{hhmm(fimMin)}</span>{pagTag(a)}</div>
      <div className="row"><b>{nomeCli(a)}</b><span className="muted">{p?.nome}{a.sem_preferencia ? ' · sem preferência' : ''}</span></div>
      <div className="muted" style={{ fontSize: '.88rem' }}>{svcTxt(a)}{a.presenca_confirmada_em ? ' · ✓ presença confirmada' : ''}</div>
      <div className="btns">
        {ativo && <Recebido a={a} onOk={(forma) => acao(a, 'recebido', { forma })} />}
        {ativo && <button className="sm" onClick={() => acao(a, 'faltou')}>Faltou</button>}
        {a.clientes?.telefone && <a className="sm" href={waLink('', '55' + a.clientes.telefone)} target="_blank" rel="noopener">WhatsApp</a>}
        {ativo && <button className="sm" onClick={() => { if (confirm(`Cancelar o horário de ${nomeCli(a)}?`)) acao(a, 'cancelar'); }}>Cancelar</button>}
        {!ativo && <button className="sm" onClick={() => acao(a, 'reabrir')}>Desfazer</button>}
      </div>
    </div>;
  };

  let corpo = !dados ? <p className="muted">Carregando…</p> : null;
  if (dados && aba === 'hoje') {
    const hj = doDia(hoje).filter(a => a.status !== 'cancelado');
    const lemb = ags.filter(a => a.status === 'confirmado' && local(a.inicio).data === somaDias(hoje, 2));
    const receber = hj.filter(a => a.status === 'confirmado').reduce((s, a) => s + Math.max(a.total_centavos - a.pago_centavos, 0), 0);
    corpo = <>
      <div className="kpis">
        <div className="kpi"><small>Atendimentos hoje</small><b>{hj.length}</b></div>
        <div className="kpi"><small>A receber hoje</small><b>{brl(receber)}</b></div>
        <div className="kpi"><small>Presença confirmada</small><b>{hj.filter(a => a.presenca_confirmada_em).length} de {hj.length}</b></div>
        <div className="kpi"><small>Lembretes a enviar</small><b>{lemb.filter(a => !a.lembrete_enviado_em).length}</b></div>
      </div>
      <EsperaAviso api={api} abrir={() => setAba('espera')} />
      <h2>Hoje · {dataLonga(hoje)}</h2>
      <div className="list">{hj.length ? hj.map(a => <div key={a.id}>{item(a)}</div>) : <p className="muted">Nenhum atendimento hoje.</p>}</div>
      <h2>Lembretes · {dataLonga(somaDias(hoje, 2))}</h2>
      <p className="legend">Enviados 2 dias antes, para a cliente ainda poder cancelar dentro do prazo de 24h. O botão abre o seu WhatsApp com a mensagem pronta.</p>
      <div className="list">{lemb.length ? lemb.map(a => <div key={a.id} className="item" style={{ '--c': proDe(a.profissional_id)?.cor }}>
        <div className="row"><b>{hhmm(local(a.inicio).min)} · {nomeCli(a)}</b>{a.lembrete_enviado_em ? <span className="tag ok">Enviado</span> : <span className="tag warn">Falta enviar</span>}</div>
        <div className="muted" style={{ fontSize: '.88rem' }}>{svcTxt(a)} · {proDe(a.profissional_id)?.nome}</div>
        <div className="btns"><a className="sm pri" href={waLink(lembreteTxt(a, proDe(a.profissional_id), location.origin), '55' + a.clientes?.telefone)} target="_blank" rel="noopener" onClick={() => acao(a, 'lembrete')}>{a.lembrete_enviado_em ? 'Enviar de novo' : 'Enviar lembrete'}</a></div>
      </div>) : <p className="muted">Nenhum atendimento nesse dia.</p>}</div>
    </>;
  }
  if (dados && aba === 'agenda') {
    const dias = modo === 'semana' ? [...Array(7)].map((_, i) => somaDias(periodo[0], i)) : null;
    const mesAtual = ref.slice(0, 7);
    corpo = <>
      <div className="ptop">
        <div className="seg">{['semana', 'mes'].map(m => <button key={m} aria-pressed={modo === m} onClick={() => setModo(m)}>{m === 'mes' ? 'Mês' : 'Semana'}</button>)}</div>
        <div className="btns">
          <button className="sm" onClick={() => setRef(r => modo === 'mes' ? somaDias(`${r.slice(0, 7)}-01`, -1) : somaDias(r, -7))}>←</button>
          <button className="sm" onClick={() => { setRef(hoje); setDiaSel(hoje); }}>Hoje</button>
          <button className="sm" onClick={() => setRef(r => modo === 'mes' ? somaDias(`${r.slice(0, 7)}-01`, 32).slice(0, 8) + '01' : somaDias(r, 7))}>→</button>
        </div>
        <select aria-label="Profissional" value={filtro} onChange={e => setFiltro(e.target.value)} style={{ width: 'auto' }}>
          <option value="todas">Todas as profissionais</option>{pros.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </div>
      {modo === 'semana' ? <div className="week">{dias.map(d => <div key={d} className="wcol">
        <h3 className={d === hoje ? 'hoje' : ''}>{DIAS_CURTO[diaSemana(d)]} {dataCurta(d)}</h3>
        {!dados.horarios.some(h => h.dia_semana === diaSemana(d)) && <span className="legend">Fechado</span>}
        {[...bloqDoDia(d).map(b => ({ b, t: Math.max(new Date(b.inicio).getTime(), new Date(d + 'T00:00:00-03:00').getTime()) })),
          ...doDia(d).filter(a => a.status !== 'cancelado').map(a => ({ a, t: new Date(a.inicio).getTime() }))]
          .sort((x, y) => x.t - y.t)
          .map(({ a, b }) => b
            ? <div key={b.id} className="mini bloq"><b>{local(b.inicio).data === d && local(b.inicio).min ? hhmm(local(b.inicio).min) + ' ' : ''}Bloqueado</b>{b.motivo || ''} {b.profissional_id ? '· ' + proDe(b.profissional_id)?.nome : '· salão todo'}</div>
            : <button key={a.id} className="mini" style={{ '--c': proDe(a.profissional_id)?.cor }} onClick={() => abrir(a)}>
              <b>{hhmm(local(a.inicio).min)} {nomeCli(a)}</b>{svcTxt(a)}</button>)}
      </div>)}</div>
        : <>
          <h2>{MESES[Number(mesAtual.slice(5)) - 1]} {mesAtual.slice(0, 4)}</h2>
          <div className="month">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(w => <div key={w} className="wd">{w}</div>)}
            {[...Array(42)].map((_, i) => { const d = somaDias(periodo[0], i); const n = doDia(d).filter(a => a.status !== 'cancelado').length;
              return <button key={d} className={'mday' + (d.slice(0, 7) !== mesAtual ? ' out' : '')} aria-pressed={d === diaSel} onClick={() => { setDiaSel(d); setTimeout(() => detalheRef.current?.scrollIntoView({ behavior: 'smooth' }), 50); }}>
                <span style={{ fontWeight: d === hoje ? 800 : 500 }}>{Number(d.slice(8))}</span>{n > 0 && <em>{n} atend.</em>}{bloqDoDia(d).length > 0 && <em style={{ color: 'var(--muted)' }}>bloqueio</em>}</button>; })}
          </div>
        </>}
      <div ref={detalheRef} style={{ scrollMarginTop: 16, display: 'grid', gap: 10 }}>
        {modo === 'semana' && agAberto && <><h2>Detalhes do atendimento</h2>{item(agAberto)}
          <p className="legend">{duracaoTxt((new Date(agAberto.fim) - new Date(agAberto.inicio)) / 60000)} · {agAberto.clientes?.telefone ? telFormata(agAberto.clientes.telefone) : ''} · marcado em {new Date(agAberto.criado_em).toLocaleDateString('pt-BR')}</p></>}
        {modo === 'mes' && <><h2>{dataLonga(diaSel)}</h2>
          {bloqDoDia(diaSel).map(b => <div key={b.id} className="mini bloq"><b>Bloqueado {hhmm(local(b.inicio).min)}–{local(b.fim).min ? hhmm(local(b.fim).min) : '24:00'}</b>{b.motivo || ''}</div>)}
          <div className="list">{doDia(diaSel).length ? doDia(diaSel).map(a => <div key={a.id}>{item(a)}</div>) : <p className="muted">Nenhum atendimento.</p>}</div></>}
      </div>
    </>;
  }
  if (aba === 'espera') corpo = <Espera api={api} />;
  if (aba === 'clientes') corpo = <Clientes api={api} />;
  if (aba === 'cadastros') corpo = <Clientes api={api} cadastros />;
  if (aba === 'bloquear' && dados) corpo = <Bloquear api={api} pros={pros} onFeito={carregar} />;

  return <main className="painel">
    <div className="ptop"><h1>Olive Studio · Painel</h1><button className="sm" onClick={sair}>Sair</button></div>
    <div className="tabs" role="tablist">
      {[['hoje', 'Hoje'], ['agenda', 'Agenda'], ['espera', 'Lista de espera'], ['clientes', 'Clientes'], ['cadastros', 'Cadastros'], ['bloquear', 'Bloquear horário']].map(([k, t]) =>
        <button key={k} role="tab" aria-selected={aba === k} onClick={() => { setAba(k); setAberto(null); }}>{t}</button>)}
    </div>
    {aviso && <p className="alert" role="alert">{aviso}</p>}
    {corpo}
  </main>;
}

function Recebido({ a, onOk }) {
  const [abre, setAbre] = useState(false);
  if (!abre) return <button className="sm pri" onClick={() => setAbre(true)}>Recebido</button>;
  return <>{['Pix', 'Cartão', 'Dinheiro'].map(f => <button key={f} className="sm pri" onClick={() => { setAbre(false); onOk(f); }}>{f}</button>)}
    <button className="sm" onClick={() => setAbre(false)}>×</button></>;
}

function Clientes({ api, cadastros }) {
  const [q, setQ] = useState(''), [lista, setLista] = useState(null), [ficha, setFicha] = useState(null), [copiado, setCopiado] = useState(false);
  const fichaRef = useRef(null);
  useEffect(() => {
    const t = setTimeout(() => api(`/api/painel/clientes?q=${encodeURIComponent(q)}${cadastros ? '&cadastros=1' : ''}`).then(j => setLista(j.clientes)).catch(() => setLista([])), 250);
    return () => clearTimeout(t);
  }, [q, api, cadastros]);
  const abrir = id => api(`/api/painel/clientes?id=${id}`).then(j => { setFicha(j); setTimeout(() => fichaRef.current?.scrollIntoView({ behavior: 'smooth' }), 50); });
  const copiar = () => {
    const txt = 'Novos cadastros Olive Studio:\n' + (lista || []).map(c => `${c.nome} · ${telFormata(c.telefone)}${c.aniversario ? ' · aniv. ' + c.aniversario : ''}`).join('\n');
    navigator.clipboard?.writeText(txt).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); });
  };
  return <>
    <div className="ptop">
      <input type="text" placeholder="Buscar por nome ou telefone" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 360 }} aria-label="Buscar cliente" />
      {cadastros && <button className="sm pri" onClick={copiar}>{copiado ? 'Copiado!' : 'Copiar lista (nome e telefone)'}</button>}
    </div>
    {cadastros && <p className="legend">Quem fez o cadastro opcional no site, do mais novo para o mais antigo.</p>}
    <div className="card scroll" style={{ overflowX: 'auto' }}>
      {!lista ? <p className="muted">Carregando…</p> : !lista.length ? <p className="muted">Nenhuma cliente encontrada.</p> :
        <table><thead><tr><th>Nome</th><th>WhatsApp</th><th>{cadastros ? 'Aniversário' : 'Cadastro'}</th><th>{cadastros ? 'Promoções' : 'Desde'}</th></tr></thead>
          <tbody>{lista.map(c => <tr key={c.id}>
            <td><button className="back" style={{ minHeight: 0, padding: 0 }} onClick={() => abrir(c.id)}>{c.nome}</button></td>
            <td><a href={waLink('', '55' + c.telefone)} target="_blank" rel="noopener">{telFormata(c.telefone)}</a></td>
            <td>{cadastros ? (c.aniversario || '—') : (c.cadastro ? 'Sim' : 'Não')}</td>
            <td>{cadastros ? (c.aceita_promocoes ? 'Aceita' : 'Não') : new Date(c.criado_em).toLocaleDateString('pt-BR')}</td>
          </tr>)}</tbody></table>}
    </div>
    <div ref={fichaRef} style={{ scrollMarginTop: 16 }}>{ficha && <Ficha key={ficha.cliente.id} f={ficha} api={api}
      onApagada={() => { setFicha(null); setLista(l => (l || []).filter(x => x.id !== ficha.cliente.id)); }} />}</div>
  </>;
}

function Ficha({ f, api, onApagada }) {
  const h = f.historico, c = f.cliente;
  const [apagar, setApagar] = useState(false), [apagando, setApagando] = useState(false), [erroApagar, setErroApagar] = useState('');
  const futuros = h.filter(a => a.status === 'confirmado' && new Date(a.inicio) > new Date()).length;
  const confirmaApagar = async () => {
    setApagando(true); setErroApagar('');
    try { await api(`/api/painel/clientes?id=${c.id}`, { method: 'DELETE' }); onApagada(); }
    catch (e) { setErroApagar(e.message); setApagando(false); }
  };
  const feitos = h.filter(a => a.status === 'concluido'), faltas = h.filter(a => a.status === 'faltou').length;
  const gasto = feitos.reduce((s, a) => s + a.pago_centavos, 0);
  return <div className="card" style={{ display: 'grid', gap: 12 }}>
    <h2>{c.nome}</h2>
    <p className="muted" style={{ margin: 0 }}>{telFormata(c.telefone)}{c.email ? ' · ' + c.email : ''}{c.aniversario ? ' · aniversário ' + c.aniversario : ''}</p>
    <div className="kpis">
      <div className="kpi"><small>Atendimentos (6 meses)</small><b>{feitos.length}</b></div>
      <div className="kpi"><small>Total pago</small><b>{brl(gasto)}</b></div>
      <div className="kpi"><small>Faltas</small><b>{faltas}</b></div>
    </div>
    {faltas >= 2 && <p className="alert">Cliente com {faltas} faltas: nos próximos agendamentos o sinal é obrigatório.</p>}
    <table><thead><tr><th>Data</th><th>Serviço</th><th>Profissional</th><th>Situação</th></tr></thead>
      <tbody>{h.map(a => { const { data, min } = local(a.inicio); return <tr key={a.id}>
        <td>{dataCurta(data)} {hhmm(min)}</td><td>{a.servicos.map(s => s.nome).join(' + ')}</td><td>{a.profissionais?.nome}</td>
        <td>{({ confirmado: 'Marcado', concluido: 'Concluído', faltou: 'Faltou', cancelado: 'Cancelado' })[a.status]}{a.pago_centavos ? ' · ' + brl(a.pago_centavos) : ''}</td></tr>; })}
        {!h.length && <tr><td colSpan={4} className="muted">Sem atendimentos nos últimos 6 meses.</td></tr>}</tbody></table>
    <div className="apagar">
      {!apagar ? <button className="sm" onClick={() => setApagar(true)}>Apagar dados desta cliente</button> : <>
        <p style={{ margin: 0 }}><b>Apagar os dados de {c.nome}?</b> Use quando a cliente pedir (LGPD). Nome, WhatsApp, e-mail, aniversário e lista de espera somem para sempre.
          {futuros ? ` ${futuros === 1 ? 'O horário marcado dela será cancelado' : `Os ${futuros} horários marcados dela serão cancelados`}; avise a cliente antes.` : ''} Os atendimentos antigos ficam na agenda só com serviço e valor, sem o nome. Não dá para desfazer.</p>
        <div className="btns">
          <button className="sm del" disabled={apagando} onClick={confirmaApagar}>{apagando ? 'Apagando…' : 'Sim, apagar para sempre'}</button>
          <button className="sm" disabled={apagando} onClick={() => setApagar(false)}>Não apagar</button>
        </div>
        <p className="err" role="alert">{erroApagar}</p></>}
    </div>
  </div>;
}

function Bloquear({ api, pros, onFeito }) {
  const hoje = hojeBR();
  const [f, setF] = useState({ pro: '', de: hoje, ate: hoje, diaInteiro: false, abre: '12:00', fecha: '14:00', motivo: '' });
  const [msg, setMsg] = useState(''), [conf, setConf] = useState(null), [lista, setLista] = useState([]);
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const recarrega = useCallback(() => api(`/api/painel/agenda?de=${hoje}&ate=${somaDias(hoje, 60)}`).then(j => setLista(j.bloqueios)).catch(() => {}), [api, hoje]);
  useEffect(() => { recarrega(); }, [recarrega]);
  async function salvar(confirmar) {
    setMsg('');
    try {
      const j = await api('/api/painel/bloqueio', { method: 'POST', body: JSON.stringify({ pro: f.pro || null, de: f.de, ate: f.ate, diaInteiro: f.diaInteiro, abre: toMin(f.abre), fecha: toMin(f.fecha), motivo: f.motivo, confirmar }) });
      if (j.conflitos) { setConf(j.conflitos); return; }
      setConf(null); setMsg(`Pronto: ${j.criados} dia(s) bloqueado(s).`); recarrega(); onFeito();
    } catch (e) { setMsg(e.message); }
  }
  const set = k => e => setF(v => ({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return <div className="grid2" style={{ alignItems: 'start' }}>
    <div className="card" style={{ display: 'grid', gap: 12 }}>
      <h2>Bloquear horário</h2>
      <div><label htmlFor="b-pro">Quem</label><select id="b-pro" value={f.pro} onChange={set('pro')}><option value="">Salão todo</option>{pros.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>
      <div className="grid2"><div><label htmlFor="b-de">De</label><input id="b-de" type="date" value={f.de} min={hoje} onChange={set('de')} /></div>
        <div><label htmlFor="b-ate">Até</label><input id="b-ate" type="date" value={f.ate} min={f.de} onChange={set('ate')} /></div></div>
      <label className="check"><input type="checkbox" checked={f.diaInteiro} onChange={set('diaInteiro')} /> Dia inteiro</label>
      {!f.diaInteiro && <div className="grid2"><div><label htmlFor="b-a">Das</label><input id="b-a" type="time" step="1800" value={f.abre} onChange={set('abre')} /></div>
        <div><label htmlFor="b-f">Até</label><input id="b-f" type="time" step="1800" value={f.fecha} onChange={set('fecha')} /></div></div>}
      <div><label htmlFor="b-m">Motivo (só a equipe vê)</label><input id="b-m" type="text" placeholder="Almoço, curso, médico…" value={f.motivo} onChange={set('motivo')} maxLength={80} /></div>
      {conf && <div className="alert"><b>Já tem cliente marcada nesse período:</b>
        <ul>{conf.map((c, i) => { const { data, min } = local(c.inicio); return <li key={i}>{dataCurta(data)} {hhmm(min)} · {c.clientes?.nome}</li>; })}</ul>
        O bloqueio não cancela ninguém. Avise essas clientes ou remarque antes.
        <div className="btns" style={{ marginTop: 8 }}><button className="sm pri" onClick={() => salvar(true)}>Bloquear mesmo assim</button><button className="sm" onClick={() => setConf(null)}>Voltar</button></div></div>}
      {!conf && <button className="cta" onClick={() => salvar(false)}>Bloquear</button>}
      {msg && <p className="legend" role="status">{msg}</p>}
    </div>
    <div className="card" style={{ display: 'grid', gap: 8 }}>
      <h2>Próximos bloqueios</h2>
      {!lista.length && <p className="muted">Nenhum.</p>}
      {lista.map(b => { const i = local(b.inicio), fm = local(b.fim); return <div key={b.id} className="mini bloq" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <span><b>{dataCurta(i.data)} · {i.min === 0 && fm.min === 0 ? 'dia inteiro' : `${hhmm(i.min)}–${hhmm(fm.min)}`}</b>{b.profissional_id ? pros.find(p => p.id === b.profissional_id)?.nome : 'Salão todo'}{b.motivo ? ' · ' + b.motivo : ''}</span>
        <button className="sm" onClick={() => api(`/api/painel/bloqueio?id=${b.id}`, { method: 'DELETE' }).then(() => { recarrega(); onFeito(); })}>Remover</button></div>; })}
    </div>
  </div>;
}

const PERIODO = { manha: 'Manhã', tarde: 'Tarde', qualquer: 'Qualquer horário' };

function EsperaAviso({ api, abrir }) {
  const [n, setN] = useState(0);
  useEffect(() => { api('/api/painel/espera').then(j => setN(j.espera.filter(e => e.vagou && e.status === 'aguardando').length)).catch(() => {}); }, [api]);
  if (!n) return null;
  return <p className="alert">Abriu horário em dia com lista de espera: {n} cliente{n > 1 ? 's' : ''} para avisar. <button className="sm pri" onClick={abrir}>Ver lista de espera</button></p>;
}

function Espera({ api }) {
  const [lista, setLista] = useState(null);
  const carrega = useCallback(() => api('/api/painel/espera').then(j => setLista(j.espera)).catch(() => setLista([])), [api]);
  useEffect(() => { carrega(); }, [carrega]);
  const acao = (e, acao) => api('/api/painel/espera', { method: 'POST', body: JSON.stringify({ id: e.id, acao }) }).then(carrega);
  const msg = e => `Olá, ${e.nome.split(' ')[0]}! Aqui é do Olive Studio. Abriu um horário em ${dataLonga(e.data)}, que você pediu na lista de espera. Para agendar, é só escolher aqui: ${location.origin}/agendar${e.servicos[0] ? '?servico=' + e.servicos[0].id : ''}\n\nQuem agendar primeiro fica com a vaga.`;
  if (!lista) return <p className="muted">Carregando…</p>;
  const ordenada = [...lista].sort((a, b) => (b.vagou && b.status === 'aguardando') - (a.vagou && a.status === 'aguardando') || a.data.localeCompare(b.data));
  return <>
    <p className="legend">Clientes que querem um dia lotado. Quando alguém cancela nesse dia, aparece "Abriu horário": avise pelo WhatsApp e quem agendar primeiro fica com a vaga.</p>
    <div className="list">
      {!ordenada.length && <p className="muted">Ninguém na lista de espera.</p>}
      {ordenada.map(e => <div key={e.id} className="item">
        <div className="row"><b>{dataLonga(e.data)} · {PERIODO[e.periodo]}</b>
          {e.status === 'avisada' ? <span className="tag ok">Avisada</span> : e.vagou ? <span className="tag warn">Abriu horário</span> : <span className="tag">Aguardando</span>}</div>
        <div className="row"><span>{e.nome} · {telFormata(e.telefone)}</span><span className="muted">{e.servicos.map(x => x.nome).join(' + ') || 'Serviço não informado'}</span></div>
        <div className="btns">
          <a className={'sm' + (e.vagou && e.status === 'aguardando' ? ' pri' : '')} href={waLink(msg(e), '55' + e.telefone)} target="_blank" rel="noopener" onClick={() => acao(e, 'avisada')}>Avisar no WhatsApp</a>
          <button className="sm" onClick={() => acao(e, 'remover')}>Tirar da lista</button>
        </div>
      </div>)}
    </div>
  </>;
}
