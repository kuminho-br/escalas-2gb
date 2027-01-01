# Catálogo de regras de negócio (RN-XX)

Referência única das regras de negócio do sistema de escalas. Quem cuida: DOCUMENTAÇÃO.

Origem: catálogo do claude.ai (rev. 160, 15/11/2026), feito para o protótipo. Depois disso, duas conferências contra o sistema novo:

- **21/11/2026:** cada regra conferida contra o design, as specs da fase 4 e a `main` depois da 4.6; entram as regras da fase 4 (RN-102 a RN-116).
- **25/11/2026:** conferência com a `main` depois da 7.5; entram as regras do acesso, do cadastro do militar, da escala dos oficiais, do voluntariado marcado pelo militar e dos estados da escala (RN-117 a RN-137 e RS-08).
- **31/12/2026:** as regras que apontavam para as fases 8 e 9 conferidas com o que entrou no sistema (distribuições, permutas, documentos em PDF, escala executada); três arquivos divididos para caber na régua. As regras dos dias da cota e da cota esgotada usavam os números RN-125 e RN-126, que já eram da escala dos oficiais: passaram a RN-179 e RN-180. Plano, decisão ou comentário do código de antes disso que fale de cota com RN-125 ou RN-126 quer dizer estas duas.

| Arquivo | O que tem |
|---|---|
| [servicos-e-guarnicoes.md](servicos-e-guarnicoes.md) | Serviços e escalas, modelos de guarnição, meta de ativação, ordem de escalação e acúmulo, quem tira cada serviço |
| [ese.md](ese.md) | O catálogo do ESE, a equivalência dos cadastros e a exportação da escala |
| [carga-expediente-choques.md](carga-expediente-choques.md) | Carga horária, saldos, expediente do Adm, pré-escala e choques |
| [cotas-voluntariado-permutas.md](cotas-voluntariado-permutas.md) | Cotas, voluntariado (quando se edita, o que o militar marca e o que o serviço apaga), distribuição dos extras, situações boas e ruins |
| [permutas.md](permutas.md) | Permutas: o par, as restrições com chave própria, quem autoriza, o mural e o documento para o SEI |
| [estados-e-visualizacao.md](estados-e-visualizacao.md) | Estados da escala (rascunho a remessada), a trava do passado, o registro e a Minha escala |
| [escala-dos-oficiais.md](escala-dos-oficiais.md) | Escala dos oficiais: participantes, cota de saldo, momentos do mês, saldo, dias vermelhos e memorial |
| [ocorrencias.md](ocorrencias.md) | Registro de ocorrências: ciclo, quem despacha, quem vê e edita, guarnições e listas |
| [unidades-acesso-e-militar.md](unidades-acesso-e-militar.md) | Escopo e árvore de unidades, níveis de acesso e camadas de visão, cadastro do militar |
| [sistema-e-interface.md](sistema-e-interface.md) | Instruções e quiz, configurações, interface e requisitos RS-XX |
| [normativo-a-validar.md](normativo-a-validar.md) | Regras do normativo (a validar), pendências P-XX e regras que saíram |

Regra de negócio (RN) é como o serviço funciona no quartel: valeria mesmo sem sistema. Requisito de sistema (RS) é o que o sistema tem de oferecer para dar conta delas.

## Como ler cada regra

| Coluna | O que diz |
|---|---|
| Situação | Se a regra está decidida: `Confirmada`, `A esclarecer` (falta informação ou há divergência) ou `Substituída por RN-XX` (fica para quem procurar o ID antigo) |
| No sistema novo | Onde a regra está hoje: `Funciona` (já vale nas telas e na API), `Em parte` (o que falta vem dito na regra), `No motor` (a regra está pronta em `pacotes/dominio`, falta ligar às telas) ou a fase do roadmap em que entra |
| Barreira | Em qual frente a regra trabalha (abaixo) |

O andamento do trabalho (planejado, em execução) é do roadmap, não deste catálogo. "No sistema novo" diz só se a regra já vale e onde.

## Como mudar o catálogo

- O ID nunca é reaproveitado. A próxima regra nova é a **RN-182** (a RN-140 e a RN-176 ficaram sem uso); o próximo requisito, o **RS-11**.
- Regra que deixa de valer vai para "Regras que saíram", em [normativo-a-validar.md](normativo-a-validar.md), com o motivo. Regra trocada por outra fica no lugar, como `Substituída por RN-XX`.
- Decisão do usuário que cria ou muda uma regra ganha uma linha em [decisoes.md](../../decisoes.md), no mesmo PR (sem adendos).
- O código deve citar o ID da regra que implementa (ex.: `// RN-36`).

## Barreiras de implementação

| Barreira | O que mede | Meta |
|---|---|---|
| Barreira de suporte | Até onde o sistema ajuda o escalante a não errar (validações, alertas, ferramentas) | Cobrir todo o processo que está sendo descoberto |
| Barreira de automação | Até onde o sistema faz as coisas sozinho, ao receber as entradas corretas | Alcançar a barreira de suporte |

| Valor | Significado |
|---|---|
| Base | Cadastro, modelo de dados ou configuração que sustenta as duas barreiras; vem primeiro |
| Suporte | Validação, alerta ou ferramenta para o escalante |
| Automação | O sistema executa sozinho |
| Ambas | O sistema valida o lançamento manual e também respeita a regra ao automatizar |

## Metas do sistema (RN-49 a RN-51)

Todo o sistema serve a duas metas; cada regra existe para atingir uma delas ou as duas. As regras de automação nunca impedem o escalante de fechar a escala: onde a automação para, o escalante decide à mão, com o apoio do sistema.

| ID | Regra | Situação | No sistema novo | Barreira |
|---|---|---|---|---|
| RN-49 | Meta 1: ativar as guarnições da meta de ativação de cada dia (RN-108, RN-109). | Confirmada | Funciona (Efetivo por dia mostra quantas foram ativadas) | Ambas |
| RN-50 | Meta 2: escalar as cotas recebidas (RN-33). | Confirmada | Em parte: as cotas restantes aparecem, e quem escala lança à mão (decisão de 18/12/2026) | Ambas |
| RN-51 | Para cada cota, o sistema mostra quanto foi recebido, quanto foi escalado e quanto resta (RN-114), e a quantidade por militar, como faz hoje a planilha de cotas. | Confirmada | Em parte: recebido e restante funcionam; a quantidade por militar, não | Suporte |
