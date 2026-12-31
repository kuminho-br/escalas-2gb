const s = (id, t) => `<svg ${t ? `width="${t}" height="${t}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;

const letras = [
  {
    id: 'sistema', nome: 'Do sistema', texto: 'Nexus',
    diz: 'A letra dos títulos do sistema, com a inicial maiúscula. É a que apareceu nos estudos até aqui.',
    pesa: 'Não traz nada novo para a tela: o nome parece um título como os outros. É a mais discreta.',
  },
  {
    id: 'caixa', nome: 'Caixa alta', texto: 'NEXUS',
    diz: 'A mesma letra, toda em maiúsculas, mais pesada e com as letras um pouco afastadas.',
    pesa: 'Fica com cara de nome próprio e de sigla, como os dizeres dos brasões e das viaturas. Em troca, ocupa mais largura.',
  },
  {
    id: 'minusculas', nome: 'Minúsculas', texto: 'nexus',
    diz: 'A letra dos textos do sistema, toda em minúsculas. O n e o u do nome repetem as duas peças do símbolo.',
    pesa: 'A mais amistosa e a que mais conversa com o símbolo. Em troca, é a menos formal ao lado de um brasão.',
  },
  {
    id: 'alta', nome: 'Alta', texto: 'NEXUS',
    diz: 'A letra dos números grandes do sistema: maiúsculas altas e estreitas.',
    pesa: 'A de mais personalidade, e ocupa pouca largura. Em troca, disputa a atenção com o símbolo, que já tem bastante detalhe.',
  },
];
const escolhida = letras[1];

// a assinatura: o símbolo e o nome. Abaixo de 32 px de símbolo, entra o cabo liso
const assina = (l, cls = '', pequeno = false) => `<span class="assinatura l-${l.id} ${cls}">${s(pequeno ? 'marca-p' : 'marca')}<span class="nome">${l.texto}</span></span>`;

const linhaDaLetra = (l) => `
  <article class="letra">
    <div class="fala"><h3>${l.nome}</h3><p>${l.diz}</p><p class="apagado">${l.pesa}</p></div>
    <div class="claro grande">${assina(l)}</div>
    <div class="pilha">
      <div class="vinho">${assina(l)}</div>
      <div class="escuro">${assina(l)}</div>
      <div class="claro barra">${assina(l, '', true)}<span class="rotulo">na altura da barra do topo</span></div>
    </div>
  </article>`;

