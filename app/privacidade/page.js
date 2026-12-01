import { SALAO, waLink } from '@/lib/salao';

export const metadata = { title: 'Política de privacidade · Olive Studio' };

const ATUALIZADA = '1º de dezembro de 2026';

export default function Page() {
  const pedir = waLink('Olá! Quero saber quais dados meus o Olive Studio guarda (LGPD).');
  return (
    <main className="shell">
      <header className="head">
        <div className="brand"><a href="/">Olive Studio</a><small>Política de privacidade</small></div>
      </header>
      <section className="body privacidade">
        <h2>Política de privacidade</h2>
        <p className="legend">Atualizada em {ATUALIZADA}.</p>

        <h3>Quem cuida dos seus dados</h3>
        <p>{SALAO.nome} · Edilene Oliveira, {SALAO.endereco}. WhatsApp {SALAO.whatsTxt}. Qualquer pedido sobre seus dados é feito por esse WhatsApp.</p>

        <h3>Que dados guardamos</h3>
        <ul>
          <li>Nome e WhatsApp, para marcar seu horário e falar com você sobre ele.</li>
          <li>E-mail e aniversário, só se você preencher (são opcionais).</li>
          <li>Seus agendamentos: serviços, dia, profissional, valores pagos, faltas e cancelamentos.</li>
          <li>Pedidos na lista de espera (dia e período que você quer).</li>
        </ul>
        <p>Não pedimos CPF, documentos nem dados de saúde. Para frear robôs, o site guarda por até 1 dia um código embaralhado do endereço de internet de quem agenda, que não identifica você.</p>

        <h3>Para que usamos</h3>
        <ul>
          <li>Marcar, lembrar, remarcar e cancelar seus horários (é para isso que o agendamento existe).</li>
          <li>Registrar pagamentos e faltas, conforme as regras de sinal do salão.</li>
          <li>Promoções e o mimo de aniversário pelo WhatsApp, <b>só se você marcar</b> essa opção. Pode desistir quando quiser, é só avisar pelo WhatsApp.</li>
        </ul>
        <p>Não vendemos nem emprestamos seus dados para ninguém.</p>

        <h3>Quem mais tem acesso</h3>
        <p>Só a equipe do salão, pelo painel com senha. Os dados ficam guardados em serviços contratados pelo salão: Supabase (banco de dados, em servidores em São Paulo) Vercel (hospedagem do site) e GitHub (cópias de segurança semanais, trancadas com senha). As mensagens são enviadas pelo WhatsApp do próprio salão.</p>

        <h3>Por quanto tempo</h3>
        <p>Enquanto você for cliente do salão. Se pedir para apagar, apagamos em até 15 dias, menos o que a lei obriga a guardar (por exemplo, registros de pagamento). As cópias de segurança são apagadas sozinhas em até 28 dias.</p>

        <h3>Seus direitos (LGPD)</h3>
        <p>Você pode pedir a qualquer momento: ver quais dados temos, corrigir, apagar, ou deixar de receber promoções. É só mandar uma mensagem:</p>
        <a className="cta" href={pedir} target="_blank" rel="noopener">Falar com o salão no WhatsApp</a>

        <h3>Segurança</h3>
        <p>O site usa conexão segura (HTTPS). O banco de dados não pode ser lido de fora: só o servidor do site acessa, e o painel do salão exige login. O link do seu agendamento é secreto; não compartilhe com outras pessoas.</p>

        <div className="actions"><a className="ghost" href="/agendar">Agendar um horário</a><a className="ghost" href="/">Voltar ao site</a></div>
      </section>
    </main>
  );
}
