// Checagem da documentação (régua em docs/LEIAME.md). Lê o repositório e imprime o relatório em Markdown.
// Uso, da raiz: bash docs/ferramentas/checar-documentacao.sh > docs/relatorio-documentacao.md
// Caminhos com <modelo> (ex.: docs/ideias/<tema>.md) não são conferidos.
// Limites conhecidos: cercas de código indentadas e nomes de arquivo com espaço não são tratados.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';

const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tenta = (f, senao) => { try { return f(); } catch { return senao; } };
process.chdir(git('rev-parse', '--show-toplevel'));

const LIM_KB = 25, CRIT_KB = 50, LIM_PAR = 400, LIM_ADENDOS = 3, LIM_CLAUDE = 120;
const PLANOS = 'docs/superpowers/plans/', MIGRACOES = 'apps/api/banco/migracoes';
const ESQUEMA = 'docs/superpowers/specs/2026-11-16-esquema-banco.md';

const arquivos = [...new Set(git('ls-files', '-co', '--exclude-standard').split('\n'))].filter((f) => f && existsSync(f)).sort();
const textos = new Map();
const ler = (f) => { if (!textos.has(f)) textos.set(f, readFileSync(f, 'utf8')); return textos.get(f); };
const linhasDe = (f) => ler(f).split(/\r?\n/);

const mds = arquivos.filter((f) => f.endsWith('.md') && !f.startsWith('pr_'));
// planos de fase e de revisão são temporários e se dividem por entrega: ficam fora da medida de tamanho e de parágrafo (decisão do usuário, 20/11/2026)
const lidos = mds.filter((f) => !f.startsWith(PLANOS) || /roadmap/.test(f));

const saida = [];
let alertas = 0;
const diz = (t) => saida.push(t);
const alerta = (t) => { alertas++; diz(`- ${t}`); };
const secao = (t) => saida.push('', `## ${t}`, '');

// 1. Tamanho
secao(`Documentos grandes (acima de ${LIM_KB} KB)`);
{
  const grandes = lidos.map((f) => [f, readFileSync(f).length]).filter(([, b]) => b > LIM_KB * 1024);
  for (const [f, b] of grandes) alerta(`${b > CRIT_KB * 1024 ? '**crítico** ' : ''}\`${f}\`: ${Math.floor(b / 1024)} KB`);
  if (!grandes.length) diz('Nenhum.');
}

// 2. Parágrafos longos (fora de tabela e de bloco de código)
secao(`Parágrafos com mais de ${LIM_PAR} caracteres`);
{
  const longos = [];
  for (const f of lidos) {
    let codigo = false, n = 0;
    for (const l of linhasDe(f)) {
      if (l.startsWith('```')) codigo = !codigo;
      else if (!codigo && !l.startsWith('|') && [...l].length > LIM_PAR) n++;
    }
    if (n) longos.push([n, f]);
  }
  longos.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
  for (const [n, f] of longos) alerta(`\`${f}\`: ${n} parágrafo(s)`);
  if (!longos.length) diz('Nenhum.');
}

