// O documento da permuta para colar no SEI (6.327): os textos fixos e as regras de nome e de data, num lugar só, como funções puras (sem banco). O formato segue o formulário do SEI, do título à linha do
// cargo de quem autoriza; o cabeçalho com os brasões e as assinaturas eletrônicas são do próprio SEI. O que vem do cadastro (nomes, matrículas, serviço, motivo, cidade) entra pelas funções e é escapado no HTML.

export const TITULO_SEI = 'FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO';

/** O despacho, exato: o hífen no I e o travessão nos outros. O item III fica como está, com "regime de trabalho de 48 horas de serviço" (decisão 3). */
export const DESPACHO: readonly string[] = [
  'I - Ciente;',
  'II – Autorizo, conforme Portaria do CG nº 244/2023 de 03 de maio de 2023;',
  'III – Em tempo, informo que os militares interessados na presente permuta estão cientes e são inteiramente responsáveis por qualquer adversidade que porventura venha a acontecer devido ao regime de trabalho de 48 horas de serviço;',
  'IV – À SP para publicar em BGE, conforme Nota 62, publicada no BGE nº036 de 17FEV23.',
];

const COLUNAS = ['Posto/Grad.', 'Matrícula', 'Nome Completo', 'Assume o serviço no dia:'] as const;
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
/** Sem cidade na unidade nem nas de cima, no lugar dela fica a linha para escrever à mão. */
const SEM_CIDADE = '____';

/** "2026-11-27" -> "27 de novembro de 2026"; o dia 1 é "1º". O dia já vem calculado em Recife; ao meio-dia UTC ele não muda em fuso nenhum. */
export function dataPorExtenso(dia: string): string {
  const texto = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${dia}T12:00:00Z`));
  return dia.endsWith('-01') ? texto.replace(/^1 /, '1º ') : texto;
}

/** Na tabela: "2027-01-08" -> "08/JAN/27". */
export const diaNaTabela = (dia: string): string => `${dia.slice(8, 10)}/${MESES[Number(dia.slice(5, 7)) - 1]}/${dia.slice(2, 4)}`;

/** A linha de local e data: "Caruaru- PE - 31/12/26" (o hífen colado na cidade é o do formulário). Sem cidade, o espaço para escrever; sem UF, PE. */
export const localEDataSei = (cidade: string | null, uf: string | null, dia: string): string =>
  `${cidade?.trim() || SEM_CIDADE}- ${uf?.trim() || 'PE'} - ${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(2, 4)}`;

/** O parágrafo de abertura: as datas por extenso e os serviços em caixa alta ("do 1º serviço pelo 2º"). */
export const aberturaSei = (d1: string, servico1: string, d2: string, servico2: string): string =>
  `Os militares abaixo relacionados solicitam a permuta do serviço entre os dias ${dataPorExtenso(d1)} (${servico1.toUpperCase()}) pelo serviço do dia ${dataPorExtenso(d2)} (${servico2.toUpperCase()}).`;

const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** A palavra com a primeira letra maiúscula (e a de depois de hífen ou apóstrofo), o resto minúsculo. */
const capitalizar = (palavra: string) => palavra.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toUpperCase());

/**
 * O nome na tabela e na linha de quem assina (decisões 7 e 8): o nome completo em letra normal, com o nome de guerra em caixa alta e sem negrito ("José Carlos SANTOS Ferreira"). Letra normal: cada palavra
 * com a primeira letra maiúscula; "de", "da", "do", "das", "dos" e "e" em minúsculas (menos a primeira palavra). O nome de guerra é achado no nome completo sem olhar o acento nem a caixa, com as palavras
 * coladas; a caixa alta mantém a letra do nome completo. Se ele não aparece no nome, o nome sai todo em letra normal; sem nome completo, vale o nome de guerra em caixa alta.
 */
export function nomeNoSei(nomeCompleto: string | null, nomeGuerra: string): string {
  const guerra = nomeGuerra.trim().replace(/\s+/g, ' ');
  const palavras = (nomeCompleto ?? '').trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return guerra.toUpperCase();
  const alvo = guerra ? guerra.split(' ').map(semAcento) : [];
  let inicio = -1;
  for (let i = 0; alvo.length && inicio < 0 && i + alvo.length <= palavras.length; i++) if (alvo.every((a, k) => semAcento(palavras[i + k]!) === a)) inicio = i;
  return palavras
    .map((p, i) => (inicio >= 0 && i >= inicio && i < inicio + alvo.length ? p.toUpperCase() : i > 0 && MINUSCULAS.has(p.toLowerCase()) ? p.toLowerCase() : capitalizar(p)))
    .join(' ');
}

/** Quem assina: o nome, um hífen e o posto com "BM" ("José Carlos SANTOS Ferreira - Asp BM"). */
export const assinaturaSei = (nome: string, posto: string): string => `${nome} - ${posto} BM`;

/** A linha do cargo (P2): a função do militar que autorizou, "da" e as siglas da unidade da permuta e da de cima ("Subcomandante da 1ª SB / 2º GB"). Sem função cadastrada, só as siglas. */
export function cargoSei(funcao: string | null, siglas: string[]): string {
  const unidades = siglas.join(' / ');
  const f = funcao?.trim();
  return f ? (unidades ? `${f} da ${unidades}` : f) : unidades;
}

export type MilitarNoSei = { posto: string; matricula: string; nomeCompleto: string | null; nomeGuerra: string; /** O dia (aaaa-mm-dd) em que ele assume o serviço do outro. */ assume: string };
export type AssinanteDoSei = { nome: string | null; nomeGuerra: string; posto: string; funcao: string | null; siglas: string[] };
/** O que o documento precisa: o 1º serviço é o mais cedo dos dois; a primeira tabela é a do militar que o deixa (e assume o 2º), a segunda é a do outro. `assinante` é nulo antes da autorização. */
export type DadosDoSei = {
  servico1: { data: string; nome: string };
  servico2: { data: string; nome: string };
  motivo: string;
  militares: [MilitarNoSei, MilitarNoSei];
  cidade: string | null;
  uf: string | null;
  /** O dia em que se copia (decisão 6). */
  hoje: string;
  assinante: AssinanteDoSei | null;
};

/** Tira os caracteres de controle (que nem o HTML nem o editor do SEI aceitam); a quebra de linha vira espaço. */
const limpar = (texto: string) => texto.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[\r\n]+/g, ' ');
const escapar = (texto: string) => limpar(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Cada parágrafo leva a classe do SEI e o estilo inline equivalente: a classe vale no editor do SEI, e o estilo faz a prévia (e a colagem noutro editor) ficar igual.
const FONTE = "'Times New Roman', Times, serif";
const BASE = `font-family:${FONTE};font-size:12pt;margin:6pt 0;`;
const ESTILO = {
  Texto_Centralizado: `${BASE}text-align:center;`,
  Texto_Justificado_Recuo_Primeira_Linha: `${BASE}text-align:justify;text-indent:2.5cm;`,
  Texto_Justificado: `${BASE}text-align:justify;`,
  Tabela_Texto_Centralizado: `font-family:${FONTE};font-size:11pt;margin:2pt 0;text-align:center;`,
} as const;
const paragrafo = (classe: keyof typeof ESTILO, conteudo: string) => `<p class="${classe}" style="${ESTILO[classe]}">${conteudo}</p>`;
const CELULA = 'border:1px solid #000;padding:3pt;';
/** A largura de cada coluna: as duas tabelas ficam iguais, e o nome (a coluna mais comprida) leva a maior parte. */
const LARGURAS = ['14%', '17%', '44%', '25%'] as const;
const celula = (conteudo: string, coluna: number) => `<td style="${CELULA}width:${LARGURAS[coluna]};">${paragrafo('Tabela_Texto_Centralizado', conteudo)}</td>`;

function tabelaHtml(m: MilitarNoSei): string {
  const cabecalho = COLUNAS.map((c, i) => celula(`<strong>${c}</strong>`, i)).join('');
  const linha = [m.posto, m.matricula, nomeNoSei(m.nomeCompleto, m.nomeGuerra), diaNaTabela(m.assume)].map((t, i) => celula(escapar(t), i)).join('');
  return `<table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;table-layout:fixed;width:100%;margin:6pt 0;"><tr>${cabecalho}</tr><tr>${linha}</tr></table>`;
}

