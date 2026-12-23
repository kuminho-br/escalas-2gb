// Mapa dos documentos: lê todos os documentos do repositório, os índices (LEIAME.md) e os links entre eles,
// e grava a página publicada "Mapa dos documentos" (index.html + dados.json) na pasta de saída.
// Uso, da raiz do repositório: node docs/ferramentas/mapa/gerar-mapa.mjs <pasta-de-saida>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const saida = process.argv[2];
if (!saida) { console.error('uso: node docs/ferramentas/mapa/gerar-mapa.mjs <pasta-de-saida>'); process.exit(1); }
const git = (...a) => execFileSync('git', a, { maxBuffer: 64 * 1024 * 1024 }).toString();
const raizDoRepo = git('rev-parse', '--show-toplevel').trim();
process.chdir(raizDoRepo);

// 1. os documentos: tudo o que é .md e .html em docs/, mais as instruções de fora
const FORA = ['CLAUDE.md', 'prototipo/CLAUDE.md', 'casos/LEIAME.md', '.github/pull_request_template.md'];
const arquivos = [...new Set(
  git('ls-files', '-co', '--exclude-standard', 'docs/*.md', 'docs/*.html', 'docs/**/*.md', 'docs/**/*.html')
    .split('\n').filter(Boolean).concat(FORA.filter((f) => fs.existsSync(f))),
)].filter((f) => f !== 'docs/relatorio-documentacao.md' || fs.existsSync(f)).sort();
const conjunto = new Set(arquivos);

// 2. a última mudança de cada um, numa passada só do git
const ultima = {};
let data = '';
for (const l of git('log', '--format=@%ad', '--date=short', '--name-only', '--', 'docs', ...FORA).split('\n')) {
  if (l.startsWith('@')) data = l.slice(1);
  else if (l && !ultima[l]) ultima[l] = data;
}
const hoje = new Date();
const hojeTxt = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

// 3. o assunto de cada documento, pela pasta
const ASSUNTOS = [
  ['instrucoes', 'Instruções das sessões', (f) => !f.startsWith('docs/')],
  ['controle', 'Índice e controle', (f) => /^docs\/(LEIAME|relatorio-documentacao|pendencias|medidor-de-trafego)\.md$/.test(f) || f.startsWith('docs/ferramentas/')],
  ['decisoes', 'Decisões', (f) => f === 'docs/decisoes.md' || f.startsWith('docs/decisoes/')],
  ['negocio', 'Negócio e regras', (f) => f.startsWith('docs/negocio/') || f === 'docs/casos-de-uso.md'],
  ['roadmap', 'Roadmap', (f) => /roadmap/.test(f)],
  ['planos', 'Planos das entregas', (f) => f.startsWith('docs/superpowers/plans/')],
  ['esquema', 'Banco: esquema e DER', (f) => f.startsWith('docs/der/') || f.includes('esquema-banco')],
  ['specs', 'Especificações', (f) => f.startsWith('docs/superpowers/specs/')],
  ['ideias', 'Ideias', (f) => f.startsWith('docs/ideias/')],
  ['telas', 'Telas e mockups', (f) => f.startsWith('docs/telas/')],
  ['guias', 'Guias e outros', () => true],
];
const assuntoDe = (f) => ASSUNTOS.find(([, , t]) => t(f))[0];

