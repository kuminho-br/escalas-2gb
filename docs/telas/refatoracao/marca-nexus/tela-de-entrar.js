// A tela de entrar: brasão, traço, marca com a descrição, formulário e a imagem. Usada pelo estudo (entrar) e pela convivência.
const usa = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
// brasão + traço + Nexus com a descrição. No celular a frase quebra em duas linhas, para não ficar miúda
const conjunta = (duasLinhas = false) => `<span class="conjunta"><img src="../img/brasao-cbmpe.png" alt="Brasão do CBMPE"><i></i><span class="assinatura l-caixa descrita">${usa('marca')}<span><span class="nome">NEXUS</span><span class="descricao">Sistema Integrado${duasLinhas ? '<br>' : ' '}de Gestão do CBMPE</span></span></span></span>`;
const formulario = '<div class="form"><header><b>Entrar</b><span>Use o e-mail cadastrado pela sua seção.</span></header><label>E-mail<i></i></label><label>Senha<i></i></label><span class="botao">Entrar</span><span class="elos"><u>Esqueci minha senha</u><u>Primeiro acesso</u></span></div>';

// o símbolo em cena: as mesmas peças da marca, com o cabo esticado para sair por baixo do quadro
const CABO_LONGO = 'M20 190 V52 a20 20 0 0 1 40 0 V190';
const areaCena = 'maskUnits="userSpaceOnUse" x="-60" y="-60" width="260" height="280"';
const fundoCena = '<rect x="-60" y="-60" width="260" height="280" fill="#fff"/>';
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <mask id="cena-cabo" ${areaCena}>${fundoCena}<g fill="none" stroke="#000">${tinta(2, aoLongo(5.6, 5 - 5.6 * 16, TOTAL + 90, (x) => risco(x - 2.3, -3.3, x + 2.3, 3.3)))}</g>${vao('M40 58 a20 20 0 0 0 40 0')}</mask>
  <mask id="cena-mosq" ${areaCena}>${fundoCena}<path fill="none" stroke="#000" stroke-width="2" d="M70.6 57.4 L88.4 53.8"/>${vao('M20 52 a20 20 0 0 1 40 0')}</mask>
  <g id="cena">${peca('--a', CABO_LONGO, 'cena-cabo')}${peca('--b', MOSQ, 'cena-mosq')}${TRAVA}</g>
</defs></svg>`);
// a cena do combate antes do login: só a mangueira, vazia, e sem água no esguicho (gerada pelo mockup da Entrada, versão 3)
const FOTO = '<img src="../entrada-v3/img/combate-antes.jpg" alt="">';
// no celular o quadro da cena é baixo: o desenho aparece um pouco menor, para o mosquetão caber até a volta de baixo
const figura = { elo: (onde) => `<svg viewBox="${onde === 'cel' ? '-6 16 112 78' : '4 16 92 88'}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><use href="#cena"/></svg>`, foto: () => FOTO };

const tela = (comp, cor, onde) => `<div class="tela ${onde} t-${comp} k-${cor}"><div class="figura">${figura[comp] ? figura[comp](onde) : ''}</div><div class="p-marca">${conjunta(onde === 'cel')}</div><div class="p-form">${formulario}</div></div>`;
const par = (comp, cor) => `<div class="par"><div class="vidro v-mesa">${tela(comp, cor, 'mesa')}</div><div class="vidro v-cel">${tela(comp, cor, 'cel')}</div></div>`;
