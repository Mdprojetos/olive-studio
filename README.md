# Olive Studio · site + agendamento

- `/` · site de apresentação (o mesmo de antes, em `public/index.html`). Os botões "Agendar" agora levam para `/agendar`.
- `/agendar` · agendamento da cliente (cadastro opcional, vários serviços, "Sem preferência", até 30 dias à frente).
- `/b/<código>` · link secreto da cliente: confirmar presença, cancelar ou remarcar até 24h antes.
- `/painel` · painel do salão com login (Hoje, Agenda semana/mês, Lista de espera, Clientes, Cadastros, Bloquear horário).
- Lista de espera: a cliente escolhe dia e período; quando alguém cancela naquele dia, o painel mostra "Abriu horário" e um botão que abre o WhatsApp com a mensagem pronta.

## Configuração (uma vez só)

1. **Banco de dados:** Supabase > SQL Editor > New query > colar o conteúdo de `supabase/001_inicial.sql` > Run. (Quem já rodou o 001 antes roda também o `supabase/002_lista_espera.sql` o `supabase/003_protecao.sql` e o `supabase/004_apagar_cliente.sql`.)
2. **Login da Edilene:** Supabase > Authentication > Users > Add user > Create new user (e-mail e senha dela, marcar "Auto Confirm User").
3. **Liberar o e-mail no painel:** SQL Editor > rodar, com o e-mail dela em letras minúsculas:
   `insert into equipe (email, nome) values ('email.da.edilene@exemplo.com', 'Edilene');`
4. Variáveis na Vercel (já feitas): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

## Segurança

- A trava contra horário duplicado está no próprio banco (`sem_horario_duplicado`): mesmo que duas clientes cliquem no mesmo segundo, só uma consegue.
- Todas as tabelas têm RLS ligado e nenhuma regra pública: só o servidor do site (com a chave secreta) lê e grava.
- O painel confere o login e se o e-mail está na tabela `equipe`.
- Freio contra robôs: campo-isca, no máximo 8 pedidos por hora do mesmo endereço de internet (tabela `tentativas`, só um código embaralhado do IP) e no máximo 3 horários futuros por WhatsApp.
- Cabeçalhos de segurança (CSP, HSTS, X-Frame-Options etc.) em `next.config.mjs`.
- Política de privacidade (LGPD) em `/privacidade`, com link no agendamento e no rodapé do site. Aceite de promoções é separado do agendamento.
- Apagar cliente (LGPD): painel > Clientes > abrir a ficha > "Apagar dados desta cliente". Cancela os horários futuros, apaga nome/WhatsApp/e-mail/aniversário e a lista de espera; os atendimentos antigos ficam sem o nome.
- No Supabase: Authentication > Sign In / Providers > desligar "Allow new users to sign up" (só a equipe tem login).

## Desenvolvimento

`npm install`, `npm run dev`, `npm test` (regras de horário, telefone e sinal).
