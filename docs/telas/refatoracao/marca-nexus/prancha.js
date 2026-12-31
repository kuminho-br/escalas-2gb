// A marca do Nexus, como ficou decidida em 30/12/2026: o elo Com trava, o cabo Riscado e o nome em caixa alta.
const s = (id, t) => `<svg ${t ? `width="${t}" height="${t}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
// a assinatura: o símbolo e o nome. Com o símbolo de 32 px para baixo, entra o cabo liso
const assina = (cls = '', pequeno = false) => `<span class="assinatura l-caixa ${cls}">${s(pequeno ? 'marca-p' : 'marca')}<span class="nome">NEXUS</span></span>`;
const comDescricao = `<span class="assinatura l-caixa descrita">${s('marca')}<span><span class="nome">NEXUS</span><span class="descricao">Sistema Integrado de Gestão do CBMPE</span></span></span>`;
const cartao = (fundo, titulo, texto, dentro = assina()) => `<figure class="cartao"><div class="${fundo}">${dentro}</div><figcaption><b>${titulo}</b>${texto}</figcaption></figure>`;

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Marca Nexus</h1>
    <p>A marca do sistema, como ficou decidida. O símbolo é um elo: o cabo vem de baixo e passa por dentro do mosquetão, que vem de cima. O nome vai em caixa alta, na letra dos títulos do sistema. A convivência com os brasões está em <a href="convivencia.html">outra prancha</a>, e a tela de entrar tem o <a href="entrar.html">estudo dela</a>.</p>
  </header>

  <section class="palcos final">${['claro', 'vinho', 'escuro'].map((f) => `<div class="${f}">${assina()}</div>`).join('')}</section>

  <section class="simbolo claro" style="margin-top:16px">
    ${s('marca', 220)}
    <div>
      <h2>O símbolo</h2>
      <p>O mosquetão em D, com a trava de rosca fechada, e o cabo riscado. Com o símbolo de 40 px para cima, o cabo leva os riscos. De 32 px para baixo, o cabo fica liso.</p>
      <div class="tamanhos">${[64, 48, 40].map((n) => `<figure>${s('marca', n)}<figcaption>${n}</figcaption></figure>`).join('')}<span class="divisa"></span>${[32, 24, 16].map((n) => `<figure>${s('marca-p', n)}<figcaption>${n}</figcaption></figure>`).join('')}</div>
    </div>
  </section>

  <section class="bloco">
    <header><h2>As cores</h2><p>As cores são as da identidade do sistema; nenhuma é nova.</p></header>
    <div class="cartoes tres">
      ${cartao('claro', 'Fundo claro', 'Cabo vinho; mosquetão e nome na cor tinta.')}
      ${cartao('vinho', 'Fundo vinho', 'Tudo branco. O risco do cabo separa as duas peças.')}
      ${cartao('escuro', 'Fundo escuro', 'Cabo brasa, mosquetão prata e nome branco.')}
      ${cartao('mono', 'Uma cor, sobre claro', 'Tudo na cor tinta: carimbo, documento em preto e branco.')}
      ${cartao('nega', 'Uma cor, sobre escuro', 'Tudo branco: sobre foto ou fundo preto.')}
    </div>
  </section>

  <section class="bloco">
    <header><h2>Os arranjos</h2><p>A mesma marca em quatro montagens, para caber em cada lugar. O nome é sempre o mesmo desenho.</p></header>
    <div class="cartoes quatro">
      ${cartao('claro', 'Deitada', 'A principal: barra do topo e rodapé da tela inicial.')}
      ${cartao('claro', 'Em pé', 'Para espaços estreitos ou quadrados, como a capa de um documento.', `<span class="assinatura em-pe l-caixa">${s('marca')}<span class="nome">NEXUS</span></span>`)}
      ${cartao('claro', 'Só o símbolo', 'Aba do navegador, ícone do celular (fundo vinho) e a barra do topo em tela estreita.', `<span class="assinatura so">${s('marca')}</span>`)}
      ${cartao('claro', 'Com a descrição', 'O nome em caixa alta e a frase em letra comum, numa linha só. É o arranjo da tela de entrar, ao lado do brasão do CBMPE.', comDescricao)}
    </div>
  </section>

  <section class="bloco">
    <header><h2>As medidas</h2><p>Duas regras para a marca não ficar apertada nem ilegível.</p></header>
    <div class="cartoes dois">
      <figure class="cartao"><div class="claro"><span class="respiro">${assina()}</span></div><figcaption><b>Respiro</b>Em volta da marca fica livre, no mínimo, meia altura do símbolo. Nada entra nessa área: nem texto, nem brasão, nem a borda da tela.</figcaption></figure>
      <figure class="cartao"><div class="claro minimos"><span style="font-size:22px">${assina('', true)}</span><span class="assinatura so" style="font-size:14.3px">${s('marca-p')}</span></div><figcaption><b>Tamanho mínimo</b>A marca deitada vai até o símbolo com 24 px de altura. Abaixo disso entra só o símbolo, até 16 px.</figcaption></figure>
    </div>
  </section>

  <section class="fecho"><h2>Como se chegou aqui</h2><p>Os estudos estão nas subpastas: <a href="estudo-1/index.html">as três direções do símbolo</a>, <a href="estudo-2/index.html">as quatro versões do elo</a>, <a href="estudo-3/index.html">os seis desenhos do cabo</a>, <a href="estudo-4/index.html">a letra do nome</a> e <a href="estudo-5/index.html">a primeira proposta da convivência com os brasões</a>.</p></section>`;
