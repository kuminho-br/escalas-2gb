// A carga das perguntas por planilha (6.118, decisão 1): o modelo fixo (aba PERGUNTAS) e a prévia linha a linha; "Gravar as N prontas" grava só as boas.
import { LETRAS_DO_QUIZ, MSG_TEMPO_DO_CARTAO, TEMPO_DO_CARTAO, type DadosCartao, type LetraDoQuiz, type LinhaDaPlanilha } from 'contratos';
import { normalizar } from 'dominio';
import ExcelJS from 'exceljs';
import { cabecalho } from '../importacao/modelo.ts';
import type { Aba } from '../importacao/planilha.ts';

const ABA = 'PERGUNTAS';
const COLUNAS = ['PERGUNTA', 'A', 'B', 'C', 'D', 'CERTA', 'TEMPO'] as const;
const AJUDA: Record<(typeof COLUNAS)[number], string> = {
  PERGUNTA: 'A pergunta, até 300 letras.',
  A: 'A primeira alternativa. No verdadeiro ou falso, escreva Verdadeiro.',
  B: 'A segunda alternativa. No verdadeiro ou falso, escreva Falso.',
  C: 'A terceira alternativa, se houver.',
  D: 'A quarta alternativa, se houver (só com a C preenchida).',
  CERTA: 'A letra da alternativa certa: A, B, C ou D.',
  TEMPO: 'O tempo para responder, em segundos: de 5 a 120.',
};
const LIMITE_DE_LINHAS = 500;

export async function modeloDoQuiz(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  cabecalho(wb.addWorksheet(ABA), COLUNAS.map((rotulo) => ({ rotulo, texto: rotulo !== 'TEMPO' })));
  const ajuda = wb.addWorksheet('AJUDA');
  ajuda.getColumn(1).width = 14;
  ajuda.getColumn(2).width = 70;
  ajuda.addRow(['Preencha a aba PERGUNTAS, uma pergunta por linha, e envie na tela do baralho: o sistema mostra cada linha antes de gravar.']);
  ajuda.addRow([]);
  for (const c of COLUNAS) ajuda.addRow([c, AJUDA[c]]);
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer).slice().buffer;
}

export type Lida = LinhaDaPlanilha & { cartao: DadosCartao | null };

const faixa = (letras: string[]) => (letras.length <= 2 ? letras.join(' e ') : `${letras[0]} a ${letras.at(-1)}`);
/** O Excel em português troca "Verdadeiro" e "Falso" digitados soltos por verdadeiro e falso dele: voltam a ser as palavras. */
const comoEscrito = (t: string) => (/^true$/i.test(t) ? 'Verdadeiro' : /^false$/i.test(t) ? 'Falso' : t);

function conferir(v: Record<(typeof COLUNAS)[number], string>): { erro: string } | { cartao: DadosCartao } {
  if (!v.PERGUNTA) return { erro: 'Falta a pergunta.' };
  if (v.PERGUNTA.length > 300) return { erro: 'A pergunta tem mais de 300 caracteres.' };
  if (!v.A || !v.B) return { erro: 'Preencha as alternativas A e B.' };
  if (v.D && !v.C) return { erro: 'Preencha a C antes da D.' };
  const longa = LETRAS_DO_QUIZ.find((l) => v[l].length > 120);
  if (longa) return { erro: `A alternativa ${longa} tem mais de 120 caracteres.` };
  const certa = v.CERTA.toUpperCase();
  if (!certa) return { erro: 'Falta a letra da certa.' };
  const letras = LETRAS_DO_QUIZ.filter((l) => v[l]);
  if (!letras.includes(certa as LetraDoQuiz)) return { erro: `A certa é "${certa}", mas só existem ${faixa(letras)}.` };
  const tempo = Number(v.TEMPO);
  if (!/^\d+$/.test(v.TEMPO) || tempo < TEMPO_DO_CARTAO.min || tempo > TEMPO_DO_CARTAO.max) return { erro: MSG_TEMPO_DO_CARTAO };
  return { cartao: { pergunta: v.PERGUNTA, a: v.A, b: v.B, c: v.C || null, d: v.D || null, certa: certa as LetraDoQuiz, tempoSegundos: tempo } };
}

/** As linhas da aba PERGUNTAS conferidas, ou a frase do que impede ler a planilha. */
export function lerPerguntas(abas: Record<string, Aba>): { linhas: Lida[] } | { erro: string } {
  const nome = Object.keys(abas).find((n) => normalizar(n.trim()) === normalizar(ABA));
  if (!nome) return { erro: `A planilha não tem a aba "${ABA}". Baixe o modelo e preencha nele.` };
  const aba = abas[nome]!;
  const cab = aba.cab.map((x) => normalizar(x.trim()));
  // as colunas pelo nome inteiro: "C" não pode virar a "CERTA"
  const indice = new Map(COLUNAS.map((c) => [c, cab.indexOf(normalizar(c))]));
  const falta = COLUNAS.find((c) => indice.get(c)! < 0);
  if (falta) return { erro: `Falta a coluna ${falta} na aba ${ABA}. Baixe o modelo e preencha nele.` };
  if (aba.linhas.length > LIMITE_DE_LINHAS) return { erro: `A planilha tem mais de ${LIMITE_DE_LINHAS} perguntas. Divida em mais baralhos.` };
  return {
    linhas: aba.linhas.map((l) => {
      const v = Object.fromEntries(COLUNAS.map((c) => [c, (l.celulas[indice.get(c)!] ?? '').trim()])) as Record<(typeof COLUNAS)[number], string>;
      v.A = comoEscrito(v.A);
      v.B = comoEscrito(v.B);
      const r = conferir(v);
      return { linha: l.linha, pergunta: v.PERGUNTA, certa: v.CERTA.toUpperCase(), tempo: v.TEMPO, erro: 'erro' in r ? r.erro : null, cartao: 'cartao' in r ? r.cartao : null };
    }),
  };
}