// 4. o que os índices dizem de cada um (descrição, quem cuida, situação)
const indice = {};
const celulas = (l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
for (const leiame of arquivos.filter((f) => f.endsWith('LEIAME.md'))) {
  const pasta = path.posix.dirname(leiame);
  let cab = null;
  for (const l of fs.readFileSync(leiame, 'utf8').split('\n')) {
    if (!l.startsWith('|')) { cab = null; continue; }
    const c = celulas(l);
    if (!cab) { cab = c.map((x) => x.toLowerCase()); continue; }
    if (/^-+$/.test(c[0].replace(/[:\s]/g, ''))) continue;
    const col = (re) => { const i = cab.findIndex((x) => re.test(x)); return i < 0 ? '' : (c[i] || ''); };
    const linha = { desc: col(/para que serve|o que (é|tem)|conteúdo|descri/), dono: col(/quem cuida/), situacao: col(/situa/) };
    // o arquivo da primeira coluna pega a linha; o citado só nas outras colunas, também, se nenhuma linha o tiver na primeira
    c.forEach((cel, k) => {
      for (const m of cel.matchAll(/\]\(([^)#\s]+)/g)) {
        if (/^https?:/.test(m[1])) continue;
        const alvo = path.posix.normalize(path.posix.join(pasta, m[1]));
        const prio = k === 0 ? 0 : 1;
        if (conjunto.has(alvo) && (!indice[alvo] || indice[alvo].prio > prio)) indice[alvo] = { ...linha, em: leiame, prio };
      }
      // o caminho citado entre crases (ex.: o mockup na linha da spec) vale por último
      for (const m of cel.matchAll(/`([^`\s]+\.(?:md|html))`/g)) {
        const alvo = path.posix.normalize(path.posix.join(pasta, m[1]));
        if (conjunto.has(alvo) && !indice[alvo]) indice[alvo] = { ...linha, em: leiame, prio: 2 };
      }
    });
  }
}

// 5. os links entre os documentos: links de Markdown e de HTML, e caminhos citados entre crases
const porSufixo = (p) => {
  const limpo = p.replace(/^\.\//, '').replace(/^docs\//, '');
  const cand = [`docs/${limpo}`, limpo];
  return cand.find((x) => conjunto.has(x));
};
const tiraMd = (s) => s.replace(/<[^>]+>/g, '').replace(/\*\*|__/g, '').replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
const docs = arquivos.map((f) => {
  const txt = fs.readFileSync(f, 'utf8');
  const pasta = path.posix.dirname(f);
  const sai = new Set();
  const re = f.endsWith('.html') ? /(?:href|src)="([^"#?:]+)/g : /\]\(([^)#\s]+)/g;
  for (const m of txt.matchAll(re)) {
    if (/^(https?|mailto):/.test(m[1])) continue;
    const alvo = path.posix.normalize(path.posix.join(pasta, decodeURI(m[1])));
    if (conjunto.has(alvo) && alvo !== f) sai.add(alvo);
  }
  if (f.endsWith('.md')) {
    for (const m of txt.matchAll(/`([^`\s]+\.(?:md|html))`/g)) {
      const alvo = porSufixo(m[1]) || (conjunto.has(path.posix.join(pasta, m[1])) ? path.posix.join(pasta, m[1]) : null);
      if (alvo && alvo !== f) sai.add(alvo);
    }
  }
  let titulo = '';
  if (f.endsWith('.html')) titulo = (txt.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
  else titulo = tiraMd(((txt.match(/^#\s+(.+)$/m) || [])[1]) || '');
  const ix = indice[f] || {};
  return {
    f, t: titulo.trim() || path.posix.basename(f), a: assuntoDe(f),
    kb: Math.round(Buffer.byteLength(txt) / 1024 * 10) / 10,
    d: ultima[f] || hojeTxt,
    desc: tiraMd(ix.desc || ''), dono: tiraMd(ix.dono || ''), sit: tiraMd(ix.situacao || ''), ix: ix.em || '',
    sai: [...sai].sort(),
  };
});
const pos = new Map(docs.map((d, i) => [d.f, i]));
for (const d of docs) d.sai = d.sai.map((x) => pos.get(x));
for (const d of docs) d.ent = [];
docs.forEach((d, i) => d.sai.forEach((j) => docs[j].ent.push(i)));

// 6. a página e os dados
const commit = git('rev-parse', '--short', 'HEAD').trim();
const meta = { gerado: hojeTxt, commit, assuntos: ASSUNTOS.map(([id, nome]) => ({ id, nome })), repo: 'https://github.com/kuminho-br/escalas-2gb/blob/main/' };
fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, 'dados.json'), JSON.stringify({ meta, docs }));
fs.copyFileSync('docs/ferramentas/mapa/pagina-mapa.tpl.html', path.join(saida, 'index.html'));
const semIndice = docs.filter((d) => !d.ix && d.f.startsWith('docs/') && !d.f.endsWith('LEIAME.md')).length;
const lig = docs.reduce((s, d) => s + d.sai.length, 0);
console.log(`${docs.length} documentos, ${lig} ligações, ${semIndice} sem linha de índice (commit ${commit})`);
