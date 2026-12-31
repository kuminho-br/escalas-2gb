// Elos, estudo 2: o cabo vem de baixo (o n) e o mosquetão vem de cima (o u). Quadro de 100 × 100.
// As cores vêm de fora: --a (cabo), --b (mosquetão) e --q (o fundo, na versão "No quadro").
const G = 12.5; // grossura das duas peças
const VAO = 19; // largura do vão onde uma peça passa por trás da outra: o cabo passa pela frente em cima e por trás embaixo
const n2 = (v) => +v.toFixed(2);

// o caminho do cabo: sobe por x1, faz a volta e desce por x2. pos(s, o) dá o ponto a s do começo, o para o lado de dentro da volta
function trilho(x1, x2, yVolta, yPe) {
  const r = (x2 - x1) / 2, cx = x1 + r, reta = yPe - yVolta, arco = Math.PI * r;
  const pos = (s, o = 0) => {
    if (s < reta) return [x1 + o, yPe - s, 0, -1];
    if (s < reta + arco) { const t = (s - reta) / r; return [cx - (r - o) * Math.cos(t), yVolta - (r - o) * Math.sin(t), Math.sin(t), -Math.cos(t)]; }
    return [x2 - o, yVolta + (s - reta - arco), 0, 1];
  };
  return { pos, total: 2 * reta + arco };
}
function aoLongo(x1, x2, yVolta, yPe, passo, inicio) {
  const { pos, total } = trilho(x1, x2, yVolta, yPe), pts = [];
  for (let s = inicio; s <= total; s += passo) pts.push(pos(s));
  return pts;
}
// cabo torcido: riscos inclinados, de borda a borda, que acompanham a volta
function torcido(x1, x2, yVolta, yPe, passo, inicio, avanco = 5) {
  const { pos, total } = trilho(x1, x2, yVolta, yPe), h = G / 2 + 1.5;
  let d = '';
  for (let s = inicio - passo; s <= total + passo; s += passo) { const a = pos(s - avanco, -h), b = pos(s + avanco, h); d += `M${n2(a[0])} ${n2(a[1])}L${n2(b[0])} ${n2(b[1])}`; }
  return `<path stroke-width="2.2" d="${d}"/>`;
}
// cabo trançado: espinha de peixe no meio, com as bordas inteiras
const trancado = (pts) => `<path stroke-width="1.7" stroke-linejoin="miter" d="${pts.map(([x, y, tx, ty]) => {
  const a = 3.3, b = 1.9;
  return `M${n2(x + ty * a - tx * b)} ${n2(y - tx * a - ty * b)}L${n2(x + tx * b)} ${n2(y + ty * b)}L${n2(x - ty * a - tx * b)} ${n2(y + tx * a - ty * b)}`;
}).join('')}"/>`;

