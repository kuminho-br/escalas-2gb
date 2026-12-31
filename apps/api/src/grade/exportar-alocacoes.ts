// A planilha das alocações do mês (6.275), pela Grade geral: um backup, uma linha por alocação com os dados em colunas (não os textos do ESE) e só exportar, sem importação. Entram todas as alocações do
// mês da unidade da Grade e, com "Unidades subordinadas", das de baixo: as de toda escala, em qualquer estado, e as do serviço sem escala. O acúmulo vai numa linha a mais ("Acumulada"). O mesmo desenho
// da exportação das cotas (6.179): ExcelJS, o cabeçalho do modelo das importações e a primeira linha parada.
import { diaDaSemana } from 'dominio';
import { mesParaData } from 'contratos';
import ExcelJS from 'exceljs';
import type { Consulta } from '../banco/banco.ts';
import { ordemDaArvore } from '../arvore.ts';
import { cabecalho } from '../importacao/modelo.ts';
import { permutasAutorizadas } from '../permutas/permutas.ts';
import { naArvoreDaGrade } from './grade.ts';

const ABA = 'ALOCAÇÕES';
const COLUNAS = [
  'Data', 'Dia da semana', 'Início', 'Fim', 'Turno', 'Serviço', 'Tipo', 'Escala', 'Estado', 'Unidade', 'Guarnição', 'Função', 'Vaga', 'Posto', 'Nome de guerra', 'Matrícula', 'Equipe', 'Permuta', 'Afastamento',
] as const;
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const TIPO = { ordinario: 'Ordinário', pjes: 'PJES', diaria: 'Diária' } as const;
const ESTADO: Record<string, string> = { rascunho: 'Rascunho', previa: 'Prévia', publicada: 'Publicada', retificada: 'Retificada', remessada: 'Remessada' };
const ALFABETICA = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

type Linha = {
  id: string; data: string; inicio: string; fim: string; letra: string; servico: string; tipo: keyof typeof TIPO; escala: string | null; estado: string | null; unidade: string; trilha: string[];
  guarnicao: string | null; funcao: string | null; posto: string; posto_ordem: number; nome_guerra: string; matricula: string; antiguidade: number | null; equipe: string | null; afastamento: string | null;
};

const dmy = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
/** A sigla como nome de arquivo: sem acento, espaço, barra nem o que mais um sistema de arquivos recusa ("1ª SB" vira "1aSB", "DInter/1" vira "DInter1"). */
const siglaLimpa = (sigla: string) => sigla.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]/g, '');

