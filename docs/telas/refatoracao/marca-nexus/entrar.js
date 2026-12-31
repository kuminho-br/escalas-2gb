// Estudo da tela de entrar: o brasão do CBMPE, um traço e o Nexus com a descrição, em várias composições e sete cores. Escolhida em 30/12/2026: com foto, vinho escuro.
// Toda tela é a mesma peça (figura, marca e formulário); a composição e a cor são só classes.
const COMPOSICOES = [
  { id: 'lado', nome: 'Lado a lado', texto: 'A marca à esquerda e o cartão à direita, sobre uma cor só. É a montagem de hoje sem a foto.' },
  { id: 'centro', nome: 'Ao centro', texto: 'Uma coluna só: a marca em cima e os campos direto sobre a cor, sem cartão.' },
  { id: 'metades', nome: 'Duas metades', texto: 'Metade da tela é da marca, a outra metade é do formulário.' },
  { id: 'faixa', nome: 'Faixa no alto', texto: 'A marca numa faixa de ponta a ponta, arrematada pela fita refletiva da farda de combate. O cartão fica embaixo.' },
  { id: 'elo', nome: 'O elo em cena', texto: 'O próprio símbolo vira a imagem: o cabo entra por baixo da tela e o mosquetão desce de cima.' },
  { id: 'foto', nome: 'Com foto', texto: 'A cena do combate antes do login: só a mangueira, vazia e sem água. A cor vale para a coluna da marca e dos campos.' },
];
const CORES = [
  { id: 'branco', nome: 'Branco' },
  { id: 'gelo', nome: 'Gelo' },
  { id: 'vinho', nome: 'Vinho' },
  { id: 'vinho-escuro', nome: 'Vinho escuro' },
  { id: 'azul', nome: 'Azul do brasão' },
  { id: 'escuro', nome: 'Escuro' },
  { id: 'brasa', nome: 'Brasa' },
];
const ESCOLHIDAS = [
  ['foto-vinho-escuro', 'A escolhida: a dupla no combate e a coluna no vinho escuro.'],
  ['elo-branco', 'As duas peças da marca nas cores dela, em tamanho de cartaz.'],
  ['elo-vinho', 'A mesma cena toda em branco sobre o vinho.'],
  ['metades-branco', 'A marca e o brasão nas cores inteiras, sobre branco.'],
  ['metades-vinho', 'A marca branca sobre o vinho e o formulário limpo ao lado.'],
  ['centro-gelo', 'A mais quieta de todas.'],
  ['centro-azul', 'O azul sai do próprio brasão do CBMPE.'],
  ['faixa-escuro', 'O escuro da tela inicial, com a fita refletiva.'],
  ['foto-escuro', 'A foto do combate, com a coluna no mesmo escuro da fumaça.'],
];

const nomeDe = (lista, id) => lista.find((x) => x.id === id).nome;
const separa = (chave) => { const i = chave.indexOf('-'); return [chave.slice(0, i), chave.slice(i + 1)]; };
const vale = (chave) => { const [c, k] = separa(chave); return COMPOSICOES.some((x) => x.id === c) && CORES.some((x) => x.id === k); };

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>A tela de entrar</h1>
    <p>O brasão do CBMPE, um traço e o Nexus com a descrição, sem a foto do quartel do 2º GB. A escolhida em 30/12/2026 é a com foto, no vinho escuro, e é ela que abre no quadro. As outras composições e cores continuam aqui para comparar.</p>
  </header>

  <section class="provador" aria-label="Provador">
    <div class="escolhas">
      <fieldset><legend>Composição</legend>${COMPOSICOES.map((c) => `<label><input type="radio" name="comp" value="${c.id}"><span>${c.nome}</span></label>`).join('')}</fieldset>
      <fieldset><legend>Cor</legend>${CORES.map((c) => `<label><input type="radio" name="cor" value="${c.id}"><span><i class="k-${c.id}"></i>${c.nome}</span></label>`).join('')}</fieldset>
    </div>
    <div id="palco"></div>
    <div class="legenda-palco"><p id="explica" aria-live="polite"></p><button type="button" id="abrir">Ver em tela cheia</button></div>
  </section>

  <section class="bloco">
    <header><h2>A escolhida e as outras que separei</h2><p>Clique em uma para levá-la ao quadro de cima.</p></header>
    <div class="galeria">${ESCOLHIDAS.map(([chave, texto]) => { const [c, k] = separa(chave); return `<a href="#${chave}">${par(c, k)}<b>${nomeDe(COMPOSICOES, c)}, ${nomeDe(CORES, k).toLowerCase()}</b><span>${texto}</span></a>`; }).join('')}</div>
  </section>

  <section class="bloco">
    <header><h2>A marca conjunta em cada cor</h2><p>Só o brasão, o traço e o Nexus com a descrição, para comparar como cada cor recebe os dois desenhos.</p></header>
    <div class="fundos">${CORES.map((c) => `<figure><div class="k-${c.id}">${conjunta()}</div><figcaption>${c.nome}</figcaption></figure>`).join('')}</div>
  </section>

  <p class="volta"><a href="index.html">A marca</a><a href="convivencia.html">O Nexus e os brasões</a></p>`;

const palco = document.getElementById('palco');
const cheia = document.getElementById('cheia');
let atual = ESCOLHIDAS[0][0];
function mostra(chave) {
  atual = chave;
  const [c, k] = separa(chave);
  palco.innerHTML = par(c, k);
  document.querySelector(`input[name=comp][value="${c}"]`).checked = true;
  document.querySelector(`input[name=cor][value="${k}"]`).checked = true;
  document.getElementById('explica').innerHTML = `<b>${nomeDe(COMPOSICOES, c)}, ${nomeDe(CORES, k).toLowerCase()}.</b> ${COMPOSICOES.find((x) => x.id === c).texto}`;
  document.querySelectorAll('.galeria a').forEach((a) => a.toggleAttribute('data-atual', a.hash === `#${chave}`));
}
// o endereço guarda a escolha; se o navegador recusar a troca, a tela muda do mesmo jeito
const guarda = (chave) => { try { history.replaceState(null, '', `#${chave}`); } catch { /* fica sem endereço */ } };
const doEndereco = () => { const h = location.hash.slice(1); if (vale(h)) mostra(h); };
document.querySelector('.escolhas').addEventListener('change', () => {
  const v = (n) => document.querySelector(`input[name=${n}]:checked`).value;
  guarda(`${v('comp')}-${v('cor')}`);
  mostra(`${v('comp')}-${v('cor')}`);
});
document.querySelector('.galeria').addEventListener('click', (e) => {
  const a = e.target.closest('a'); if (!a) return;
  e.preventDefault();
  guarda(a.hash.slice(1));
  mostra(a.hash.slice(1));
  document.querySelector('.provador').scrollIntoView({ block: 'start' });
});
const abrir = document.getElementById('abrir');
function fecha() { if (cheia.hidden) return; cheia.hidden = true; cheia.innerHTML = ''; document.body.style.overflow = ''; abrir.focus(); }
abrir.addEventListener('click', () => {
  cheia.innerHTML = tela(...separa(atual), innerWidth < 760 ? 'cel' : 'mesa') + '<button type="button">Fechar</button>';
  cheia.hidden = false; document.body.style.overflow = 'hidden';
  cheia.querySelector('button').addEventListener('click', fecha);
  cheia.querySelector('button').focus();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') fecha(); });
addEventListener('hashchange', doEndereco);
mostra(atual);
doEndereco();
