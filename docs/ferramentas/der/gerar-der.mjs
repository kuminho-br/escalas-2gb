// Gera o DER (diagrama entidade-relacionamento) do banco a partir das migrações.
//
// Aplica apps/api/banco/migracoes/*.sql num Postgres em memória (PGlite, a mesma
// dependência dos testes da API), lê tabelas, colunas e chaves do schema public e
// escreve um diagrama Mermaid por bloco em docs/der/. O agrupamento das tabelas em
// blocos fica em blocos.json, ao lado deste script: tabela nova sem bloco cai em
// "Sem bloco" e o script avisa, para alguém pô-la no bloco certo.
//
// Uso, da raiz do repositório, com as dependências instaladas (pnpm install):
//   node docs/ferramentas/der/gerar-der.mjs                 escreve docs/der/*.md
//   node docs/ferramentas/der/gerar-der.mjs --pagina x.html também gera a página
//                                                            publicada (não vai ao git)
// Rodar de novo a cada migração nova mesclada (ver docs/LEIAME.md, "Páginas publicadas").
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '../../..');
const req = createRequire(join(raiz, 'apps/api/package.json'));
const pg = req.resolve('@electric-sql/pglite');
const { PGlite } = await import(pathToFileURL(pg).href);
const { ltree } = await import(pathToFileURL(join(dirname(pg), 'contrib/ltree.js')).href);
const { btree_gist } = await import(pathToFileURL(join(dirname(pg), 'contrib/btree_gist.js')).href);

const pastaMig = join(raiz, 'apps/api/banco/migracoes');
const migracoes = readdirSync(pastaMig).filter(f => f.endsWith('.sql')).sort();
const ultima = migracoes.at(-1);
const db = await PGlite.create(undefined, { extensions: { ltree, btree_gist } });
for (const f of migracoes) {
  try { await db.exec(readFileSync(join(pastaMig, f), 'utf8')); }
  catch (e) { console.error('a migração falhou:', f, e.message); process.exit(1); }
}
const q = async s => (await db.query(s)).rows;
const cols = await q(`select c.table_name t, c.column_name c, c.udt_name u, c.is_nullable n
  from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
  where c.table_schema = 'public' and t.table_type = 'BASE TABLE' order by c.table_name, c.ordinal_position`);
const chaves = tipo => `select cl.relname t, fcl.relname ft,
  array_to_string(array(select a.attname from unnest(con.conkey) k join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k), ',') cs
  from pg_constraint con join pg_class cl on cl.oid = con.conrelid left join pg_class fcl on fcl.oid = con.confrelid
  join pg_namespace ns on ns.oid = cl.relnamespace where con.contype = '${tipo}' and ns.nspname = 'public' order by 1, 3`;
const pks = await q(chaves('p')), fks = await q(chaves('f')), uqs = await q(chaves('u'));
await db.close();

// ---- agrupamento ----
const blocos = JSON.parse(readFileSync(join(aqui, 'blocos.json'), 'utf8'));
const colsDe = new Map();
for (const c of cols) { if (!colsDe.has(c.t)) colsDe.set(c.t, []); colsDe.get(c.t).push(c); }
const todas = [...colsDe.keys()].sort();
const bloco = new Map();
for (const b of blocos) for (const t of b.tabelas) {
  if (!colsDe.has(t)) { console.warn(`aviso: blocos.json cita "${t}", que não existe mais`); continue; }
  bloco.set(t, b.id);
}
const semBloco = todas.filter(t => !bloco.has(t));
if (semBloco.length) {
  console.warn('aviso: tabelas sem bloco (ponha-as em blocos.json):', semBloco.join(', '));
  blocos.push({ id: 'sem-bloco', nome: 'Sem bloco', desc: 'Tabelas novas que ainda não foram postas num bloco em docs/ferramentas/der/blocos.json.', tabelas: semBloco });
}