/** A ordem das linhas: a data, a hora, a unidade na ordem da árvore (a mãe antes das filhas, as irmãs pela sigla, como a Grade e as cotas), a escala, a guarnição, a função e, por último, o mais antigo primeiro (o posto mais alto, a antiguidade, o nome de guerra e a alocação, para a ordem não depender do banco). */
function ordem(a: Linha, b: Linha): number {
  return (
    (a.data < b.data ? -1 : a.data > b.data ? 1 : 0) ||
    (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0) ||
    ordemDaArvore(a.trilha, b.trilha) ||
    ALFABETICA(a.escala ?? '', b.escala ?? '') ||
    ALFABETICA(a.guarnicao ?? '', b.guarnicao ?? '') ||
    ALFABETICA(a.funcao ?? '', b.funcao ?? '') ||
    b.posto_ordem - a.posto_ordem ||
    (a.antiguidade ?? 1e9) - (b.antiguidade ?? 1e9) ||
    ALFABETICA(a.nome_guerra, b.nome_guerra) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * A planilha das alocações de `mes` ('aaaa-mm') da unidade (e, com `abaixo`, das de baixo), pronta para baixar, com o nome do arquivo. Quatro consultas, seja quantas forem as alocações: as alocações
 * (com o afastamento do dia, a equipe do militar no dia e o estado da escala no mês), os acúmulos, as permutas autorizadas e a sigla da unidade. Cada alocação mostra quem está nela hoje (a permuta
 * autorizada já trocou o militar): a coluna Permuta diz o número e quem deixou o serviço.
 */
export async function planilhaDasAlocacoes(c: Consulta, unidadeId: string, mes: string, abaixo: boolean): Promise<{ arquivo: Uint8Array<ArrayBuffer>; nome: string }> {
  const primeiro = mesParaData(mes);
  const linhas = (
    await c.query<Linha>(
      `select a.id, to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, t.letra, s.nome as servico, s.tipo, e.nome as escala,
              case when a.escala_id is null then null else coalesce(k.estado, 'rascunho') end as estado,
              un.sigla as unidade, tr.trilha, g.nome as guarnicao, f.nome as funcao, p.sigla as posto, p.ordem as posto_ordem, m.nome_guerra, m.matricula, m.antiguidade, eq.nome as equipe,
              (select ta.nome from afastamento af join tipo_afastamento ta on ta.id = af.tipo_afastamento_id
                where af.militar_id = a.militar_id and af.inicio <= a.data and af.fim >= a.data order by af.inicio, af.id limit 1) as afastamento
         from alocacao a
         join turno t on t.id = a.turno_id
         join servico s on s.id = a.servico_id
         join militar m on m.id = a.militar_id
         join posto_grad p on p.id = m.posto_grad_id
         join unidade un on un.id = a.unidade_id
         join (select u.id, array(select x.sigla::text from unidade x where x.caminho @> u.caminho order by nlevel(x.caminho)) as trilha from unidade u) tr on tr.id = a.unidade_id
         left join escala e on e.id = a.escala_id
         left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = $2::date
         left join modelo_guarnicao g on g.id = a.modelo_id
         left join funcao f on f.id = a.funcao_id
         left join lateral (
           select r.equipe_id from rastreio r where r.militar_id = m.id
            order by (r.desde <= a.data and (r.ate is null or r.ate >= a.data)) desc, r.desde desc limit 1
         ) l on true
         left join equipe eq on eq.id = l.equipe_id
        where ${abaixo ? naArvoreDaGrade('a.unidade_id') : 'a.unidade_id = $1'} and a.data >= $2::date and a.data < ($2::date + interval '1 month')`,
      [unidadeId, primeiro],
    )
  ).rows.sort(ordem);

  const ids = linhas.map((l) => l.id);
  const acumulos = new Map<string, { guarnicao: string; funcao: string }[]>();
  if (ids.length) {
    const { rows } = await c.query<{ alocacao_id: string; guarnicao: string; funcao: string }>(
      `select x.alocacao_id, g.nome as guarnicao, f.nome as funcao from alocacao_acumulo x join modelo_guarnicao g on g.id = x.modelo_id join funcao f on f.id = x.funcao_id
        where x.alocacao_id = any($1::uuid[]) order by f.nome, g.nome`,
      [ids],
    );
    for (const r of rows) acumulos.set(r.alocacao_id, [...(acumulos.get(r.alocacao_id) ?? []), { guarnicao: r.guarnicao, funcao: r.funcao }]);
  }
  const permutas = await permutasAutorizadas(c, ids);
  const sigla = (await c.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0]?.sigla ?? 'unidade';

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(ABA);
  cabecalho(ws, COLUNAS.map((rotulo) => ({ rotulo, texto: rotulo === 'Matrícula' })));
  const celulas = (l: Linha, vaga: 'Principal' | 'Acumulada', guarnicao: string | null, funcao: string | null): (string | null)[] => {
    const permuta = permutas.get(l.id);
    return [
      dmy(l.data), SEMANA[diaDaSemana(l.data)]!, l.inicio, l.fim === '00:00' ? '24:00' : l.fim, l.letra, l.servico, TIPO[l.tipo], l.escala ?? 'Sem escala', l.estado ? (ESTADO[l.estado] ?? l.estado) : null, l.unidade,
      guarnicao, funcao, vaga, l.posto, l.nome_guerra, l.matricula, l.equipe, permuta ? `${permuta.numero}, deixou ${permuta.original.posto} ${permuta.original.nomeGuerra}` : null, l.afastamento,
    ];
  };
  for (const l of linhas) {
    ws.addRow(celulas(l, 'Principal', l.guarnicao, l.funcao));
    // o acúmulo é o mesmo serviço do mesmo militar em outra vaga: uma linha a mais, logo depois da principal
    for (const x of acumulos.get(l.id) ?? []) ws.addRow(celulas(l, 'Acumulada', x.guarnicao, x.funcao));
  }
  const buf = await wb.xlsx.writeBuffer();
  return { arquivo: new Uint8Array(buf as ArrayBuffer), nome: `alocacoes-${siglaLimpa(sigla)}-${mes}.xlsx` };
}
