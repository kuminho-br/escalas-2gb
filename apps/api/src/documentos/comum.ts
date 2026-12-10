// O que os dois documentos em PDF (6.161) têm em comum: a linha da unidade no cabeçalho, quem gerou, as datas em português no fuso de Recife e o nome do arquivo.
import type { Consulta } from '../banco/banco.ts';
import { enderecoEmVigor } from '../cadastros/endereco-da-unidade.ts';
import { unidadesDoCabecalho } from '../permutas/texto-do-documento.ts';

const DIA_DE_RECIFE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric' });
const HORA_DE_RECIFE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Um instante (ISO) como dd/mm/aaaa em Recife. */
export const dataDoInstante = (iso: string) => DIA_DE_RECIFE.format(new Date(iso));
/** Um instante (ISO) como dd/mm em Recife. */
export const diaEMesDoInstante = (iso: string) => dataDoInstante(iso).slice(0, 5);
/** O rodapé: "09/12/2026 às 14:32", em Recife. */
export const geradoEm = (agora: Date) => `${DIA_DE_RECIFE.format(agora)} às ${HORA_DE_RECIFE.format(agora)}`;

const semanaDe = (dia: string) => new Date(`${dia}T00:00:00Z`).getUTCDay();
/** '2026-12-08' -> 'terça' (a coluna do dia na tabela: sem o "-feira", como no mockup). */
export const semanaSemFeira = (dia: string) => SEMANA[semanaDe(dia)]!.replace('-feira', '');
/** '2026-12-08' -> 'Terça-feira, 8 de dezembro de 2026'. */
export function diaPorExtenso(dia: string): string {
  const s = SEMANA[semanaDe(dia)]!;
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}, ${Number(dia.slice(8, 10))} de ${MESES[Number(dia.slice(5, 7)) - 1]} de ${dia.slice(0, 4)}`;
}
/** '2026-12-09' -> 'quarta 9'. */
export const diaComSemana = (dia: string) => `${semanaSemFeira(dia)} ${Number(dia.slice(8, 10))}`;
/** '2026-12-09' -> 'qua 9'. */
export const diaCurto = (dia: string) => `${SEMANA_CURTA[semanaDe(dia)]} ${Number(dia.slice(8, 10))}`;
/** '2026-12' -> 'Dezembro de 2026'. */
export const mesComMaiuscula = (mes: string) => {
  const m = MESES[Number(mes.slice(5, 7)) - 1]!;
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} de ${mes.slice(0, 4)}`;
};
/** '08:00' -> '8h'; '07:30' -> '7h30'. */
export const horaCurta = (hora: string) => (hora.slice(3, 5) === '00' ? `${Number(hora.slice(0, 2))}h` : `${Number(hora.slice(0, 2))}h${hora.slice(3, 5)}`);
/** "A", "A e B", "A, B e C". */
export const listaComE = (itens: string[]) => (itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`);

/**
 * A linha da unidade no cabeçalho: as duas siglas da cadeia que aparecem (como no documento da permuta), a da unidade primeiro ("1ª SB / 2º GB"), a cidade do endereço que vale para ela e a
 * sigla da próxima unidade de cima que aparece (para a seção, a Diretoria Integrada: "1ª SB / 2º GB · Caruaru · DInter/1"), separadas por " · ". A árvore é genérica (6.25): a de cima é
 * achada pela posição na cadeia, e não pelo tipo. A raiz não entra; a cidade ou a unidade de cima que faltar sai da linha.
 */
export async function linhaDaUnidade(c: Consulta, unidadeId: string): Promise<{ linha: string; sigla: string }> {
  const cadeia = (
    await c.query<{ sigla: string; aparece: boolean }>(
      `select a.sigla, coalesce(t.aparece_na_lotacao, true) as aparece
         from unidade u join unidade a on a.caminho @> u.caminho left join tipo_unidade t on t.codigo = a.tipo
        where u.id = $1 order by nlevel(a.caminho)`,
      [unidadeId],
    )
  ).rows;
  const sigla = cadeia.at(-1)?.sigla ?? '';
  const [, ...abaixo] = cadeia;
  // as que aparecem (a própria unidade sempre), da raiz para baixo, sem a raiz
  const visiveis = abaixo.filter((u, i) => u.aparece || i === abaixo.length - 1).map((u) => u.sigla);
  const duas = unidadesDoCabecalho(abaixo.map((u) => ({ nome: u.sigla, aparece: u.aparece })));
  const siglas = duas.length ? [...duas].reverse().join(' / ') : sigla;
  const deCima = visiveis.length > duas.length ? (visiveis[visiveis.length - duas.length - 1] ?? null) : null;
  const cidade = (await enderecoEmVigor(c, unidadeId)).endereco?.cidade?.trim() || null;
  return { linha: [siglas, cidade, deCima].filter(Boolean).join(' · '), sigla };
}

/** Quem gerou: o posto e o nome de guerra; a conta sem militar, o nome da conta. */
export async function quemGerou(c: Consulta, usuarioId: string): Promise<string> {
  const r = (
    await c.query<{ posto: string | null; nome_guerra: string | null; nome: string }>(
      'select p.sigla as posto, m.nome_guerra, u.nome from usuario u left join militar m on m.id = u.militar_id left join posto_grad p on p.id = m.posto_grad_id where u.id = $1',
      [usuarioId],
    )
  ).rows[0];
  if (!r) return '';
  return r.nome_guerra ? `${r.posto ?? ''} ${r.nome_guerra}`.trim() : r.nome;
}

/** O nome do arquivo: sem acento, sem espaço, em minúsculas ("1ª SB" -> "1a-sb"). */
export const paraArquivo = (t: string) =>
  t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
