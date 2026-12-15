// As planilhas das consultas de ocorrências (6.210.4): o Espelho do Mapa e o relatório de Incêndios florestais. Só saem as ocorrências que a pessoa vê (a consulta já filtrou) e nunca o estado das vítimas.
import { LAYOUT_DO_ESPELHO, somadasNoEspelho, type EspelhoDoMapa, type IncendiosFlorestais } from 'contratos';
import ExcelJS from 'exceljs';

export const TIPO_DA_PLANILHA = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const dmy = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
const COR_DO_CABECALHO = 'FF8E1B1B';
const comoArquivo = async (wb: ExcelJS.Workbook): Promise<ArrayBuffer> => new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer).slice().buffer;
const negritoSobreVinho = (linha: ExcelJS.Row) => {
  linha.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  linha.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR_DO_CABECALHO } };
  linha.alignment = { horizontal: 'center', vertical: 'middle' };
};

/** O Espelho no desenho da tela (`LAYOUT_DO_ESPELHO`): as linhas embaixo da coluna das naturezas, cada SB com o 1º e o 2º turno, a coluna e a linha de total. */
export async function planilhaDoEspelho(e: EspelhoDoMapa): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ESPELHO');
  const turnos = LAYOUT_DO_ESPELHO.turnos;
  const larguraDasSbs = e.sbs.length * turnos.length;
  ws.addRow([`Espelho do Mapa: dia de serviço ${dmy(e.dia)}, das 08h de ${dmy(e.dia)} às 08h do dia seguinte`]).font = { bold: true };
  // o cabeçalho em duas linhas: a SB sobre os dois turnos
  const alto = ws.addRow([LAYOUT_DO_ESPELHO.canto, ...e.sbs.flatMap((s) => [s.sigla, ...turnos.slice(1).map(() => s.sigla)]), LAYOUT_DO_ESPELHO.total]);
  const baixo = ws.addRow(['', ...e.sbs.flatMap(() => turnos.map((t) => t.curto)), '']);
  negritoSobreVinho(alto);
  negritoSobreVinho(baixo);
  e.sbs.forEach((_, i) => ws.mergeCells(alto.number, 2 + i * turnos.length, alto.number, 1 + (i + 1) * turnos.length));
  for (const linha of e.linhas) {
    const celulas = e.sbs.flatMap((s) => turnos.map((t) => somadasNoEspelho(e, { linha: linha.chave, sbId: s.id, turno: t.numero }).length));
    ws.addRow([linha.nome, ...celulas, somadasNoEspelho(e, { linha: linha.chave }).length]);
  }
  const rodape = ws.addRow([LAYOUT_DO_ESPELHO.total, ...e.sbs.flatMap((s) => turnos.map((t) => somadasNoEspelho(e, { sbId: s.id, turno: t.numero }).length)), somadasNoEspelho(e).length]);
  rodape.font = { bold: true };
  ws.addRow([]);
  ws.addRow([`${turnos.map((t) => `${t.nome}: ${t.horas}`).join('. ')}. A ocorrência conta no turno do acionamento.`]);
  ws.getColumn(1).width = 26;
  for (let i = 0; i < larguraDasSbs + 1; i++) ws.getColumn(2 + i).width = 8;
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 3 }];
  return comoArquivo(wb);
}

const tempo = (minutos: number | null) => (minutos === null ? '' : `${Math.floor(minutos / 60)}h${String(minutos % 60).padStart(2, '0')}`);
const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const hhmm = (instante: string) => new Date(instante).toLocaleTimeString('pt-BR', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit' }).replace(':', 'h');

/** Uma linha por incêndio: a hora, onde, o que queimou, a área como foi informada, o tempo de atuação e as guarnições. */
export async function planilhaDosIncendios(r: IncendiosFlorestais): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('INCENDIOS');
  const cabecalho = ws.addRow(['Acionada', 'Cidade', 'SB', 'O que queimou', 'Área atingida', 'Tempo de atuação', 'Guarnições']);
  negritoSobreVinho(cabecalho);
  for (const i of r.incendios) {
    ws.addRow([hhmm(i.acionadaEm), i.municipio, i.sbSigla, i.subgrupo, i.area ? `${NUMERO.format(i.area.valor)} ${i.area.unidade === 'ha' ? 'ha' : 'm²'}` : '', tempo(i.tempoDeAtuacaoMinutos), i.guarnicoes.join(', ')]);
  }
  [10, 26, 10, 30, 16, 18, 30].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return comoArquivo(wb);
}
