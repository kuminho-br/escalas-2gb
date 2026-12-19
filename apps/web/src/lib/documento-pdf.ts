// Os textos do painel do documento em PDF (6.161): o nome de cada documento ("Efetivo do dia · ter 8 dez", "Escala JES · dezembro"), quando foi gerado e o nome do arquivo baixado.
import type { DocumentoNoHistorico } from 'contratos';
import { diaCurto } from './efetivo-da-corporacao';
import { hoje } from './meses';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** O nome do documento: o efetivo pelo dia ("Efetivo do dia · ter 8 dez"); a escala pelo título e o mês (com o ano só quando não é o deste ano, o de Recife). */
export function rotuloDoDocumento(d: Pick<DocumentoNoHistorico, 'tipo' | 'titulo' | 'referencia'>, agora: Date = new Date()): string {
  if (d.tipo === 'efetivo_do_dia') return `Efetivo do dia · ${diaCurto(d.referencia)}`;
  const mes = MESES[Number(d.referencia.slice(5, 7)) - 1];
  const ano = d.referencia.slice(0, 4);
  return `${d.titulo} · ${mes}${ano === hoje(agora).slice(0, 4) ? '' : ` de ${ano}`}`;
}

/** Quando foi gerado, na hora do navegador: "hoje às 14:32", "ontem, 7/12 às 7:52", "28/11 às 16:10" (de outro ano, com o ano). */
export function quandoFoiGerado(iso: string, agora: Date = new Date()): string {
  const g = new Date(iso);
  const hora = `${g.getHours()}:${doisDigitos(g.getMinutes())}`;
  const dia = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const ontem = new Date(agora);
  ontem.setDate(agora.getDate() - 1);
  const data = `${g.getDate()}/${g.getMonth() + 1}${g.getFullYear() === agora.getFullYear() ? '' : `/${g.getFullYear()}`}`;
  if (dia(g) === dia(agora)) return `hoje às ${hora}`;
  if (dia(g) === dia(ontem)) return `ontem, ${data} às ${hora}`;
  return `${data} às ${hora}`;
}

/** O texto sem acento, sem espaço e em minúsculas, para o nome do arquivo ("1ª SB" -> "1a-sb"). */
const paraArquivo = (t: string) =>
  t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** O nome do arquivo baixado: "escala-{título, sem o "Escala" do começo}-{aaaa-mm}.pdf" ou "efetivo-{sigla}-{aaaa-mm-dd}.pdf". */
export const nomeDoArquivo = (d: Pick<DocumentoNoHistorico, 'tipo' | 'titulo' | 'referencia'>, sigla: string) =>
  d.tipo === 'efetivo_do_dia' ? `efetivo-${paraArquivo(sigla)}-${d.referencia}.pdf` : `escala-${paraArquivo(d.titulo).replace(/^escala-/, '')}-${d.referencia.slice(0, 7)}.pdf`;

/** Quem e quando, no item da lista de PDFs gerados (6.229): "Gerado em 09/12 às 14:32 por SD ANDRADE", na hora do navegador. */
export function geradoEmPor(d: Pick<DocumentoNoHistorico, 'geradoEm' | 'por'>): string {
  const g = new Date(d.geradoEm);
  return `Gerado em ${doisDigitos(g.getDate())}/${doisDigitos(g.getMonth() + 1)} às ${doisDigitos(g.getHours())}:${doisDigitos(g.getMinutes())} por ${d.por}`;
}
