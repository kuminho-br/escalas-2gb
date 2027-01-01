# Casos de uso por nível de acesso

Quem pode fazer o quê no Nexus: um diagrama para o militar comum e um para cada nível de acesso. Quem cuida: DOCUMENTAÇÃO. Conferido em 31/12/2026 com a `main` depois da 9.4.1. As regras citadas estão no [catálogo](negocio/regras/LEIAME.md).

## Como ler

- **Nível de acesso** é o que a pessoa **edita**: é dado numa unidade, vale nela e nas de baixo, e tem período (RN-115). Uma pessoa pode ter mais de um (ex.: auxiliar na 1ª SB e gestor no 2º GB). Sem nível vigente, ela é **militar comum**.
- **O que a pessoa vê** de quem ela não edita vem das camadas de visão, que se somam: todos, oficial e coordenador (RN-133). O administrador ajusta a borda em Configurações › Quem vê o quê.
- Os níveis, do menor para o maior: **auxiliar administrativo** (o escalante), **gestor**, **coordenador** e **administrador**. Cada um faz tudo o que o anterior faz. O **gestor delegado** é um auxiliar que recebeu do gestor os poderes dele por um período, menos o de mexer no nível de gestor (RN-138).
- **Competência:** uma unidade pode cuidar de um assunto (Pecúlio, Escalas, Instrução ou Ocorrências) de outras unidades. Quem tem nível nela age nessas outras, só naquele assunto.
- **O Pecúlio depende de onde está o nível, não de qual é:** quem tem nível numa unidade **acima** da lotação do militar (a "SP") edita a ficha dele; quem tem nível só na lotação edita as Habilitações e vê o resto (RN-135).
- A API confere o nível na unidade pedida em toda gravação, mesmo que a tela esconda o botão. Nenhuma regra de acesso impede o escalante de montar ou corrigir a escala.

## Módulos da tela inicial

Cada módulo é um bloco da tela inicial; os mais usados pela pessoa vêm primeiro.

| Módulo | Quem vê o bloco | O que tem |
|---|---|---|
| Confecção de escalas | quem tem nível de acesso; só para consulta, quem vê a escala em montagem de alguma unidade | Efetivo do dia, Grade geral, Escala do mês, Escala dos oficiais (gestor), Painel do mês, Voluntariado, Cotas, os cadastros (Militares, Turnos, Modelos de guarnição, Escalas e Feriados) e Configurações da escala |
| Visualização de escalas | todos | Minha escala, Escalas da corporação e Efetivo do dia |
| Meu voluntariado | todo militar | O calendário em que ele marca os dias em que pode trabalhar |
| Pecúlio Digital | todos | Pecúlio Geral (a busca de militares); quem cuida do Pecúlio tem também o Pecúlio da unidade, os Aniversários e as Atualizações pedidas |
| Árvore hierárquica | quem tem nível de acesso | As unidades e os tipos de unidade |
| Instruções | todo militar | Esta semana, o registro da instrução do dia, o Cronograma, o Painel, o Acervo e o Quiz |
| Ocorrências | todo militar | As ocorrências e as guarnições do dia, o mapa, a tabela, o Espelho do Mapa, os incêndios florestais e as listas |
| Minha ficha | todos | Os próprios dados; altera o próprio telefone e pede a correção do resto |
| Configurações | todos | Cada seção aparece para quem a vê; o militar comum vê só as próprias preferências |
| Laboratório | o administrador e quem ele libera | As ferramentas em teste, com dados falsos |

A tela inicial tem ainda os avisos, as missões, as publicações, os links úteis, a busca e, quando há votação, a Enquete dos destaques.

## Matriz resumo

