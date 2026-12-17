// A exportação das cotas do mês para Excel (6.179): POST /api/unidades/:u/cotas/exportar. A planilha (aba COTAS) tem os serviços prestados nas cotas marcadas, para montar os relatórios de pagamento
// do PJES e das diárias: uma linha por serviço prestado (por alocação no serviço da cota), uma linha por militar em cada cota, com as somas, ou uma linha por militar em cada dia (6.235), com as cotas do dia. Os campos do militar são os da exportação do Pecúlio
// (6.54) e seguem a mesma visão da ficha (as camadas de visão, 6.11): o que a conta não vê sai vazio.
import { CAMPOS_DA_EXPORTACAO_DAS_COTAS, LIMITE_DA_EXPORTACAO_DAS_COTAS, mesParaData, quantidadeDeCotas, type PedidoDeExportacaoDasCotas } from 'contratos';
import { duracaoMinutos } from 'dominio';
import ExcelJS from 'exceljs';
import { ordemDaArvore } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';
import { somarDias } from '../datas.ts';
import { sobrasDoMesAnterior } from './cota-do-servico.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';
import { cabecalho } from '../importacao/modelo.ts';
import { COLUNAS } from '../importacao/peculio.ts';
import { celulaDoMilitar, visaoDaExportacao, type LinhaDoMilitar, type RespostaDaExportacao } from '../visao/exportar.ts';
import { chaveDaCotaSql, contaComoSql } from './chave-da-cota.ts';

const MSG_FORMA_MILITAR = 'Na linha por militar em cada cota, a data e o turno variam: saem o total de cotas e o número de serviços.';
const MSG_FORMA_SERVICO = 'O total de cotas e o número de serviços só saem na linha por militar em cada cota.';
const MSG_FORMA_DIA = 'Na linha por militar em cada dia, o turno varia e as somas são do mês: saem a data e as cotas do dia.';
const MSG_COTAS = 'Escolha cotas deste mês.';
const ABA = 'COTAS';

/** Uma alocação no serviço da cota: o militar como a exportação do Pecúlio o lê (com a lotação e o resto do período vigente no dia do serviço) e o que é do serviço, do turno e do dia. */
type Servico = LinhaDoMilitar & {
  data: string; letra: string; inicio: string; fim: string; servico: string; tipo: 'pjes' | 'diaria' | 'ordinario'; rotulo_impressao: string | null; ordem_do_posto: number; afastamento: string | null;
  /** a lotação do militar hoje (a que vale para a ficha dele, como na exportação do Pecúlio): é por ela que se decide o que a conta vê dos dados pessoais, e não pela lotação do dia do serviço */
  unidade_da_ficha: string | null;
};
/** `profundidade`: quantas adaptações há acima do serviço da cota (o serviço original tem 0, a adaptação dele 1, a adaptação da adaptação 2): decide a cota que fica com o serviço quando duas dão nele (6.179.1). */
type DaCota = { id: string | null; nome: string; valeId: string; prioridade: number; profundidade: number };

const dmy = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
const ALFABETICA = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
/** O posto mais antigo primeiro, depois a antiguidade (quem não tem vai para o fim) e o nome de guerra. */
const porAntiguidade = (a: Servico, b: Servico) => b.ordem_do_posto - a.ordem_do_posto || (a.antiguidade ?? 1e9) - (b.antiguidade ?? 1e9) || ALFABETICA(a.nome_guerra, b.nome_guerra);
const porDataEHora = (a: Servico, b: Servico) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0);

/**
 * As alocações da unidade no serviço da cota no mês (as mesmas que a tela Cotas conta em "Distribuídas"), cada uma com o militar como ele estava no dia do serviço (lotação, quadro, situação,
 * jornada e equipe) e a lotação de hoje, que decide o que a conta vê dos dados pessoais (`unidade_da_ficha`).
 */
