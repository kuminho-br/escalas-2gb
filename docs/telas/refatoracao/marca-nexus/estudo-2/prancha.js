const s = (id, t, cls = '') => `<svg ${t ? `width="${t}" height="${t}"` : ''} class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
// a versão "No quadro" leva o fundo junto: em cada palco ela usa o quadro que contrasta com ele
const QUADRO = { claro: 'q-vinho', vinho: 'q-claro', escuro: 'q-escuro', preto: 'q-preto' };

const versoes = [
  {
    id: 'aberto', nome: 'Aberto',
    diz: 'A mais próxima do desenho que você escolheu. O mosquetão continua lido como um u: as duas hastes sobem e saem do desenho, e a trava de rosca numa delas diz que é um mosquetão. O cabo é torcido.',
    pesa: 'Mantém a leitura das letras n e u. Em troca, é a que menos parece um mosquetão: sem o fecho em cima, a trava pode passar por um detalhe qualquer.',
  },
  {
    id: 'inteiro', nome: 'Inteiro',
    diz: 'O mosquetão aparece fechado, oval, com o gatilho marcado por dois cortes. O cabo torcido passa por dentro dele.',
    pesa: 'Nada fica aberto: é um elo fechado, preso ao cabo. Em troca, o u some, e sem a trava o mosquetão lembra um elo de corrente.',
  },
  {
    id: 'trava', nome: 'Com trava',
    diz: 'O mosquetão em D, com a trava de rosca fechada sobre o gatilho. O cabo é trançado, como os de capa e alma, com a espinha de peixe da capa.',
    pesa: 'É a que mais parece o equipamento, e o cabo trançado mantém as bordas inteiras. Em troca, o u também some, e é a versão com mais detalhe.',
  },
  {
    id: 'quadro', nome: 'No quadro', quadro: true,
    diz: 'O desenho da versão Aberto dentro de um quadro. O mosquetão entra pela borda de cima e o cabo pela borda de baixo: é o “vindo de cima” e o “vindo de baixo” ao pé da letra.',
    pesa: 'O quadro já é o ícone do celular, sem adaptação. Em troca, o símbolo passa a depender dele: ao lado do nome e de um brasão, ocupa mais espaço e pesa mais.',
  },
];

const secao = (v) => {
  const q = (fundo) => (v.quadro ? QUADRO[fundo] : '');
  const assina = (fundo) => `<div class="${fundo}"><span class="assinatura">${s(v.id, 0, q(fundo))}Nexus</span></div>`;
  const t = (n) => `<figure>${s(n <= 32 ? `${v.id}-p` : v.id, n, q('claro'))}<figcaption>${n}</figcaption></figure>`;
  const app = (fundo) => (v.quadro
    ? `<span class="app ${fundo === 'vinho' ? 'borda' : ''}">${s(v.id, 68, QUADRO[fundo])}</span>`
    : `<span class="app ${fundo} ${fundo === 'claro' ? 'borda' : ''}">${s(v.id, 48)}</span>`);
  return `
  <section class="direcao" id="${v.id}-secao">
    <header><div><h2>${v.nome}</h2><p>${v.diz}</p></div><div><h3>O que pesa</h3><p>${v.pesa}</p></div></header>
    <div class="palcos">${['claro', 'vinho', 'escuro'].map(assina).join('')}</div>
    <div class="provas">
      <div class="prova"><h3>Como se forma</h3><div class="forma">${s(`${v.id}-1`, 62)}<span>+</span>${s(`${v.id}-2`, 62)}<span>=</span>${s(v.id, 62, q('claro'))}</div></div>
      <div class="prova"><h3>Tamanhos, em pixels</h3><div class="tamanhos">${[64, 32, 24, 16].map(t).join('')}</div></div>
      <div class="prova"><h3>Aba do navegador e celular</h3><div style="display:grid;gap:18px"><div class="aba"><span>${s(`${v.id}-p`, 16, q('claro'))}Nexus</span></div><div class="celular">${['claro', 'escuro', 'vinho'].map(app).join('')}</div></div></div>
      <div class="prova preto"><h3>Uma cor só</h3><div style="justify-self:center">${s(v.id, 92, q('preto'))}</div></div>
    </div>
  </section>`;
};

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Marca Nexus: o elo de cabo e mosquetão</h1>
    <p>A direção escolhida é a dos Elos, agora com a sua ideia: o n vermelho é um cabo que vem de baixo, e o u é um mosquetão que vem de cima. O cabo passa por dentro do mosquetão: entra por trás, embaixo, e sai pela frente, em cima. Assim a volta do cabo e a base do mosquetão aparecem inteiras.</p>
    <p>São quatro versões do mesmo elo. Muda o quanto o mosquetão é desenhado por inteiro e o tipo do cabo. Em todas, de 32 px para baixo o cabo fica liso, porque a textura não cabe.</p>
  </header>
  <nav class="trio claro" aria-label="As quatro versões">${versoes.map((v) => `<a href="#${v.id}-secao">${s(v.id, 132, v.quadro ? 'q-vinho' : '')}<b>${v.nome}</b></a>`).join('')}</nav>
  ${versoes.map(secao).join('')}
  <section class="fecho"><h2>Recomendação: Com trava</h2><p>É a que se reconhece de primeira como cabo e mosquetão, e continua com poucas formas chapadas, que não competem com os brasões. As peças também combinam entre si: o mosquetão de uma versão com o cabo de outra, ou qualquer uma delas dentro do quadro. A letra do nome e o ajuste das cores vêm depois da escolha, e em seguida a convivência com os brasões, tela por tela.</p></section>`;
