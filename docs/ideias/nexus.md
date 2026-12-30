# Ideia: Nexus, o sistema de gestão de todo o CBMPE

**Situação:** ideia registrada pela DOMÍNIO em 30/12/2026, a pedido do usuário. Ainda sem modelagem nem plano. Quem decide o próximo passo é a PLANEJAMENTO, depois de uma conversa do usuário com a CONCEPÇÃO.

## 1. O que é

O usuário decidiu, em 25/12/2026, três coisas:

- **Nome:** Nexus, no lugar de "Sistema de Gestão - 2º GB", que é provisório.
- **Escopo:** um sistema integrado de gestão para todo o CBMPE, e não só para o 2º GB. A proposta, nas palavras dele: unir e entrelaçar as partes e os sistemas que já existem na Corporação, em vez de criar mais partes.
- **Domínio:** `nexusbm.app`, a ser registrado pela Vercel (plano Pro). A compra não estava confirmada em 25/12.

## 2. O que ainda não está decidido

- **Subtítulo:** "Sistema Integrado de Gestão do CBMPE", proposto pela DESIGN, sem resposta do usuário.
- **Compra do domínio:** não confirmada.
- **Quando levar o nome ao Manual e às telas:** só depois de o usuário mandar. Até lá, o nome provisório continua.
- **Ligar o domínio ao site:** é da BACK-END, e só com ordem do usuário.

## 3. Nomes descartados pelo usuário

Não voltar a propor: Guardião, Sentinela, Fênix, Aceiro, Salamandra, Sirene, Rubro, Malta, Engate. O usuário pesa a pronúncia (forte) e o sentido juntos.

## 4. O que pressupõe o 2º GB hoje

Levantamento feito na `main` (30/12/2026), só para dimensionar. Não é a lista de trabalho.

- **Nome do sistema no código e nos textos que o usuário lê:**
  - remetente e assunto do e-mail de acesso (`apps/api/src/acesso-por-email/enviar-email.ts` e `codigo.ts`);
  - o menu, o cabeçalho, o título da página e o menu do celular (`apps/web`, testes de cabeçalho, cenário do login e consulta, com "Sistema de Gestão - 2º GB");
  - o cabeçalho do script de lançamento no ESE (`apps/api/src/ese/script.ts`).
- **Textos de unidade com "2º GB" fixo:** os rótulos das unidades são dados do cadastro, e não texto fixo. Mas testes e comentários usam "2º GB" como exemplo, e isso precisa ser separado do que é dado de verdade.
- **Dados da unidade no código:** a DInter/1 aparece na migração dos oficiais (6.313.1), e a escala dos oficiais é de uma unidade só. Um sistema para todo o CBMPE precisa de cadastro de unidade, não de constante.
- **Permissões e árvore:** a árvore de unidades (`arvore.ts`) e a herança já servem a qualquer unidade. O que depende do 2º GB é o dado, não a estrutura.

## 5. Pontos do domínio que o escopo toca

- **Unidades de fora do 2º GB:** a visão, a herança e a escala já separam por unidade. Falta validar com o usuário o que cada unidade de fora do 2º GB usa de fato.
- **Sistemas que já existem na Corporação:** a proposta é unir, e não duplicar. Cada sistema existente precisa de um levantamento (o que faz, quem usa, quais dados tem) antes de qualquer modelagem. Isso é tarefa da CONCEPÇÃO com o usuário.
- **Dados pessoais de todo o CBMPE:** o escopo amplia o volume de militares num único banco. Quem decide sobre acesso e segredo é o usuário, e a BACK-END mede o efeito no banco.

## 6. Próximo passo proposto

1. A CONCEPÇÃO conversa com o usuário sobre o escopo, quais sistemas se unem e em que ordem.
2. A DOMÍNIO modela o que o escopo muda no modelo (unidades, permissões, identificação do militar).
3. A PLANEJAMENTO põe a ideia no roadmap, no ponto mais adequado.

Quem não se decidir por ordem do usuário, fica como está.
