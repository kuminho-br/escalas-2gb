import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// 6.307.3 (Herança, etapa 5): o NOME do serviço não decide mais nada no código. Quem decide é o papel que o serviço cumpre (`servico_do_papel`), o tipo, a marca "Quem tira" e as demais colunas do cadastro.
// A guarda lê os arquivos de `apps/api/src` e `apps/web/src` (fora dos testes) e falha em qualquer um destes, para o nome não voltar:
//  - os nomes que existiam para reconhecer o fixo: SERVICOS_FIXOS, tipoDoServicoFixo, quemTiraPeloNome, ehExpediente;
//  - uma comparação com os literais pronto, saldo, expediente ou jes (===, !==, ==, !=, `= '` no SQL, `in (` e `case`), em qualquer caixa.
// Fora da guarda, de propósito: as cargas (`carga/exemplo.ts`, `equipes-padrao.ts`: só gravam os valores, não comparam), `corDoNome` (a cor padrão de um serviço novo: compara nome com nome) e os textos de
// tela e de ajuda (não comparam). As comparações que SÃO de outro assunto e usam as mesmas palavras ficam em PERMITIDAS, com o porquê.
const RAIZES = [fileURLToPath(new URL('../src', import.meta.url)), fileURLToPath(new URL('../../web/src', import.meta.url)), fileURLToPath(new URL('../../../pacotes/contratos/src', import.meta.url))];

const PROIBIDOS = /\b(SERVICOS_FIXOS|tipoDoServicoFixo|quemTiraPeloNome|ehExpediente)\b/;
const LITERAL = String.raw`['"\`](?:pronto|saldo|expediente|jes)['"\`]`;
/** O que vem antes do operador (a "esquerda" da comparação) e o literal: `x.jornada === 'pronto'`, `lower(btrim(nome)) = 'saldo'`, `'jes' === x`. */
const COMPARACAO = new RegExp(String.raw`([\w$.]+|\))\s*(?:===|!==|==|!=|<>|=)\s*${LITERAL}`, 'gi');
const COMPARACAO_INVERSA = new RegExp(String.raw`${LITERAL}\s*(?:===|!==|==|!=)\s*([\w$.]+)`, 'gi');
const EM_LISTA = new RegExp(String.raw`\bin\s*\(\s*${LITERAL}`, 'i');
const CASE = new RegExp(String.raw`\bcase\s+${LITERAL}`, 'i');
/** A lista de nomes: `['pronto', 'saldo'].includes(nome)`, `.indexOf(` ou `.some(` sobre uma lista com um dos literais (era a forma de SERVICOS_FIXOS). */
const LISTA_DE_NOMES = new RegExp(String.raw`\[[^\]]*${LITERAL}[^\]]*\]\s*\.(?:includes|indexOf|some)\(`, 'i');

type Permitida = { arquivo?: RegExp; ultimo: RegExp; porque: string };
/** Comparações com essas palavras que não são o nome de um serviço. O que se compara é o último trecho da esquerda (`l.jornada` → `jornada`). */
const PERMITIDAS: Permitida[] = [
  { ultimo: /^(jornada|j|Jornada)$/, porque: 'a jornada do militar (Pronto ou ADM) e o tipo TypeScript dela, e não um serviço' },
  { ultimo: /^tipo\w*$/, porque: 'o tipo da equipe (pronto ou adm) e o tipo do choque (expediente), e não o nome de um serviço' },
  { ultimo: /^(estado|resolvivel)$/, porque: 'o estado de uma consulta e o que resolve um erro da API, e não um serviço' },
  { ultimo: /^value$/, porque: 'o valor de uma opção de tela (a jornada, a aba)' },
  { arquivo: /contratos[\\/]src[\\/]oficiais\.ts$/, ultimo: /^ServicoDaRodada$/, porque: 'o tipo TypeScript da chave jes|saldo do lugar da escala dos oficiais, e não o nome de um serviço' },
  { arquivo: /(oficiais[\\/]leitura|heranca[\\/]oficiais-jes-proprio)\.ts$/, ultimo: /^papel$/, porque: 'o papel do serviço na escala dos oficiais (6.313.1: saldo ou lancado_antes, gravado no cadastro da escala), e não o nome do serviço' },
  { arquivo: /contratos[\\/]src[\\/]oficiais\.ts$/, ultimo: /^PapelNaRodada$/, porque: 'o tipo TypeScript do papel do serviço na escala dos oficiais (saldo ou lancado_antes), e não o nome de um serviço' },
  { arquivo: /componentes[\\/]oficiais[\\/]EscalaDoMes\.tsx$/, ultimo: /^qual$/, porque: 'o lugar da escala dos oficiais (jes ou saldo) que o clique lança, e não o nome do serviço' },
  { arquivo: /(oficiais[\\/]rotas\.ts|componentes[\\/]oficiais[\\/])/, ultimo: /^(servico|s)$/, porque: 'o lugar da escala dos oficiais (jes ou saldo) é a chave do pedido e da tela, e não o nome do serviço: a trava provisória (6.307.3) e a ligação explícita da escala ao serviço (DOMÍNIO) tratam dele' },
];

