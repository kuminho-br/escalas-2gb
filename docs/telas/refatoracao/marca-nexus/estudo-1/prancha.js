const s = (id, t) => `<svg ${t ? `width="${t}" height="${t}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
const assina = (id) => `<span class="assinatura">${s(id)}Nexus</span>`;

const direcoes = [
  {
    id: 'uniao', nome: 'União',
    diz: 'Duas peças iguais que se encaixam, uma virada para a outra. O que se vê entre elas é o N. A ideia vem da junta que une duas mangueiras: as duas pontas são iguais, e nenhuma manda na outra.',
    pesa: 'É a mais firme em tamanho pequeno e a que melhor fica ao lado de um brasão redondo. Em troca, letra dentro de círculo é uma forma comum: quem a torna própria é o corte de ponta a ponta, em duas cores.',
    forma: [s('uniao-1', 62), '+', s('uniao-2', 62), '=', s('uniao', 62)],
  },
  {
    id: 'elos', nome: 'Elos',
    diz: 'Um n e o mesmo n virado, que vira u, um passando por dentro do outro. São as letras do próprio nome, trançadas como cabo de salvamento e como a mangueira do brasão do 2º GB.',
    pesa: 'É a que diz “entrelaçar” ao pé da letra. Em troca, o N se lê com menos rapidez, e em 16 px o cruzamento quase some.',
    forma: [s('elos-1', 62), '+', s('elos-2', 62), '=', s('elos', 62)],
  },
  {
    id: 'faixa', nome: 'Faixa',
    diz: 'A faixa refletiva da farda faz o caminho do N. São três fios que andam juntos do começo ao fim: cada sistema continua sendo um, e o caminho é o mesmo.',
    pesa: 'É a mais marcante em tamanho grande e continua a faixa que já existe na tela inicial. Em troca, os três fios embolam em tamanho pequeno, e ela precisa de um segundo desenho, com dois fios, de 24 px para baixo.',
    pequena: 'faixa-p',
    forma: [s('faixa-1', 62), '×3', s('faixa-2', 62), '=', s('faixa', 62)],
  },
];

const secao = (d) => {
  const p = d.pequena ?? d.id;
  const t = (n) => `<figure>${s(n <= 24 ? p : d.id, n)}<figcaption>${n}</figcaption></figure>`;
  const app = (fundo, nome) => `<figure><span class="app ${fundo}">${s(d.id, 40)}</span><figcaption>${nome}</figcaption></figure>`;
  return `
  <section class="direcao" id="${d.id}-secao">
    <header><div><h2>${d.nome}</h2><p>${d.diz}</p></div><div><h3>O que pesa</h3><p>${d.pesa}</p></div></header>
    <div class="palcos"><div class="claro">${assina(d.id)}</div><div class="vinho">${assina(d.id)}</div><div class="escuro">${assina(d.id)}</div></div>
    <div class="provas">
      <div class="prova"><h3>Como se forma</h3><div class="forma">${d.forma.map((x) => (x[0] === '<' ? x : `<span>${x}</span>`)).join('')}</div></div>
      <div class="prova"><h3>Tamanhos, em pixels</h3><div class="tamanhos">${[64, 32, 24, 16].map(t).join('')}</div></div>
      <div class="prova"><h3>Aba do navegador e celular</h3><div style="display:grid;gap:18px"><div class="aba"><span>${s(p, 16)}Nexus</span></div><div class="celular">${app('vinho', 'Nexus')}${app('escuro', 'Nexus')}${app('claro" style="box-shadow:inset 0 0 0 1px #D3D8DE', 'Nexus')}</div></div></div>
      <div class="prova preto"><h3>Uma cor só</h3><div style="justify-self:center">${s(d.id, 92)}</div></div>
    </div>
  </section>`;
};

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Marca Nexus: três direções para o símbolo</h1>
    <p>As três partem da mesma ideia: unir e entrelaçar o que a Corporação já tem. São chapadas e de poucas formas, para não competir com os brasões, que são ilustrados. O nome está sempre na mesma letra, a do sistema, para a comparação ser só do símbolo.</p>
  </header>
  <nav class="trio claro" aria-label="As três direções">${direcoes.map((d) => `<a href="#${d.id}-secao">${s(d.id, 132)}<b>${d.nome}</b></a>`).join('')}</nav>
  ${direcoes.map(secao).join('')}
  <section class="fecho"><h2>Recomendação: União</h2><p>É a única que passa em todos os tamanhos com um desenho só, e a ideia dela é a do nome: partes iguais que se completam. A letra do nome e o ajuste fino das cores vêm depois da escolha do símbolo, e em seguida a convivência com os brasões, tela por tela.</p></section>`;