// 3. Adendos
secao(`Documentos com mais de ${LIM_ADENDOS} adendos`);
{
  const com = mds.map((f) => [f, linhasDe(f).filter((l) => /^#{1,4} adendo/i.test(l)).length]).filter(([, q]) => q > LIM_ADENDOS);
  for (const [f, q] of com) alerta(`\`${f}\`: ${q} adendos (consolidar)`);
  if (!com.length) diz('Nenhum.');
}

// 4. CLAUDE.md
secao('CLAUDE.md');
let nota;
{
  let falhas = 0;
  const n = ler('CLAUDE.md').split('\n').length - 1;
  diz(`- Linhas: ${n} (limite ${LIM_CLAUDE})`);
  if (n > LIM_CLAUDE) falhas++;
  const envelhece = linhasDe('CLAUDE.md').filter((l) => /Estado atual|[0-9]+ ok\b|[0-9]+ (arquivos|testes|migra)/i.test(l)).length;
  if (envelhece) { falhas++; diz(`- Tem "estado atual" ou número que envelhece: ${envelhece} linha(s)`); } else diz('- Sem "estado atual" nem número que envelhece.');
  const citados = new Set(['CLAUDE.md', 'prototipo/CLAUDE.md'].flatMap((f) => [...ler(f).matchAll(/`((?:apps|pacotes|docs|prototipo|casos|scripts)\/[^` ]*)`/g)].map((m) => m[1])));
  const quebrados = [...citados].filter((p) => !p.includes('<') && !existsSync(p)).sort();
  if (quebrados.length) { falhas++; diz('- Caminhos que não existem:'); for (const p of quebrados) diz(`  - \`${p}\``); } else diz('- Todos os caminhos citados existem.');
  nota = ['bom', 'regular'][falhas] ?? 'insatisfatório';
  diz(`- **Nota: ${nota}**`);
  alertas += falhas;
}

// 5. Esquema do banco x migrações (a tabela apagada ou renomeada por uma migração deixa de ser cobrada com o nome antigo)
secao('Esquema do banco × migrações');
{
  const migracoes = readdirSync(MIGRACOES).filter((f) => f.endsWith('.sql')).sort();
  const tabelas = new Set();
  const nome = '(?:"?\\w+"?\\.)?"?(\\w+)"?';
  const comando = new RegExp(`create table (?:if not exists )?${nome}|drop table (?:if exists )?${nome}|alter table (?:if exists )?${nome}\\s+rename to ${nome}`, 'gi');
  for (const m of migracoes) {
    const sql = readFileSync(`${MIGRACOES}/${m}`, 'utf8').replace(/--.*$/gm, '');
    for (const [, criada, apagada, de, para] of sql.matchAll(comando)) {
      if (criada) tabelas.add(criada.toLowerCase());
      if (apagada) tabelas.delete(apagada.toLowerCase());
      if (de) { tabelas.delete(de.toLowerCase()); tabelas.add(para.toLowerCase()); }
    }
  }
  const partes = [ESQUEMA, ...arquivos.filter((f) => f.startsWith(ESQUEMA.replace(/\.md$/, '/')) && f.endsWith('.md'))];
  const titulos = new Set(partes.flatMap((f) => linhasDe(f).filter((l) => l.startsWith('### ')).flatMap((l) => l.match(/\w+/g) ?? [])));
  const ultima = migracoes.at(-1);
  diz(`Última migração: \`${ultima}\`.`);
  const falta = [...tabelas].filter((t) => !titulos.has(t)).sort();
  for (const t of falta) alerta(`tabela sem título no esquema: \`${t}\``);
  if (!falta.length) diz('Toda tabela tem título no esquema.');
  if (!ler(ESQUEMA).includes(ultima.replace(/\.sql$/, ''))) alerta(`o esquema não cita a última migração (\`${ultima}\`)`);
}

// 6. Índice x arquivos e links de todos os documentos
secao('Índice e links');
{
  const antes = alertas;
  const indice = ler('docs/LEIAME.md');
  for (const f of arquivos.filter((a) => a.startsWith('docs/') && /\.(md|html)$/.test(a))) {
    const rel = f.slice('docs/'.length);
    if (rel === 'LEIAME.md' || indice.includes(rel)) continue;
    // vale também o LEIAME de uma pasta acima (o caminho escrito a partir dela)
    let ok = false;
    for (let d = posix.dirname(f); d !== 'docs' && d !== '.' && !ok; d = posix.dirname(d)) {
      const leiame = `${d}/LEIAME.md`;
      ok = f !== leiame && existsSync(leiame) && ler(leiame).includes(f.slice(d.length + 1));
    }
    if (!ok) alerta(`fora do índice: \`${f}\``);
  }
  for (const m of mds) {
    const d = posix.dirname(m);
    for (const l of linhasDe(m)) {
      for (const [, alvo] of l.replace(/`[^`]*`/g, '').matchAll(/\]\(([^)#]+)/g)) {
        if (!/^(http|mailto)/.test(alvo) && !existsSync(posix.join(d, alvo))) alerta(`link quebrado em ${m}: ${alvo}`);
      }
    }
  }
  if (alertas === antes) diz('Todos os documentos estão no índice (ou no LEIAME de uma pasta acima) e os links funcionam.');
}

// 7. Branches de documentação paradas
secao('Branches `docs-*` e `documentacao-*` não mescladas');
{
  if (tenta(() => { git('fetch', 'origin', '-q'); return true; }, false) !== true) diz('_Aviso: não consegui atualizar o `origin`; esta lista pode estar desatualizada._');
  const atual = git('branch', '--show-current');
  const agora = Date.now() / 1000;
  const lista = tenta(() => git('for-each-ref', '--no-merged=origin/main', '--format=%(refname:lstrip=3)%09%(committerdate:unix)', 'refs/remotes/origin/docs-*', 'refs/remotes/origin/documentacao-*'), '');
  const abertas = lista.split('\n').filter(Boolean).map((l) => l.split('\t')).filter(([b]) => b !== atual);
  for (const [b, quando] of abertas) {
    const dias = Math.floor((agora - Number(quando)) / 86400);
    if (dias > 3) alerta(`\`${b}\`: sem merge, parada há ${dias} dia(s)`);
    else diz(`- \`${b}\`: sem merge, recente (${dias} dia(s))`);
  }
  if (!abertas.length) diz('Nenhuma.');
}

const hoje = new Date();
const data = [hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const anterior = tenta(() => git('show', 'origin/main:docs/relatorio-documentacao.md'), '').split(/\r?\n/).find((l) => l.startsWith('**Resumo'));
const cabeca = ['# Relatório da documentação', '', `Gerado em ${data} pelo script \`docs/ferramentas/checar-documentacao.sh\`, sobre o commit \`${git('rev-parse', '--short', 'HEAD')}\`.`, '', `**Resumo:** ${alertas} alerta(s). CLAUDE.md: ${nota}.`];
if (anterior) cabeca.push('', `Relatório anterior: ${anterior.replaceAll('**', '')}`);
console.log([...cabeca, ...saida].join('\n'));
