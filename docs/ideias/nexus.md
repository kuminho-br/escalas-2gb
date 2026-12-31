# Ideia: Nexus, o sistema de gestão de todo o CBMPE

**Situação:** ideia registrada pela DOMÍNIO em 30/12/2026, a pedido do usuário, e atualizada em 31/12/2026 com as decisões já tomadas na marca Nexus (9.3). Ainda sem modelagem nem plano do escopo. A PLANEJAMENTO põe a ideia no roadmap, na fase 11 (institucionalização), e a CONCEPÇÃO conversa com o usuário sobre o escopo.

## 1. O que é

O usuário decidiu, em 25/12/2026, três coisas:

- **Nome:** Nexus, no lugar de "Sistema de Gestão - 2º GB", que é provisório.
- **Escopo:** um sistema integrado de gestão para todo o CBMPE, e não só para o 2º GB. A proposta, nas palavras dele: unir e entrelaçar as partes e os sistemas que já existem na Corporação, em vez de criar mais partes.
- **Domínio:** `nexusbm.app`, a ser registrado pela Vercel (plano Pro). A compra não estava confirmada em 25/12.

## 2. O que ainda não está decidido

- **Compra do domínio:** não confirmada.
- **Escopo do CBMPE inteiro:** a conversa com a CONCEPÇÃO sobre quais sistemas se unem e em que ordem.
- **Ligar o domínio ao site:** é da BACK-END, e só com ordem do usuário.

## 2.1 O que já está decidido (30 e 31/12/2026)

- **Subtítulo:** "Sistema Integrado de Gestão do CBMPE", na tela de entrar, aprovado pelo usuário com a DESIGN.
- **Nome nas telas e nos e-mails:** "Nexus em tudo" (decisão do usuário, 31/12). Vale para o menu, o topo, o rodapé, o pé dos documentos, a aba do navegador, a tela de entrar, o remetente e o assunto dos e-mails e a mensagem de primeiro acesso. A marca (símbolo e nome) está na 9.3.
- **Brasão por unidade:** é cadastro, e vai para uma entrega à parte, na fase 11 (decisão do usuário, 31/12).
- **Numeração:** a marca Nexus é a 9.3 (antes 6.328).

## 3. Nomes descartados pelo usuário

Não voltar a propor: Guardião, Sentinela, Fênix, Aceiro, Salamandra, Sirene, Rubro, Malta, Engate. O usuário pesa a pronúncia (forte) e o sentido juntos.

## 4. O que pressupõe o 2º GB hoje (levantamento de 30/12/2026)

Feito antes da 9.3. Só para dimensionar, e não é a lista de trabalho. Os itens de nome e de e-mail já foram tratados na 9.3; o que resta da lista é o que depende do escopo do CBMPE.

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