async function servicosDaCota(c: Consulta, unidadeId: string, servicoId: string, mes: string, hoje: string): Promise<Servico[]> {
  const { rows } = await c.query<Servico>(
    `select m.id, m.matricula, p.sigla as posto, m.nome_completo, m.nome_guerra, m.antiguidade, m.sexo, m.nascimento_dia, m.nascimento_mes, m.nascimento_ano, m.cpf, m.cep, m.logradouro,
            m.numero, m.complemento, m.bairro, m.cidade, m.uf, m.telefone, m.email, m.email_pessoal, m.comportamento, m.comportamento_boletim, m.motorista, m.cnh, m.voluntario_pjes,
            fm.nome as funcao, m.abono_permanencia, l.unidade_id, un.sigla as unidade_sigla, mae.sigla as unidade_mae,
            aq.sigla as quadro, asm.nome as situacao, l.jornada, ae.nome as equipe,
            to_char(a.data, 'YYYY-MM-DD') as data, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim,
            s.nome as servico, s.tipo, s.rotulo_impressao, p.ordem as ordem_do_posto, lh.unidade_id as unidade_da_ficha,
            (select t2.nome from afastamento f join tipo_afastamento t2 on t2.id = f.tipo_afastamento_id
              where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data order by f.inicio, f.id limit 1) as afastamento
       from alocacao a
       join turno t on t.id = a.turno_id
       join servico s on s.id = a.servico_id
       join militar m on m.id = a.militar_id
       join posto_grad p on p.id = m.posto_grad_id
       left join funcao_militar fm on fm.id = m.funcao_militar_id
       left join lateral (
         select r.unidade_id, r.jornada, r.equipe_id, r.quadro_id, r.situacao_id from rastreio r where r.militar_id = m.id
          order by (r.desde <= a.data and (r.ate is null or r.ate >= a.data)) desc, r.desde desc limit 1
       ) l on true
       left join lateral (
         select r.unidade_id from rastreio r where r.militar_id = m.id
          order by (r.desde <= $4::date and (r.ate is null or r.ate >= $4::date)) desc, r.desde desc limit 1
       ) lh on true
       left join unidade un on un.id = l.unidade_id
       left join unidade mae on mae.id = un.mae_id
       left join equipe ae on ae.id = l.equipe_id
       left join quadro aq on aq.id = l.quadro_id
       left join situacao_militar asm on asm.id = l.situacao_id
      where a.unidade_id = $1 and ${contaComoSql('a.servico_id', 'a.unidade_id')} = $2 and a.data >= $3::date and a.data < ($3::date + interval '1 month')`,
    [unidadeId, servicoId, mesParaData(mes), mesParaData(hoje.slice(0, 7))],
  );
  return rows;
}

/**
 * Duas cotas marcadas podem dar no mesmo serviço em vigor (6.98.6): uma no serviço de cima e outra na adaptação dele. O serviço sai uma vez só, na cota do serviço mais adaptado (6.179.1, a decisão do
 * usuário: a planilha serve para pagar, e a linha repetida viraria pagamento em dobro). Cotas que dão no mesmo serviço em vigor estão na mesma cadeia de adaptações, então a profundidade não empata; se
 * empatasse, ficaria a primeira da ordem de entrada. As outras do grupo saem da lista, e a ordem de entrada se mantém.
 */
function umaCotaPorServico(cotas: DaCota[]): DaCota[] {
  const fica = new Map<string, DaCota>();
  for (const c of cotas) {
    const atual = fica.get(c.valeId);
    if (!atual || c.profundidade > atual.profundidade) fica.set(c.valeId, c);
  }
  return cotas.filter((c) => fica.get(c.valeId) === c);
}

/**
 * As cotas marcadas de uma unidade, na ordem da planilha (a prioridade e o nome), ou nulo se alguma não é dela neste mês. O serviço que vale é o em vigor (6.98.6). O serviço sem cota no mês e com sobra do
 * mês anterior (6.178) também vale: é a linha só da sobra, cujo `servicoId` é o serviço em vigor no mês.
 */
async function cotasMarcadas(c: Consulta, unidadeId: string, mes: string, servicoIds: string[]): Promise<DaCota[] | null> {
  const pedidos = [...new Set(servicoIds)];
  const cotas = (
    await c.query<DaCota>(
      `with recursive cadeia (raiz, adapta_id, n) as (
         select s.id, s.adapta_id, 0 from servico s where s.id = any($3::uuid[])
         union all
         select k.raiz, x.adapta_id, k.n + 1 from cadeia k join servico x on x.id = k.adapta_id where k.n < 10
       )
       select c.id, s.nome, c.prioridade, ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} as "valeId",
              (select max(k.n) from cadeia k where k.raiz = c.servico_id)::int as profundidade
         from cota c join servico s on s.id = c.servico_id
        where c.unidade_id = $1 and c.mes = $2::date and c.servico_id = any($3::uuid[])`,
      [unidadeId, mesParaData(mes), pedidos],
    )
  ).rows;
  const comCota = new Set((await c.query<{ vale: string }>(`select ${chaveDaCotaSql('servico_id', 'unidade_id', 'mes')} as vale from cota where unidade_id = $1 and mes = $2::date`, [unidadeId, mesParaData(mes)])).rows.map((r) => r.vale));
  for (const [valeId, s] of await sobrasDoMesAnterior(c, unidadeId, mes)) {
    if (!comCota.has(valeId) && pedidos.includes(valeId)) cotas.push({ id: null, nome: s.servico, prioridade: s.prioridade, valeId, profundidade: 0 });
  }
  if (cotas.length !== pedidos.length) return null;
  return cotas.sort((a, b) => a.prioridade - b.prioridade || ALFABETICA(a.nome, b.nome));
}

