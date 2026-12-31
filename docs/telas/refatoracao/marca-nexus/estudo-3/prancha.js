const s = (id, t) => `<svg ${t ? `width="${t}" height="${t}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
// o cabo solto, ampliado no trecho em que a reta vira a volta
const dePerto = (id) => `<svg class="perto" viewBox="9 27 56 42" aria-hidden="true"><use href="#${id}-1" width="100" height="100"/></svg>`;

const desenhos = [
  {
    id: 'torcido', nome: 'Torcido',
    diz: 'Riscos oblíquos para um lado só, de borda a borda. É a corda torcida, de três pernas.',
    pesa: 'O desenho de corda mais conhecido. Em troca, a borda fica recortada e, na volta, os riscos abrem em leque.',
  },
  {
    id: 'fino', nome: 'Torcido fino',
    diz: 'O mesmo torcido, com mais riscos e mais finos.',
    pesa: 'Fica mais leve e mais regular. Em troca, lembra tanto um cabo de aço quanto uma corda, e é o primeiro a embolar quando o símbolo diminui.',
  },
  {
    id: 'cordao', nome: 'Cordão',
    diz: 'O torcido com um entalhe redondo em cada ponta de risco: a borda fica ondulada, como as pernas de uma corda.',
    pesa: 'A borda também diz corda, até em uma cor só. Em troca, é o desenho mais carregado, e o contorno do n perde a limpeza.',
  },
  {
    id: 'riscado', nome: 'Riscado',
    diz: 'Riscos oblíquos para um lado só, por dentro do cabo. As bordas ficam inteiras.',
    pesa: 'Mantém o contorno limpo do n e muda pouco quando o cabo fica liso nos tamanhos pequenos. Em troca, lembra menos a corda torcida e mais a capa de um cabo.',
  },
  {
    id: 'pintas', nome: 'Pintas',
    diz: 'Um padrão: duas fileiras de pintas oblíquas, todas para o mesmo lado, uma desencontrada da outra.',
    pesa: 'É o desenho que mais se parece com a capa dos cabos trançados. Em troca, as pintas são miúdas e fecham cedo quando o símbolo diminui.',
  },
  {
    id: 'losangos', nome: 'Losangos',
    diz: 'Um padrão: riscos cruzados que formam uma fileira de losangos, com as bordas inteiras.',
    pesa: 'Sem lado, fica igual nas duas pernas do cabo. Em troca, pode ser lido como costura ou cadarço, e não como corda.',
  },
];

const secao = (c) => {
  const assina = (fundo) => `<div class="${fundo}"><span class="assinatura">${s(c.id)}Nexus</span></div>`;
  const t = (n) => `<figure>${s(n <= 32 ? 'liso' : c.id, n)}<figcaption>${n}</figcaption></figure>`;
  const app = (fundo) => `<span class="app ${fundo} ${fundo === 'claro' ? 'borda' : ''}">${s(c.id, 48)}</span>`;
  return `
  <section class="direcao" id="${c.id}-secao">
    <header><div><h2>${c.nome}</h2><p>${c.diz}</p></div><div><h3>O que pesa</h3><p>${c.pesa}</p></div></header>
    <div class="palcos">${['claro', 'vinho', 'escuro'].map(assina).join('')}</div>
    <div class="provas">
      <div class="prova"><h3>O cabo de perto</h3><div>${dePerto(c.id)}</div></div>
      <div class="prova"><h3>Tamanhos, em pixels</h3><div class="tamanhos">${[64, 48, 32, 24, 16].map(t).join('')}</div></div>
      <div class="prova"><h3>Aba do navegador e celular</h3><div style="display:grid;gap:18px"><div class="aba"><span>${s('liso', 16)}Nexus</span></div><div class="celular">${['claro', 'escuro', 'vinho'].map(app).join('')}</div></div></div>
      <div class="prova preto"><h3>Uma cor só</h3><div style="justify-self:center">${s(c.id, 92)}</div></div>
    </div>
  </section>`;
};

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Marca Nexus: o detalhe do cabo</h1>
    <p>O elo escolhido é o Com trava: o mosquetão em D, com a trava de rosca, e o cabo que passa por dentro dele. O mosquetão é o mesmo em toda a prancha. Muda só o desenho do cabo, que saiu das setas: quatro versões com riscos oblíquos para um lado só e duas com padrão.</p>
    <p>Em todas, de 32 px para baixo o cabo fica liso, porque o detalhe não cabe. Por isso a aba do navegador é igual nas seis.</p>
  </header>
  <nav class="trio claro" aria-label="Os seis desenhos do cabo">${desenhos.map((c) => `<a href="#${c.id}-secao">${s(c.id, 150)}<b>${c.nome}</b></a>`).join('')}</nav>
  ${desenhos.map(secao).join('')}
  <section class="fecho"><h2>Recomendação: Riscado</h2><p>Tem os riscos oblíquos para um lado só, como numa corda, e guarda as bordas inteiras: o n continua limpo ao lado do mosquetão, e o símbolo muda pouco quando o cabo fica liso nos tamanhos pequenos. A segunda opção é o Torcido, que é o desenho mais conhecido de corda. A letra do nome e o ajuste das cores vêm depois da escolha, e em seguida a convivência com os brasões, tela por tela.</p></section>`;