| Caso de uso | Militar comum | Auxiliar | Gestor | Coordenador | Administrador |
|---|:-:|:-:|:-:|:-:|:-:|
| Entrar; criar a senha no primeiro acesso; Minha ficha e preferências | ✔ | ✔ | ✔ | ✔ | ✔ |
| Consultar militares (o que as camadas de visão liberam) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Ver a Minha escala e as escalas em prévia ou publicadas (RN-118, RN-121) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Marcar o próprio voluntariado, de hoje ao fim do mês seguinte (RN-122) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Pedir permuta, ou oferecer um serviço no mural (RN-87, RN-88) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Registrar a instrução do dia, de serviço ou da unidade (RN-148) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Despachar ocorrências: pela função na escala, habilitado ou por assumir o despacho (RN-154) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Montar a escala; lançar a prévia; voluntariado e cadastros da escala | — | ✔ | ✔ | ✔ | ✔ |
| Editar as Habilitações (motorista e CNH) dos militares da unidade | — | ✔ | ✔ | ✔ | ✔ |
| Gerar senha provisória e desativar acesso (RS-08) | — | ✔ | ✔ | ✔ | ✔ |
| Editar a ficha no Pecúlio, com nível acima da lotação (a SP) | — | ✔ | ✔ | ✔ | ✔ |
| Trazer e tirar o militar externo (RN-32) | — | ✔ | ✔ | ✔ | ✔ |
| Gerar o PDF da escala e exportar para o ESE (RN-121, RN-173) | — | ✔ | ✔ | ✔ | ✔ |
| Publicar e republicar a escala (RN-119) | — | — | ✔ | ✔ | ✔ |
| Alterar o passado, com justificativa (RN-85) | — | — | ✔ | ✔ | ✔ |
| Remessar a escala cumprida (RN-177) | — | — | ✔ | ✔ | ✔ |
| Autorizar, recusar e desfazer permuta (RN-88) | — | — | ✔ | ✔ | ✔ |
| Meta padrão e configurações da escala do nível | — | — | ✔ | ✔ | ✔ |
| Escala dos oficiais (participantes, oficiais de outras unidades, abrir o mês, publicar) | — | — | ✔ | ✔ | ✔ |
| Dar e encerrar níveis de gestor e auxiliar (RN-132) | — | — | ✔ | ✔ | ✔ |
| Editar a árvore abaixo da sua unidade (RN-134) | — | — | ✔ | ✔ | ✔ |
| Ver as unidades irmãs e o que está abaixo delas, sem editar | — | — | — | ✔ | ✔ |
| Dar o nível de coordenador | — | — | ✔ (unidade abaixo) | — | ✔ |
| Catálogos do sistema, tipos de unidade e Quem vê o quê | — | — | — | — | ✔ |
| Apagar um militar; desfazer a remessa | — | — | — | — | ✔ |

## Militar comum

```mermaid
flowchart LR
    U(["Militar comum"])
    subgraph SIS["Nexus"]
        E(["Entrar e criar a senha"])
        F(["Minha ficha: corrigir o telefone"])
        C(["Consultar militares"])
        ME(["Minha escala"])
        MV(["Meu voluntariado"])
        ES(["Escalas em prévia ou publicadas"])
        PM(["Pedir permuta"])
        IN(["Instruções e Quiz"])
        S(["Senha nova por código<br/>no e-mail institucional"])
    end
    U --> E
    U --> F
    U --> C
    U --> ME
    U --> MV
    U --> ES
    U --> PM
    U --> IN
    U --> S
```

- Vê os próprios serviços na Minha escala, com quem compõe a guarnição. Vê as escalas em prévia da unidade em que está lotado (e das de baixo), as em que está escalado e as publicadas de toda a corporação. Nunca vê rascunho.
- Marca o próprio voluntariado quando quiser, de hoje ao fim do mês seguinte. O horário de um serviço já escalado fica travado a partir da prévia.
- Pede permuta pela Minha escala, com o aceite do colega, ou oferece o serviço no mural. A troca só vale quando o gestor autoriza.
- Entra pela primeira vez, ou troca a senha esquecida, com um código que chega no e-mail institucional (RS-08).
- Na Consulta, vê de cada militar o que a borda libera para as camadas dele. O oficial vê mais (contato, situação, afastamentos e dados da escala, na borda inicial) e vê a prévia da escala dos oficiais.
- Não vê o registro das alterações no passado nem as correções do voluntariado.

## Auxiliar administrativo (o escalante)