/** O que sai de cada linha da planilha: o serviço prestado e a cota dele, mais, na linha por militar, as somas. */
type Item = { s: Servico; cota: DaCota; unidadeId: string; qt: number; total?: number; servicos?: number };

export async function exportarCotas(
  c: Consulta,
  usuarioId: string,
  unidadeId: string,
  pedido: PedidoDeExportacaoDasCotas,
  hoje: string,
  limite: number = LIMITE_DA_EXPORTACAO_DAS_COTAS,
): Promise<RespostaDaExportacao> {
  // os campos têm de caber na forma da linha
  const campos = CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((x) => pedido.colunas.includes(x.rotulo));
  const grupos = new Set(campos.map((x) => x.grupo));
  if (pedido.forma === 'militar' && (grupos.has('turno') || grupos.has('dia'))) return { ok: false, status: 400, erro: MSG_FORMA_MILITAR };
  if (pedido.forma === 'servico' && grupos.has('soma')) return { ok: false, status: 400, erro: MSG_FORMA_SERVICO };
  if (pedido.forma === 'dia' && (grupos.has('turno') || grupos.has('soma'))) return { ok: false, status: 400, erro: MSG_FORMA_DIA };

  // as unidades da planilha: primeiro a própria, depois as de baixo marcadas (6.202), na ordem da árvore
  const abaixo = pedido.abaixo ?? [];
  const deBaixo = abaixo.length
    ? (
        await c.query<{ id: string; trilha: string[] }>(
          `select d.id, array(select a.sigla::text from unidade a where d.caminho <@ a.caminho order by nlevel(a.caminho)) as trilha
             from unidade d join unidade alvo on alvo.id = $1 where d.id = any($2::uuid[]) and d.caminho <@ alvo.caminho and d.id <> alvo.id`,
          [unidadeId, abaixo.map((x) => x.unidadeId)],
        )
      ).rows.sort((a, b) => ordemDaArvore(a.trilha, b.trilha)).map((r) => r.id)
    : [];
  if (deBaixo.length !== abaixo.length) return { ok: false, status: 400, erro: MSG_COTAS };
  const fontes = [{ unidadeId, servicoIds: pedido.servicoIds }, ...deBaixo.map((id) => abaixo.find((x) => x.unidadeId === id)!)];

  // as linhas, na ordem da planilha: a unidade; a prioridade da cota e, dentro dela, a ordem da forma; o serviço que duas cotas marcadas dão sai só na do serviço mais adaptado (6.179.1)
  const itens: Item[] = [];
  for (const fonte of fontes) {
    const cotas = await cotasMarcadas(c, fonte.unidadeId, pedido.mes, fonte.servicoIds);
    if (!cotas) return { ok: false, status: 400, erro: MSG_COTAS };
    for (const cota of umaCotaPorServico(cotas)) {
      const servicos = await servicosDaCota(c, fonte.unidadeId, cota.valeId, pedido.mes, hoje);
      const horas = (s: Servico) => duracaoMinutos(s.inicio, s.fim) / 60;
      if (pedido.forma === 'servico') {
        servicos.sort((a, b) => porDataEHora(a, b) || porAntiguidade(a, b));
        for (const s of servicos) itens.push({ s, cota, unidadeId: fonte.unidadeId, qt: quantidadeDeCotas(horas(s)) });
        continue;
      }
      if (pedido.forma === 'dia') {
        // uma linha por militar, dia e cota: o dia é o da alocação (o do início do serviço, também o do turno que passa da meia-noite); a ficha e o serviço são os do primeiro serviço do dia
        const porDia = new Map<string, Servico[]>();
        for (const s of servicos) porDia.set(`${s.id}|${s.data}`, [...(porDia.get(`${s.id}|${s.data}`) ?? []), s]);
        const doDia = [...porDia.values()].map((lista) => {
          const [primeiro] = [...lista].sort(porDataEHora);
          return { s: primeiro!, cota, unidadeId: fonte.unidadeId, qt: lista.reduce((soma, x) => soma + quantidadeDeCotas(horas(x)), 0) };
        });
        doDia.sort((a, b) => porAntiguidade(a.s, b.s) || (a.s.data < b.s.data ? -1 : a.s.data > b.s.data ? 1 : 0));
        itens.push(...doDia);
        continue;
      }
      // uma linha por militar: a lotação e o resto da ficha são os do último serviço dele no mês
      const porMilitar = new Map<string, Servico[]>();
      for (const s of servicos) porMilitar.set(s.id, [...(porMilitar.get(s.id) ?? []), s]);
      const doMilitar = [...porMilitar.values()].map((lista) => {
        const [ultimo] = [...lista].sort((a, b) => porDataEHora(b, a));
        return { s: ultimo!, cota, unidadeId: fonte.unidadeId, qt: 0, total: lista.reduce((soma, x) => soma + quantidadeDeCotas(horas(x)), 0), servicos: lista.length };
      });
      doMilitar.sort((a, b) => porAntiguidade(a.s, b.s));
      itens.push(...doMilitar);
    }
  }
  if (itens.length > limite) return { ok: false, status: 400, erro: `Mais de ${limite} linhas. Marque menos cotas.` };

  // a lotação pelo caminho de siglas (6.57), e o que a conta vê da ficha de cada lotação
  const rotuloDe = await rotulosDoBanco(c, hoje, fontes.map((f) => f.unidadeId));
  const vê = visaoDaExportacao(c, usuarioId, hoje);
  const texto = new Set(Object.values(COLUNAS).filter((x) => 'texto' in x && x.texto).map((x) => x.rotulo));
  texto.add('MATRÍCULA');

  const celula = async (i: Item, rotulo: string, bloco: string | undefined): Promise<string | number> => {
    const { s } = i;
    const fimNoDiaSeguinte = s.fim <= s.inicio;
    switch (rotulo) {
      case 'SERVIÇO': return s.servico;
      case 'TIPO DO SERVIÇO': return s.tipo === 'pjes' ? 'PJES' : s.tipo === 'diaria' ? 'DIÁRIA' : '';
      case 'RÓTULO DA IMPRESSÃO': return s.rotulo_impressao ?? '';
      case 'TURNO': return s.letra;
      case 'INÍCIO': return `${dmy(s.data)} ${s.inicio}`;
      case 'TÉRMINO': return `${dmy(fimNoDiaSeguinte ? somarDias(s.data, 1) : s.data)} ${s.fim}`;
      case 'HORAS': return Math.round((duracaoMinutos(s.inicio, s.fim) / 60) * 100) / 100;
      case 'DATA': return dmy(s.data);
      case 'QT. COTAS': return i.qt;
      case 'AFASTADO NO DIA': return s.afastamento ?? '';
      case 'TOTAL DE COTAS': return i.total ?? 0;
      case 'SERVIÇOS': return i.servicos ?? 0;
      default: return bloco && (await vê(s.unidade_da_ficha, bloco as Parameters<typeof vê>[1])) ? celulaDoMilitar(s, rotulo, rotuloDe) : '';
    }
  };

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(ABA);
  // a coluna UNIDADE só entra quando a planilha leva cotas de baixo
  const comUnidade = abaixo.length > 0;
  cabecalho(ws, [{ rotulo: 'Nº' }, ...(comUnidade ? [{ rotulo: 'UNIDADE' }] : []), ...campos.map((x) => ({ rotulo: x.rotulo, texto: x.grupo === 'militar' && texto.has(x.rotulo) }))]);
  let n = 0;
  for (const i of itens) {
    const celulas: (string | number)[] = [++n, ...(comUnidade ? [rotuloDe.get(i.unidadeId) ?? ''] : [])];
    for (const x of campos) celulas.push(await celula(i, x.rotulo, x.bloco));
    ws.addRow(celulas);
  }
  const buf = await wb.xlsx.writeBuffer();
  return { ok: true, arquivo: new Uint8Array(buf as ArrayBuffer).slice().buffer };
}
