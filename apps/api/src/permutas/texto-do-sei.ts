// O documento da permuta para colar no SEI (6.327, 9.4): os textos fixos e as regras de nome e de data, num lugar só, como funções puras (sem banco). O formato segue o modelo do SEI, do título à linha do
// cargo de quem autoriza: Calibri, uma tabela só e centralizada, e as linhas em branco do modelo (parágrafos com `&nbsp;`, que o editor do SEI não descarta); o cabeçalho com os brasões e as assinaturas
// eletrônicas são do próprio SEI. O que vem do cadastro (nomes, matrículas, serviço, motivo, cidade) entra pelas funções e é escapado no HTML.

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

/** Uma unidade da linha do cargo: a sigla e se ela é um grupamento (o tipo da unidade, que decide o artigo). */
export type UnidadeDoCargo = { sigla: string; grupamento: boolean };
/**
 * A linha do cargo (D6, 9.4.1): "Comandante da" e as siglas da unidade da permuta e da de cima ("Comandante da 1ª SB / 2º GB"); quando a unidade da permuta é um grupamento, "Comandante do 2º GB", só
 * com ele. A função cadastrada de quem autorizou não entra. ACOPLAMENTO ACEITO (decisão do usuário de 31/12/2026, em `docs/decisoes.md`): o artigo vem do TIPO da unidade (`grupamento`) fixo aqui no código,
 * e não do texto da sigla nem de um gênero no cadastro; quando o tipo de unidade ganhar o gênero, o artigo sai daqui.
 */
export function cargoSei(unidades: UnidadeDoCargo[]): string {
  const primeira = unidades[0];
  if (!primeira) return 'Comandante';
  return primeira.grupamento ? `Comandante do ${primeira.sigla}` : `Comandante da ${unidades.map((u) => u.sigla).join(' / ')}`;
}

export type MilitarNoSei = { posto: string; matricula: string; nomeCompleto: string | null; nomeGuerra: string; /** O dia (aaaa-mm-dd) em que ele assume o serviço do outro. */ assume: string };
export type AssinanteDoSei = { nome: string | null; nomeGuerra: string; posto: string; /** a unidade da permuta primeiro, e a de cima depois */ unidades: UnidadeDoCargo[] };
/** O que o documento precisa: o 1º serviço é o mais cedo dos dois; a primeira linha da tabela é a do militar que o deixa (e assume o 2º), a segunda é a do outro. `assinante` é nulo antes da autorização. */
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

// Cada parágrafo leva a classe do SEI e o estilo inline equivalente: a classe vale no editor do SEI, e o estilo faz a prévia (e a colagem noutro editor) ficar igual. A Calibri é a do modelo; a Carlito tem as
// mesmas medidas, para a prévia sair igual onde não há Calibri. As margens seguem as classes do SEI: 6 pt nos parágrafos de texto e 0 3 pt nos da tabela e nas linhas de baixo.
const FONTE = "Calibri, Carlito, 'Segoe UI', Arial, sans-serif";
const BASE = `font-family:${FONTE};font-size:12pt;margin:6pt;`;
const ESTILO = {
  Texto_Centralizado: `${BASE}text-align:center;`,
  Texto_Justificado_Recuo_Primeira_Linha: `${BASE}text-align:justify;text-indent:2.5cm;`,
  Texto_Justificado: `${BASE}text-align:justify;`,
  Tabela_Texto_Centralizado: `font-family:${FONTE};font-size:11pt;margin:0 3pt;text-align:center;`,
} as const;
type Classe = keyof typeof ESTILO;
const paragrafo = (classe: Classe, conteudo: string) => `<p class="${classe}" style="${ESTILO[classe]}">${conteudo}</p>`;
const CELULA = 'border:1px solid #000;padding:3pt;';
/** A célula sem largura: a coluna fica do tamanho do que ela precisa, e um nome comprido quebra a linha. */
const celula = (conteudo: string) => `<td style="${CELULA}">${paragrafo('Tabela_Texto_Centralizado', conteudo)}</td>`;