```mermaid
flowchart LR
    U(["Auxiliar administrativo"])
    subgraph SIS["Nexus"]
        M(["Montar e conferir a escala"])
        P(["Lançar a prévia"])
        V(["Lançar e corrigir o voluntariado"])
        H(["Habilitações dos militares"])
        A(["Gerar senha provisória"])
        EX(["Trazer o militar externo"])
        DO(["Gerar o PDF e<br/>exportar para o ESE"])
        PE(["Pecúlio, se o nível<br/>está acima da lotação"])
        T(["Tudo do militar comum"])
    end
    U --> M
    U --> P
    U --> V
    U --> H
    U --> A
    U --> EX
    U --> DO
    U --> PE
    U --> T
```

- Monta a escala da unidade e das de baixo (pré-escala, vagas, acúmulo, trocas) e lança a prévia. Corrige uma escala publicada: a mudança a põe "em retificação" até o gestor republicar.
- Não altera turno que já começou fora do rascunho ("Este turno já começou. Só o gestor altera o passado.").
- Lança o voluntariado de quem não marcou; corrigir o que o militar marcou fica no registro.
- Traz e tira o militar de outra unidade. Não dá nível a ninguém, nem muda o próprio.

## Gestor

```mermaid
flowchart LR
    U(["Gestor"])
    subgraph SIS["Nexus"]
        T(["Tudo do auxiliar"])
        PU(["Publicar e republicar"])
        PA(["Alterar o passado,<br/>com justificativa"])
        PT(["Autorizar permutas"])
        RM(["Remessar a escala"])
        CF(["Meta padrão e<br/>configurações da escala"])
        OF(["Escala dos oficiais"])
        NV(["Dar níveis de gestor e auxiliar"])
        AR(["Editar a árvore abaixo"])
    end
    U --> T
    U --> PU
    U --> PA
    U --> PT
    U --> RM
    U --> CF
    U --> OF
    U --> NV
    U --> AR
```

- Dá e encerra os níveis de gestor e de auxiliar na sua unidade e abaixo, e o de coordenador nas unidades abaixo. Delega os seus poderes a um auxiliar, por um período (RN-138). Não encerra o próprio último nível de gestor.
- Na árvore, cria unidades abaixo da sua, renomeia a sua e as de baixo, e move, extingue e exclui só as de baixo.

## Coordenador

```mermaid
flowchart LR
    U(["Coordenador"])
    subgraph SIS["Nexus"]
        T(["Tudo do gestor,<br/>na sua unidade e abaixo"])
        VI(["Ver as unidades irmãs<br/>e o que está abaixo delas"])
    end
    U --> T
    U --> VI
```

- Vale em qualquer unidade, menos na raiz. Nas irmãs, vê pela camada própria (inclusive a escala em montagem, "Só consulta") e não grava nada.
- É dado pelo gestor de uma unidade acima ou pelo administrador; quem o tem não o dá.

## Administrador

```mermaid
flowchart LR
    U(["Administrador"])
    subgraph SIS["Nexus"]
        T(["Tudo, em toda a árvore"])
        NV(["Dar qualquer nível"])
        CA(["Catálogos, tipos de unidade<br/>e Quem vê o quê"])
        AP(["Apagar um militar"])
        RE(["Desfazer a remessa"])
        LB(["Módulos em desenvolvimento<br/>e Laboratório"])
    end
    U --> T
    U --> NV
    U --> CA
    U --> AP
    U --> RE
    U --> LB
```

- É dado na raiz e vale em toda a árvore, sem depender da lotação. Continua sendo um militar: aparece em buscas, listas e escalas como qualquer outro da sua lotação.
- Os catálogos do sistema (postos e graduações, situações do militar, tipos de afastamento, funções do militar) e os tipos de unidade são só dele. O único administrador não encerra o próprio nível.

## Pontos em aberto

| Ponto | Situação |
|---|---|
| Controle de acesso personalizado (o gestor cria regras para militares específicos) | Fase posterior; a CONCEPÇÃO modela (decisão de 23/11/2026). |
| Jornada dos oficiais | Por ora, a do Adm (P-37). |