/** Os trechos de um arquivo que comparam o nome de um serviço (ou usam um nome proibido), com o número da linha. */
export function achados(texto: string, arquivo = ''): string[] {
  const saida: string[] = [];
  texto.split('\n').forEach((linha, i) => {
    if (PROIBIDOS.test(linha)) saida.push(`${i + 1}: ${linha.trim()}`);
    const porSujeito = [...linha.matchAll(COMPARACAO)].map((m) => m[1]!).concat([...linha.matchAll(COMPARACAO_INVERSA)].map((m) => m[1]!));
    for (const esquerda of porSujeito) {
      const ultimo = esquerda.split('.').pop()!;
      if (!PERMITIDAS.some((p) => p.ultimo.test(ultimo) && (!p.arquivo || p.arquivo.test(arquivo)))) saida.push(`${i + 1}: ${linha.trim()}`);
    }
    if (EM_LISTA.test(linha) || CASE.test(linha) || LISTA_DE_NOMES.test(linha)) saida.push(`${i + 1}: ${linha.trim()}`);
  });
  return [...new Set(saida)];
}

function arquivosDe(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const caminho = join(pasta, n);
    if (statSync(caminho).isDirectory()) return n === 'node_modules' || n === '__testes__' ? [] : arquivosDe(caminho);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [caminho] : [];
  });
}

describe('o nome do serviço não decide nada', () => {
  const arquivos = RAIZES.flatMap(arquivosDe);

  it('a busca percorre a API, o site e os contratos (mais de 20 arquivos em cada, e os contratos têm algum)', () => {
    const [api, web, contratos] = RAIZES.map((r) => arquivosDe(r).length);
    expect([api! > 20, web! > 20, contratos! > 5]).toEqual([true, true, true]);
  });

  it('a guarda pega o que procura: comparação com o nome, no código e no SQL, e os nomes que saíram; e deixa passar a jornada e o tipo', () => {
    for (const ruim of [
      "if (s.nome === 'Pronto') x();",
      "if (nome.trim().toLowerCase() !== 'saldo') x();",
      "where lower(btrim(s.nome)) = 'expediente'",
      "where lower(btrim(nome)) in ('pronto', 'saldo')",
      "switch (n) { case 'jes': break; }",
      "if (['pronto', 'saldo'].includes(nome)) x();",
      "if ('JES' === s.nome) x();",
      'const t = tipoDoServicoFixo(nome);',
      'import { SERVICOS_FIXOS } from "contratos";',
      'const q = quemTiraPeloNome(nome);',
    ]) expect(achados(ruim), ruim).not.toEqual([]);
    for (const boa of ["where l.jornada = 'pronto' and e.tipo = 'pronto'", "if (m.jornada === 'pronto') x();", "type Jornada = 'pronto' | 'adm';", "<option value=\"pronto\">Pronto</option>"]) expect(achados(boa), boa).toEqual([]);
    expect(achados("if (servico === 'jes') x();", 'apps/api/src/oficiais/rotas.ts')).toEqual([]);
    expect(achados("if (servico === 'jes') x();", 'apps/api/src/cadastros/servicos.ts')).not.toEqual([]);
  });

  it('nenhum arquivo da API nem do site compara o nome de um serviço, nem usa os nomes que saíram', () => {
    const achado = arquivos.flatMap((a) => achados(readFileSync(a, 'utf-8'), a).map((l) => `${relative(join(RAIZES[0]!, '..', '..'), a).replaceAll('\\', '/')}:${l}`));
    expect(achado).toEqual([]);
  });
});
