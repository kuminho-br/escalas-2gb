// Gravar o voluntariado de um militar num mês: os dias que mudaram (6.186), com as travas do serviço.
import { mesParaData, type DiaDoVoluntariado } from 'contratos';
import { unirFaixas, type Faixa } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { mesmasFaixas, minutosDoDia, registrar, subtrairFaixas } from '../registro.ts';
import { faixasDoMes, servicosDoMilitarNoMes, unidadeDoMilitarNoMes } from './leitura.ts';

/** As faixas de um dia em minutos, unidas. */
const unidas = (faixas: { inicio: string; fim: string }[]): Faixa[] => unirFaixas(faixas.map((f) => ({ inicio: minutosDoDia(f.inicio), fim: minutosDoDia(f.fim) })));

/**
 * Trava o par militar e mês até o fim da transação: o escalante e o próprio militar não gravam o mesmo mês ao mesmo tempo (um esperaria o outro). Sem isso, o
 * escalante poderia ler `pelo_militar` antes da marcação do militar e gravar sem registro, ou as faixas dos dois se misturariam. Pode ser chamada mais de uma vez.
 */
export async function travarMes(tx: Consulta, militarId: string, mes: string): Promise<void> {
  // o gatilho do serviço (migração 0104) monta a mesma chave a partir do uuid, que o banco escreve em minúsculas
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`voluntariado:${militarId.toLowerCase()}:${mes}`]);
}

type Origem = 'manual' | 'militar' | 'importacao';
/** Uma linha de `disponibilidade` de um dia: o horário e quem o marcou (`por` e `em` são null nas linhas antigas e nas importadas). */
type Linha = Faixa & { id: string; data: string; origem: Origem; por: string | null; em: string | null };
type Pedaco = Faixa & { data: string; origem: Origem; por: string | null; em: string | null };

/** As linhas dos dias dados, em ordem. */
async function linhasDosDias(tx: Consulta, militarId: string, datas: string[]): Promise<Linha[]> {
  const { rows } = await tx.query<{ id: string; data: string; inicio_min: number; fim_min: number; origem: Origem; marcado_por: string | null; marcado_em: string | null }>(
    `select id, to_char(data, 'YYYY-MM-DD') as data, inicio_min, fim_min, origem, marcado_por, marcado_em::text as marcado_em from disponibilidade
      where militar_id = $1 and data = any($2::date[]) order by data, inicio_min`,
    [militarId, datas],
  );
  return rows.map((r) => ({ id: r.id, data: r.data, inicio: r.inicio_min, fim: r.fim_min, origem: r.origem, por: r.marcado_por, em: r.marcado_em }));
}

/**
 * O que um dia fica depois da gravação, sem apagar o que já era de alguém: cada linha de antes fica com o pedaço dela que continua nas faixas novas (com a mesma origem, o mesmo autor e a mesma data), e o
 * que as faixas novas trazem além das linhas de antes é o que entra agora (`entra`). A linha que continua inteira não se toca. Os horários de origens ou autores diferentes não se unem.
 */
function planejarDia(antes: Linha[], novas: Faixa[]): { tirar: string[]; regravar: Pedaco[]; entra: Faixa[] } {
  const tirar: string[] = [];
  const regravar: Pedaco[] = [];
  const reclamado: Faixa[] = [];
  for (const l of antes) {
    // um horário só pertence a uma linha, mesmo que o banco traga duas sobrepostas
    const dele = subtrairFaixas([l], reclamado).flatMap((p) => novas.map((n) => ({ inicio: Math.max(p.inicio, n.inicio), fim: Math.min(p.fim, n.fim) })).filter((x) => x.fim > x.inicio));
    reclamado.push(l);
    if (dele.length === 1 && dele[0]!.inicio === l.inicio && dele[0]!.fim === l.fim) continue;
    tirar.push(l.id);
    regravar.push(...dele.map((p): Pedaco => ({ ...p, data: l.data, origem: l.origem, por: l.por, em: l.em })));
  }
  return { tirar, regravar, entra: subtrairFaixas(novas, antes) };
}

/** Grava os pedaços com a origem, o autor e a data que cada um já tem (as sobras de uma linha de antes). */
async function regravarPedacos(tx: Consulta, militarId: string, pedacos: Pedaco[]): Promise<void> {
  if (!pedacos.length) return;
  await tx.query(
    `insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem, marcado_por, marcado_em)
     select $1, x.d, x.i, x.f, x.o, x.p, x.e from unnest($2::date[], $3::int[], $4::int[], $5::text[], $6::uuid[], $7::timestamptz[]) as x(d, i, f, o, p, e)`,
    [militarId, pedacos.map((u) => u.data), pedacos.map((u) => u.inicio), pedacos.map((u) => u.fim), pedacos.map((u) => u.origem), pedacos.map((u) => u.por), pedacos.map((u) => u.em)],
  );
}

