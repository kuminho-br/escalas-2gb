// O símbolo do Nexus: o elo Com trava (mosquetão em D, com trava de rosca) e o cabo Riscado. Quadro de 100 × 100.
// As cores vêm de fora: --a (cabo) e --b (mosquetão).
const G = 12.5; // grossura das duas peças
const VAO = 19; // largura do vão onde uma peça passa por trás da outra: o cabo passa pela frente em cima e por trás embaixo
const CABO = 'M20 96 V52 a20 20 0 0 1 40 0 V96';
const MOSQ = 'M40 24 V58 a20 20 0 0 0 40 0 L73 24 a16.5 16.5 0 0 0 -33 0 Z';
const TRAVA = '<rect fill="var(--b)" x="-9.5" y="-13" width="19" height="26" rx="3.5" transform="translate(76.4 39) rotate(-11.6)"/>';

// o caminho do cabo: sobe por x1, faz a volta e desce por x2. P(s, o) é o ponto a s do começo, o para o lado de dentro da volta
const [X1, X2, VOLTA, PE] = [20, 60, 52, 96];
const R = (X2 - X1) / 2, RETA = PE - VOLTA, ARCO = Math.PI * R, TOTAL = 2 * RETA + ARCO;
const n2 = (v) => +v.toFixed(2);
function P(s, o = 0) {
  if (s < RETA) return `${n2(X1 + o)} ${n2(PE - s)}`;
  if (s < RETA + ARCO) { const t = (s - RETA) / R; return `${n2(X1 + R - (R - o) * Math.cos(t))} ${n2(VOLTA - (R - o) * Math.sin(t))}`; }
  return `${n2(X2 - o)} ${n2(VOLTA + (s - RETA - ARCO))}`;
}
const risco = (s1, o1, s2, o2) => `M${P(s1, o1)}L${P(s2, o2)}`;
// de passo em passo pelo cabo. Os desenhos "por dentro" param antes da ponta que sobra embaixo do mosquetão, que fica lisa
function aoLongo(passo, inicio, fim, fn) { let d = ''; for (let s = inicio; s <= fim; s += passo) d += fn(s); return d; }
const DENTRO = TOTAL - 30;
const tinta = (g, d, extra = '') => `<path stroke-width="${g}" ${extra} d="${d}"/>`;

const pecas = {
  // o cabo escolhido: riscos oblíquos para um lado só, por dentro, com as bordas inteiras
  marca: { marcas: tinta(2, aoLongo(5.6, 5, DENTRO, (s) => risco(s - 2.3, -3.3, s + 2.3, 3.3))) },
  // de 32 px para baixo, o cabo liso
  'marca-p': { marcas: '' },
};

const area = 'maskUnits="userSpaceOnUse" x="-5" y="-5" width="110" height="110"';
const fundo = (cor) => `<rect x="-5" y="-5" width="110" height="110" fill="${cor}"/>`;
const vao = (d) => `<path fill="none" stroke="#000" stroke-width="${VAO}" d="${d}"/>`;
const mascaraDoCabo = (id, c, comVao) => `<mask id="${id}" ${area}>${fundo(c.cheio ? '#000' : '#fff')}<g fill="none" stroke="${c.cheio ? '#fff' : '#000'}">${c.marcas}</g>${comVao ? vao('M40 58 a20 20 0 0 0 40 0') : ''}</mask>`;
const peca = (cor, d, m, g = G) => `<path mask="url(#${m})" fill="none" stroke="var(${cor})" stroke-width="${g}" stroke-linejoin="round" d="${d}"/>`;
const mosquetao = peca('--b', MOSQ, 'm-mosq') + TRAVA;

// cada cabo gera o símbolo completo e o cabo solto (para ver de perto)
const simbolos = Object.entries(pecas).map(([id, c]) => `
  ${mascaraDoCabo(`m-${id}`, c, true)}${mascaraDoCabo(`m-${id}-1`, c, false)}
  <symbol id="${id}" viewBox="0 0 100 100">${peca('--a', CABO, `m-${id}`, c.g)}${mosquetao}</symbol>
  <symbol id="${id}-1" viewBox="0 0 100 100">${peca('--a', CABO, `m-${id}-1`, c.g)}</symbol>`).join('');

document.body.insertAdjacentHTML('afterbegin', `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <mask id="m-mosq" ${area}>${fundo('#fff')}<path fill="none" stroke="#000" stroke-width="2" d="M70.6 57.4 L88.4 53.8"/>${vao('M20 52 a20 20 0 0 1 40 0')}</mask>
  ${simbolos}
</defs></svg>`);