/** A tabela do modelo, uma só e centralizada (`align` e a margem automática: o editor do SEI guarda uma das duas ao colar): o cabeçalho e uma linha por militar. */
function tabelaHtml(militares: [MilitarNoSei, MilitarNoSei]): string {
  const linha = (celulas: string[]) => `<tr>${celulas.map(celula).join('')}</tr>`;
  const cabecalho = linha(COLUNAS.map((c) => `<strong>${c}</strong>`));
  const militar = (m: MilitarNoSei) => linha([m.posto, m.matricula, nomeNoSei(m.nomeCompleto, m.nomeGuerra), diaNaTabela(m.assume)].map(escapar));
  return `<table border="1" cellspacing="0" cellpadding="3" align="center" style="border-collapse:collapse;margin-left:auto;margin-right:auto;">${cabecalho}${militar(militares[0])}${militar(militares[1])}</table>`;
}

/** Um pedaço do documento: o HTML, o texto puro, quantas linhas em branco vêm depois dele (D1) e a classe delas (a do parágrafo de antes, P1). */
type Bloco = { html: string; texto: string; depois: number; classe: Classe };

/** Os blocos na ordem do modelo (D1). A assinatura e o cargo só saem depois da autorização; sem eles, o documento termina na linha de local e data, sem linhas em branco depois. */
function blocos(d: DadosDoSei): Bloco[] {
  const abertura = aberturaSei(d.servico1.data, d.servico1.nome, d.servico2.data, d.servico2.nome);
  const militar = (m: MilitarNoSei) => [m.posto, m.matricula, nomeNoSei(m.nomeCompleto, m.nomeGuerra), diaNaTabela(m.assume)].map(limpar).join('\t');
  const linhaDeBaixo = (texto: string, depois: number): Bloco => ({ html: paragrafo('Tabela_Texto_Centralizado', escapar(texto)), texto: limpar(texto), depois, classe: 'Tabela_Texto_Centralizado' });
  const a = d.assinante;
  return [
    { html: paragrafo('Texto_Centralizado', `<strong>${TITULO_SEI}</strong>`), texto: TITULO_SEI, depois: 2, classe: 'Texto_Centralizado' },
    { html: paragrafo('Texto_Justificado_Recuo_Primeira_Linha', escapar(abertura)), texto: abertura, depois: 1, classe: 'Texto_Justificado_Recuo_Primeira_Linha' },
    { html: paragrafo('Texto_Justificado', `<strong>Motivo:</strong> ${escapar(d.motivo)}`), texto: `Motivo: ${limpar(d.motivo)}`, depois: 1, classe: 'Texto_Justificado' },
    // a tabela não tem parágrafo de topo: as linhas em branco depois dela são do tamanho do texto que vem em seguida, o despacho
    { html: tabelaHtml(d.militares), texto: [COLUNAS.join('\t'), militar(d.militares[0]), militar(d.militares[1])].join('\n'), depois: 4, classe: 'Texto_Justificado' },
    { html: paragrafo('Texto_Justificado', DESPACHO.map(escapar).join('<br>')), texto: DESPACHO.join('\n'), depois: 2, classe: 'Texto_Justificado' },
    linhaDeBaixo(localEDataSei(d.cidade, d.uf, d.hoje), a ? 2 : 0),
    ...(a ? [linhaDeBaixo(assinaturaSei(nomeNoSei(a.nome, a.nomeGuerra), a.posto), 0), linhaDeBaixo(cargoSei(a.unidades), 0)] : []),
  ];
}

/** A linha em branco do SEI: um parágrafo com a classe e o estilo do de antes e um `&nbsp;` dentro (um `<p></p>` vazio o editor descarta). */
const vazios = (classe: Classe, quantos: number): string[] => Array.from({ length: quantos }, () => paragrafo(classe, '&nbsp;'));

/** O documento como HTML para colar no editor do SEI e para a prévia: do título à linha do cargo, um bloco por linha. Todo texto do cadastro e do motivo é escapado. */
export function htmlDoSei(d: DadosDoSei): string {
  return blocos(d)
    .flatMap((b) => [b.html, ...vazios(b.classe, b.depois)])
    .join('\n');
}

/** O mesmo documento em texto puro (para o editor que não guarda formatação): a tabela vira o cabeçalho e duas linhas com tabulação, e as linhas em branco são as mesmas do HTML. */
export function textoDoSei(d: DadosDoSei): string {
  return blocos(d)
    .map((b, i, todos) => b.texto + (i < todos.length - 1 ? '\n'.repeat(b.depois + 1) : ''))
    .join('');
}