/** Grava os horários que entram agora, de quem grava: origem `militar` se é o próprio militar, senão `manual`; autor e data de agora. */
async function inserirFaixas(tx: Consulta, militarId: string, faixas: (Faixa & { data: string })[], origem: 'manual' | 'militar', usuarioId: string): Promise<void> {
  if (!faixas.length) return;
  await tx.query(
    `insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem, marcado_por, marcado_em)
     select $1, x.d, x.i, x.f, $5, $6, now() from unnest($2::date[], $3::int[], $4::int[]) as x(d, i, f)`,
    [militarId, faixas.map((u) => u.data), faixas.map((u) => u.inicio), faixas.map((u) => u.fim), origem, usuarioId],
  );
}

/** Quem lançou o mês e quando. `pelo_militar` vira verdadeiro quando o militar marca e nunca volta a falso. */
async function anotarLancamento(tx: Consulta, militarId: string, mes: string, usuarioId: string, peloMilitar: boolean): Promise<void> {
  await tx.query(
    `insert into voluntariado_lancamento (militar_id, mes, lancado_por, pelo_militar) values ($1, $2::date, $3, $4)
       on conflict (militar_id, mes) do update set lancado_por = excluded.lancado_por, lancado_em = now(), pelo_militar = voluntariado_lancamento.pelo_militar or excluded.pelo_militar`,
    [militarId, mesParaData(mes), usuarioId, peloMilitar],
  );
}

/**
 * A frase que recusa a mudança por causa de um serviço, ou null se pode. No horário de um serviço que não considera o voluntariado não entra marca nova (a que já estava pode ficar ou sair); no de um
 * que considera, a marca não muda. `proprio`: quem grava é o próprio militar.
 */
export async function recusaPeloServico(tx: Consulta, militarId: string, mes: string, dias: DiaDoVoluntariado[], proprio: boolean): Promise<string | null> {
  const servicos = await servicosDoMilitarNoMes(tx, militarId, mes);
  const atuais = await faixasDoMes(tx, militarId, mes);
  for (const dia of [...dias].sort((a, b) => a.data.localeCompare(b.data))) {
    const antes = unidas(atuais.filter((f) => f.data === dia.data));
    const depois = unidas(dia.faixas);
    for (const s of servicos.filter((x) => x.data === dia.data)) {
      const [de, ate] = [minutosDoDia(s.inicio), minutosDoDia(s.fim)];
      const noHorario = (lista: Faixa[]) => lista.map((f) => ({ inicio: Math.max(f.inicio, de), fim: Math.min(f.fim, ate) })).filter((f) => f.fim > f.inicio);
      const [havia, fica] = [noHorario(antes), noHorario(depois)];
      const entra = subtrairFaixas(fica, havia).length > 0;
      const muda = s.consideraVoluntariado ? entra || subtrairFaixas(havia, fica).length > 0 : entra;
      if (!muda) continue;
      if (!proprio) return `Escalado em ${s.rotulo}: tire o serviço antes.`;
      return s.consideraVoluntariado ? `Você está escalado em ${s.rotulo}: a marca fica enquanto o serviço existir.` : `Você já está escalado: ${s.rotulo}. Este horário não se marca.`;
    }
  }
  return null;
}

/**
 * Grava só os dias dados (6.186). De cada dia fica o que já era de alguém e continua nas faixas novas, com quem marcou e quando (6.262); o que as faixas novas trazem a mais entra unido, de quem grava (origem
 * `militar` se é ele, senão `manual`). O dia que não mudou não se toca. Anota quem lançou o mês. Quando não é o próprio militar, cada dia que mudou de verdade vai para o registro.
 * As recusas (janela, serviço) são de quem chama.
 */
export async function alterarDias(tx: Consulta, militarId: string, mes: string, dias: DiaDoVoluntariado[], usuarioId: string, peloMilitar: boolean): Promise<void> {
  await travarMes(tx, militarId, mes);
  const antes = await faixasDoMes(tx, militarId, mes);
  const linhas = await linhasDosDias(tx, militarId, dias.map((d) => d.data));
  const planos = dias.map((d) => ({ data: d.data, ...planejarDia(linhas.filter((l) => l.data === d.data), unidas(d.faixas)) }));
  const tirar = planos.flatMap((p) => p.tirar);
  if (tirar.length) await tx.query('delete from disponibilidade where id = any($1::uuid[])', [tirar]);
  await regravarPedacos(tx, militarId, planos.flatMap((p) => p.regravar));
  await inserirFaixas(tx, militarId, planos.flatMap((p) => p.entra.map((f) => ({ data: p.data, ...f }))), peloMilitar ? 'militar' : 'manual', usuarioId);
  await anotarLancamento(tx, militarId, mes, usuarioId, peloMilitar);
  if (peloMilitar) return;
  const depois = await faixasDoMes(tx, militarId, mes);
  const unidadeId = (await unidadeDoMilitarNoMes(tx, militarId, mes))!;
  for (const { data } of dias) {
    const [doAntes, doDepois] = [antes.filter((f) => f.data === data), depois.filter((f) => f.data === data)];
    if (!mesmasFaixas(doAntes, doDepois)) await registrar(tx, { usuarioId, unidadeId, tipo: 'voluntariado_corrigido', militarId, mes, data, antes: doAntes, depois: doDepois });
  }
}