const descrita = (l, cls = '', jeito = '', frase = 'Sistema Integrado de Gestão do CBMPE') => `<span class="assinatura l-${l.id} descrita ${cls} ${jeito}">${s('marca')}<span><span class="nome">${l.texto}</span><span class="descricao">${frase}</span></span></span>`;
const cor = (fundo, titulo, texto) => `<figure class="cartao"><div class="${fundo}">${assina(escolhida)}</div><figcaption><b>${titulo}</b>${texto}</figcaption></figure>`;

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Marca Nexus: a assinatura</h1>
    <p>O símbolo está escolhido: o mosquetão em D, com a trava de rosca, e o cabo riscado que passa por dentro dele. Esta prancha fecha o resto da marca: a letra do nome, as cores em cada fundo, os arranjos e as medidas.</p>
  </header>

  <section class="simbolo claro">
    ${s('marca', 220)}
    <div>
      <h2>O símbolo</h2>
      <p>Com o símbolo de 40 px para cima, o cabo leva os riscos. De 32 px para baixo, o cabo fica liso.</p>
      <div class="tamanhos">${[64, 48, 40].map((n) => `<figure>${s('marca', n)}<figcaption>${n}</figcaption></figure>`).join('')}<span class="divisa"></span>${[32, 24, 16].map((n) => `<figure>${s('marca-p', n)}<figcaption>${n}</figcaption></figure>`).join('')}</div>
    </div>
  </section>

  <section class="bloco">
    <header><h2>A letra do nome</h2><p>Quatro opções, todas com letras que o sistema já usa: nenhuma pede fonte nova. Em cada linha, a assinatura grande, nos fundos vinho e escuro e no tamanho em que aparece na barra do topo.</p></header>
    ${letras.map(linhaDaLetra).join('')}
    <p class="recomendo"><b>Recomendação: Caixa alta.</b> O símbolo tem curvas e detalhe; as maiúsculas retas dão a ele uma base firme e deixam claro que Nexus é o nome do sistema. É também a que melhor acompanha os dizeres dos brasões, que são em maiúsculas.</p>
  </section>

  <section class="bloco">
    <header><h2>As cores</h2><p>As cores são as da identidade do sistema; nenhuma é nova. As peças mostradas daqui em diante usam a letra recomendada.</p></header>
    <div class="cartoes tres">
      ${cor('claro', 'Fundo claro', 'Cabo vinho; mosquetão e nome na cor tinta.')}
      ${cor('vinho', 'Fundo vinho', 'Tudo branco. O risco do cabo separa as duas peças.')}
      ${cor('escuro', 'Fundo escuro', 'Cabo brasa, mosquetão prata e nome branco.')}
      ${cor('mono', 'Uma cor, sobre claro', 'Tudo na cor tinta: carimbo, documento em preto e branco.')}
      ${cor('nega', 'Uma cor, sobre escuro', 'Tudo branco: sobre foto ou fundo preto.')}
      ${cor('aco', 'Alternativa: mosquetão em aço', 'O mosquetão cinza, como o metal. Perde contraste no fundo claro; por isso a proposta é a tinta.')}
    </div>
  </section>

  <section class="bloco">
    <header><h2>A folga da Caixa alta</h2><p>A folga é o espaço entre as letras. A primeira é a que você viu; as outras vão fechando.</p></header>
    <div class="cartoes quatro folgas">
      ${[['', 'A de antes'], ['f-menor', 'Um pouco menor'], ['f-pouca', 'Bem menor'], ['f-sem', 'Sem folga']].map(([cls, nome]) => `<figure class="cartao"><div class="claro">${assina(letras[1], cls)}</div><figcaption><b>${nome}</b></figcaption></figure>`).join('')}
    </div>
  </section>

  <section class="bloco">
    <header><h2>Os arranjos</h2><p>A mesma marca em quatro montagens, para caber em cada lugar. Uma linha para a letra Do sistema, uma para a Caixa alta com a folga de antes e uma para a Caixa alta com a folga um pouco menor. O arranjo só com o símbolo é o mesmo em todas.</p></header>
    <div class="arranjos">
      ${[[letras[0], 'Do sistema', ''], [letras[1], 'Caixa alta, folga de antes', ''], [letras[1], 'Caixa alta, folga um pouco menor', 'f-menor']].map(([l, rotulo, cls]) => `
      <div class="peca claro"><span class="qual">${rotulo}</span>${assina(l, cls)}</div>
      <div class="peca claro"><span class="qual">${rotulo}</span><span class="assinatura em-pe l-${l.id} ${cls}">${s('marca')}<span class="nome">${l.texto}</span></span></div>
      <div class="peca claro"><span class="qual">${rotulo}</span>${descrita(l, cls)}</div>`).join('')}
      <div class="peca claro so-simbolo"><span class="assinatura so">${s('marca')}</span></div>
      <p class="legenda"><b>Deitada</b>A principal: barra do topo, menu, tela de entrar.</p>
      <p class="legenda"><b>Em pé</b>Para espaços estreitos ou quadrados, como a capa de um documento.</p>
      <p class="legenda"><b>Com a descrição</b>O nome com a frase que diz o que o sistema é. A frase é proposta minha e ainda espera a sua decisão.</p>
      <p class="legenda"><b>Só o símbolo</b>Aba do navegador, ícone do celular e o menu recolhido.</p>
    </div>
  </section>

  <section class="bloco">
    <header><h2>Misturar as duas letras</h2><p>A pergunta: usar a Caixa alta na marca deitada e em pé, e a Do sistema só no arranjo com a descrição. À esquerda, a mistura como alguém a encontraria no sistema. Ao lado, dois jeitos de resolver a descrição sem trocar a letra do nome.</p></header>
    <div class="cartoes tres">
      <figure class="cartao"><div class="claro dupla">${assina(letras[1], 'f-menor')}${descrita(letras[0])}</div><figcaption><b>A mistura</b>O nome fica com dois desenhos: NEXUS na barra do topo e Nexus na tela de entrar. Quem vê os dois pode achar que são marcas diferentes.</figcaption></figure>
      <figure class="cartao"><div class="claro">${descrita(letras[1], 'f-menor', 'em-bloco', 'Sistema Integrado<br>de Gestão do CBMPE')}</div><figcaption><b>Caixa alta, descrição em maiúsculas</b>A frase passa para maiúsculas pequenas, em duas linhas da largura do nome. Nome e frase viram um bloco só.</figcaption></figure>
      <figure class="cartao"><div class="claro">${descrita(letras[0])}</div><figcaption><b>Do sistema em tudo</b>A que você achou melhor com a descrição, usada também na marca deitada e em pé.</figcaption></figure>
    </div>
  </section>

  <section class="bloco">
    <header><h2>As medidas</h2><p>Duas regras para a marca não ficar apertada nem ilegível.</p></header>
    <div class="cartoes dois">
      <figure class="cartao"><div class="claro"><span class="respiro">${assina(escolhida)}</span></div><figcaption><b>Respiro</b>Em volta da marca fica livre, no mínimo, meia altura do símbolo. Nada entra nessa área: nem texto, nem brasão, nem a borda da tela.</figcaption></figure>
      <figure class="cartao"><div class="claro minimos"><span style="font-size:22px">${assina(escolhida, '', true)}</span><span class="assinatura so" style="font-size:14.3px">${s('marca-p')}</span></div><figcaption><b>Tamanho mínimo</b>A marca deitada vai até o símbolo com 24 px de altura. Abaixo disso entra só o símbolo, até 16 px.</figcaption></figure>
    </div>
  </section>

  <section class="fecho"><h2>O que vem depois</h2><p>Com a letra escolhida, a marca está fechada e passo aos mockups da convivência com os brasões, tela por tela: entrar, menu, barra do topo, rodapé, documentos, aba do navegador e ícone do celular.</p></section>`;