const mascara = (id, ...pretos) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="-5" y="-5" width="110" height="110"><rect x="-5" y="-5" width="110" height="110" fill="#fff"/><g fill="none" stroke="#000">${pretos.join('')}</g></mask>`;
const vao = (d) => `<path stroke-width="${VAO}" d="${d}"/>`;

// Cada versão gera quatro símbolos: o completo, o pequeno (sem textura), o cabo solto e o mosquetão solto.
function versao(id, v) {
  const peca = (cor, d, m) => `<path mask="url(#${m})" fill="none" stroke="var(${cor})" stroke-width="${G}" stroke-linejoin="round" d="${d}"/>`;
  const trava = v.trava ? `<rect fill="var(--b)" ${v.trava}/>` : '';
  const moldura = (dentro) => (v.quadro ? `<rect width="100" height="100" rx="23" fill="var(--q)"/><g clip-path="url(#recorte-quadro)">${dentro}</g>` : dentro);
  const simbolo = (sid, dentro) => `<symbol id="${sid}" viewBox="0 0 100 100">${dentro}</symbol>`;
  return [
    mascara(`${id}-mc`, v.riscos, vao(v.cabo.vao)), mascara(`${id}-mc1`, v.riscos), mascara(`${id}-mcp`, vao(v.cabo.vao)),
    mascara(`${id}-mm`, v.cortes ?? '', vao(v.mosq.vao)), mascara(`${id}-mm1`, v.cortes ?? ''), mascara(`${id}-mmp`, vao(v.mosq.vao)),
    simbolo(id, moldura(peca('--a', v.cabo.d, `${id}-mc`) + peca('--b', v.mosq.d, `${id}-mm`) + trava)),
    simbolo(`${id}-p`, moldura(peca('--a', v.cabo.d, `${id}-mcp`) + peca('--b', v.mosq.d, `${id}-mmp`) + trava)),
    simbolo(`${id}-1`, v.quadro ? `<g clip-path="url(#recorte-quadro)">${peca('--a', v.cabo.d, `${id}-mc1`)}</g>` : peca('--a', v.cabo.d, `${id}-mc1`)),
    simbolo(`${id}-2`, v.quadro ? `<g clip-path="url(#recorte-quadro)">${peca('--b', v.mosq.d, `${id}-mm1`) + trava}</g>` : peca('--b', v.mosq.d, `${id}-mm1`) + trava),
  ].join('');
}

const corte = (d, g = 2.2) => `<path stroke-width="${g}" d="${d}"/>`;

document.body.insertAdjacentHTML('afterbegin', `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <clipPath id="recorte-quadro"><rect width="100" height="100" rx="23"/></clipPath>
  ${versao('aberto', {
    cabo: { d: 'M20 95 V45 a20 20 0 0 1 40 0 V95', vao: 'M40 55 a20 20 0 0 0 40 0' },
    riscos: torcido(20, 60, 45, 95, 7.4, 3.5),
    mosq: { d: 'M40 5 V55 a20 20 0 0 0 40 0 V5', vao: 'M20 45 a20 20 0 0 1 40 0' },
    cortes: corte('M71 52.5 H89'),
    trava: 'x="70.5" y="19" width="19" height="26" rx="3.5"',
  })}
  ${versao('inteiro', {
    cabo: { d: 'M20 96 V52 a20 20 0 0 1 40 0 V96', vao: 'M80 59 a20 20 0 0 1 -40 0' },
    riscos: torcido(20, 60, 52, 96, 7.4, 3.5),
    mosq: { d: 'M40 27 a20 20 0 0 1 40 0 V59 a20 20 0 0 1 -40 0 Z', vao: 'M20 52 a20 20 0 0 1 40 0' },
    cortes: corte('M70 36 L90 27', 2.6) + corte('M71 57 H89', 2),
  })}
  ${versao('trava', {
    cabo: { d: 'M20 96 V52 a20 20 0 0 1 40 0 V96', vao: 'M40 58 a20 20 0 0 0 40 0' },
    riscos: trancado(aoLongo(20, 60, 52, 96, 6.4, 5.5).filter(([x, y]) => x < 59 || y < 66)), // a ponta que sobra embaixo do mosquetão fica lisa
    mosq: { d: 'M40 24 V58 a20 20 0 0 0 40 0 L73 24 a16.5 16.5 0 0 0 -33 0 Z', vao: 'M20 52 a20 20 0 0 1 40 0' },
    cortes: corte('M70.6 57.4 L88.4 53.8', 2),
    trava: 'x="-9.5" y="-13" width="19" height="26" rx="3.5" transform="translate(76.4 39) rotate(-11.6)"',
  })}
  ${versao('quadro', {
    quadro: true,
    cabo: { d: 'M20 104 V50 a20 20 0 0 1 40 0 V104', vao: 'M40 50 a20 20 0 0 0 40 0' },
    riscos: torcido(20, 60, 50, 104, 7.4, 2),
    mosq: { d: 'M40 -4 V50 a20 20 0 0 0 40 0 V-4', vao: 'M20 50 a20 20 0 0 1 40 0' },
    cortes: corte('M71 47.5 H89'),
    trava: 'x="70.5" y="14" width="19" height="26" rx="3.5"',
  })}
</defs></svg>`);