const conj = rows => { const m = new Map(); for (const r of rows) for (const c of r.cs.split(',')) { if (!m.has(r.t)) m.set(r.t, new Set()); m.get(r.t).add(c); } return m; };
const pk = conj(pks), fk = conj(fks), uk = conj(uqs.filter(u => !u.cs.includes(',')));
const nulo = new Map(cols.map(c => [c.t + '.' + c.c, c.n === 'YES']));
const tem = (m, t, c) => m.get(t)?.has(c);
const tipo = u => u.startsWith('_') ? u.slice(1) + '_lista' : u;
const caixa = t => `    ${t} {\n` + colsDe.get(t).map(c => {
  const k = [['PK', pk], ['FK', fk], ['UK', uk]].filter(([, m]) => tem(m, t, c.c)).map(([n]) => n);
  return `        ${tipo(c.u)} ${c.c}${k.length ? ' ' + k.join(',') : ''}`;
}).join('\n') + '\n    }';
const linha = f => {
  const opc = f.cs.split(',').every(c => nulo.get(f.t + '.' + c));
  return `    ${f.ft} ${opc ? '|o' : '||'}--o{ ${f.t} : "${f.cs}"`;
};
const secoes = blocos.filter(b => b.tabelas.some(t => colsDe.has(t))).map(b => {
  const ts = b.tabelas.filter(t => colsDe.has(t)), dentro = new Set(ts);
  const fs = fks.filter(f => dentro.has(f.t));
  const fora = [...new Set(fs.map(f => f.ft))].filter(t => !dentro.has(t)).sort();
  const src = ['erDiagram', ...ts.map(caixa), ...fora.map(t => '    ' + t), ...fs.map(linha)].join('\n');
  return { id: b.id, nome: b.nome, desc: b.desc, tabelas: ts, fora, nrel: fs.length, src };
});
const geral = ['erDiagram', ...todas.map(t => '    ' + t), ...fks.map(linha)].join('\n');

// ---- docs/der/*.md ----
const pastaDer = join(raiz, 'docs/der');
mkdirSync(pastaDer, { recursive: true });
const aviso = `Gerado por \`docs/ferramentas/der/gerar-der.mjs\` a partir das migrações até \`${ultima}\`. Não edite à mão: rode o script de novo.`;
for (const s of secoes) {
  writeFileSync(join(pastaDer, s.id + '.md'), `# DER: ${s.nome}

${s.desc}

${aviso}

- **Tabelas do bloco (${s.tabelas.length}):** ${s.tabelas.map(t => '`' + t + '`').join(', ')}.
- **De outros blocos, só como caixa:** ${s.fora.length ? s.fora.map(t => '`' + t + '`').join(', ') : 'nenhuma'}.
- **Relações:** ${s.nrel}. A legenda está no [índice do DER](LEIAME.md).

\`\`\`mermaid
${s.src}
\`\`\`
`, 'utf8');
}
writeFileSync(join(pastaDer, 'geral.md'), `# DER: visão geral

Todas as ${todas.length} tabelas e as ${fks.length} relações num desenho só, sem as colunas. As colunas estão nos blocos do [índice do DER](LEIAME.md).

${aviso}

\`\`\`mermaid
${geral}
\`\`\`
`, 'utf8');
writeFileSync(join(pastaDer, 'LEIAME.md'), `# DER do banco

O diagrama entidade-relacionamento do banco do sistema: tabelas, colunas e chaves, tirados das próprias migrações. Mostra o schema \`public\`; o espelho do Laboratório (schema \`laboratorio\`) repete as mesmas tabelas. O que cada tabela significa fica no [esquema do banco](../superpowers/specs/2026-11-16-esquema-banco.md).

${aviso}

## Como ler

- \`||--o{\`: uma linha da tabela de cima para várias da de baixo, e a chave é obrigatória. \`|o--o{\`: a chave pode ficar vazia.
- O rótulo da linha é a coluna que aponta. \`PK\` é chave primária, \`FK\` estrangeira e \`UK\` única.
- Caixa sem colunas: tabela de outro bloco. Tipo terminado em \`_lista\`: lista de valores (array).

## Blocos

| Bloco | Tabelas | Relações |
|---|---|---|
${secoes.map(s => `| [${s.nome}](${s.id}.md) | ${s.tabelas.length} | ${s.nrel} |`).join('\n')}
| [Visão geral](geral.md) | ${todas.length} | ${fks.length} |

O agrupamento fica em [blocos.json](../ferramentas/der/blocos.json). A página publicada, com os mesmos diagramas e botões para copiar o Mermaid, está em [Páginas publicadas](../LEIAME.md#páginas-publicadas).
`, 'utf8');

// ---- página publicada (opcional) ----
const i = process.argv.indexOf('--pagina');
if (i > 0) {
  const hoje = new Date().toLocaleDateString('pt-BR');
  const dados = JSON.stringify({ secoes, geral, ntab: todas.length, nfk: fks.length }).replace(/</g, '\\u003c');
  const html = readFileSync(join(aqui, 'pagina-der.tpl.html'), 'utf8')
    .replaceAll('__ULTIMA__', ultima).replaceAll('__DATA__', hoje)
    .replaceAll('__NTAB__', String(todas.length)).replaceAll('__NFK__', String(fks.length))
    .replaceAll('__NBLOCOS__', String(secoes.length)).replace('__JSON__', () => dados);
  writeFileSync(process.argv[i + 1], html, 'utf8');
}
console.log(`${todas.length} tabelas, ${fks.length} relações, ${secoes.length} blocos, até ${ultima}`);