/** As linhas de baixo (local e data, quem assina e o cargo), já em texto: a assinatura e o cargo só saem depois da autorização. */
function rodape(d: DadosDoSei): string[] {
  const linhas = [localEDataSei(d.cidade, d.uf, d.hoje)];
  if (d.assinante) {
    const a = d.assinante;
    linhas.push(assinaturaSei(nomeNoSei(a.nome, a.nomeGuerra), a.posto), cargoSei(a.funcao, a.siglas));
  }
  return linhas;
}

/** O documento como HTML para colar no editor do SEI e para a prévia: do título à linha do cargo. Todo texto do cadastro e do motivo é escapado. */
export function htmlDoSei(d: DadosDoSei): string {
  return [
    paragrafo('Texto_Centralizado', `<strong>${TITULO_SEI}</strong>`),
    paragrafo('Texto_Justificado_Recuo_Primeira_Linha', escapar(aberturaSei(d.servico1.data, d.servico1.nome, d.servico2.data, d.servico2.nome))),
    `<p style="${BASE}"><strong>Motivo:</strong> ${escapar(d.motivo)}</p>`,
    tabelaHtml(d.militares[0]),
    tabelaHtml(d.militares[1]),
    paragrafo('Texto_Justificado', DESPACHO.map(escapar).join('<br>')),
    ...rodape(d).map((l) => paragrafo('Tabela_Texto_Centralizado', escapar(l))),
  ].join('\n');
}

/** O mesmo documento em texto puro (para o editor que não guarda formatação): as tabelas viram linhas com tabulação. */
export function textoDoSei(d: DadosDoSei): string {
  const tabela = (m: MilitarNoSei) => [COLUNAS.join('\t'), [m.posto, m.matricula, nomeNoSei(m.nomeCompleto, m.nomeGuerra), diaNaTabela(m.assume)].map(limpar).join('\t')].join('\n');
  return [
    TITULO_SEI,
    aberturaSei(d.servico1.data, d.servico1.nome, d.servico2.data, d.servico2.nome),
    `Motivo: ${limpar(d.motivo)}`,
    tabela(d.militares[0]),
    tabela(d.militares[1]),
    DESPACHO.join('\n'),
    rodape(d).map(limpar).join('\n'),
  ].join('\n\n');
}
