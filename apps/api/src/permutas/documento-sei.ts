// O documento da permuta para colar no SEI (6.327), desde o registro (aguardando a aprovação) ou autorizada: o HTML formatado e o texto puro, do título à linha do cargo de quem autorizou. Os textos fixos e as
// regras de nome e de data estão em `texto-do-sei.ts`; aqui ficam a leitura do cadastro e o juntar das 24 h do Pronto: duas permutas com os mesmos dois militares, o mesmo serviço e os turnos colados dos
// dois lados saem num documento só. O registro não muda (continua uma permuta por turno); quem chama confere o acesso e a situação.
import type { DocumentoParaOSei } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { enderecoEmVigor } from '../cadastros/endereco-da-unidade.ts';
import { unidadesDoCabecalhoCom } from '../documentos/textos.ts';
import { htmlDoSei, textoDoSei, type AssinanteDoSei, type DadosDoSei, type MilitarNoSei } from './texto-do-sei.ts';

/** Um lado de uma permuta: o militar que deixa o turno, no serviço e no dia. */
export type LinhaDoLado = { permutaId: string; militarId: string; servicoId: string; data: string; inicio: string; fim: string };

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const dias = (data: string) => Math.round(Date.parse(`${data}T00:00:00Z`) / 86_400_000);
/** O turno numa linha do tempo (em minutos desde um dia qualquer): o começo no dia dele e o fim, que pode virar o dia (ou terminar à meia-noite). */
function intervalo(l: { data: string; inicio: string; fim: string }): [number, number] {
  const inicio = dias(l.data) * 1440 + minutos(l.inicio);
  const duracao = ((((minutos(l.fim) - minutos(l.inicio)) % 1440) + 1440) % 1440) || 1440;
  return [inicio, inicio + duracao];
}

/**
 * A permuta que forma as 24 h com a pedida, ou nula (Review Focus 1 e 2). Entram as permutas das `linhas` (o chamador já filtrou: aguardando aprovação ou autorizada, vigentes, da unidade da pedida) com
 * os mesmos dois militares; duas formam as 24 h se, nos dois lados, o serviço é o mesmo e o turno de uma termina na hora em que o da outra começa. Com mais de duas assim, as permutas se juntam duas a duas pela
 * ordem dos turnos (a 1ª com a 2ª, a 3ª com a 4ª…), para que a pergunta por qualquer uma dê a mesma dupla.
 */
export function parceiraDas24h(pedida: string, linhas: LinhaDoLado[]): string | null {
  const porPermuta = new Map<string, LinhaDoLado[]>();
  for (const l of linhas) porPermuta.set(l.permutaId, [...(porPermuta.get(l.permutaId) ?? []), l]);
  const minha = porPermuta.get(pedida);
  const militares = new Set(minha?.map((l) => l.militarId));
  if (!minha || minha.length !== 2 || militares.size !== 2) return null;
  const familia = [...porPermuta.entries()].filter(([, itens]) => itens.length === 2 && itens.every((i) => militares.has(i.militarId)) && new Set(itens.map((i) => i.militarId)).size === 2);
  const comeco = (itens: LinhaDoLado[]) => Math.min(...itens.map((i) => intervalo(i)[0]));
  familia.sort(([ida, a], [idb, b]) => comeco(a) - comeco(b) || ida.localeCompare(idb));
  const coladas = (p: LinhaDoLado[], q: LinhaDoLado[]) =>
    [...militares].every((m) => {
      const [i, j] = [p.find((l) => l.militarId === m)!, q.find((l) => l.militarId === m)!];
      if (i.servicoId !== j.servicoId) return false;
      const [[inicioI, fimI], [inicioJ, fimJ]] = [intervalo(i), intervalo(j)];
      return fimI === inicioJ || fimJ === inicioI;
    });
  for (let k = 0; k < familia.length; ) {
    const [id, itens] = familia[k]!;
    const proxima = familia[k + 1];
    if (proxima && coladas(itens, proxima[1])) {
      if (id === pedida) return proxima[0];
      if (proxima[0] === pedida) return id;
      k += 2;
    } else k += 1;
  }
  return null;
}

/**
 * A outra permuta que forma as 24 h com esta (a lida pela rota do documento e por `mudarNumeroSei`), ou nula. Só entram as aguardando aprovação ou autorizadas, da mesma unidade, com os mesmos militares, e
 * que ainda estão ligadas às duas alocações: se a escala é refeita e o serviço sai da Grade, a permuta fica sem a alocação (`alocacao_id` nulo) mas segue "aguardando", e não pode disputar o par com
 * a permuta que a substituiu. A permuta pedida nessa situação sai sozinha.
 */
export async function juntadaDe(c: Consulta, permutaId: string): Promise<string | null> {
  const { rows } = await c.query<{ permuta_id: string; militar_id: string; servico_id: string; data: string; inicio: string; fim: string }>(
    `select p.id as permuta_id, i.militar_original_id as militar_id, i.servico_id, to_char(i.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
       from permuta p join permuta_item i on i.permuta_id = p.id join turno t on t.id = i.turno_id
      where p.situacao in ('aguardando_aprovacao', 'autorizada') and i.vigente
        and p.unidade_id = (select unidade_id from permuta where id = $1)
        and not exists (select 1 from permuta_item x where x.permuta_id = p.id and x.alocacao_id is null)
        and p.id in (select permuta_id from permuta_item where militar_original_id in (select militar_original_id from permuta_item where permuta_id = $1))`,
    [permutaId],
  );
  return parceiraDas24h(permutaId, rows.map((r) => ({ permutaId: r.permuta_id, militarId: r.militar_id, servicoId: r.servico_id, data: r.data, inicio: r.inicio, fim: r.fim })));
}

type LinhaDoDocumento = {
  permuta_id: string; numero: number; ano: number; motivo: string; unidade_id: string; situacao: string; numero_sei: string | null; decidida_por: string | null; decidida_em: number | null;
  militar_id: string; servico_id: string; servico: string; data: string; inicio: string; fim: string; matricula: string; nome_guerra: string; nome_completo: string | null; posto: string;
};

/**
 * O documento da permuta (e da que forma as 24 h com ela). A permuta precisa existir; o endereço e quem autorizou podem faltar (o documento sai com o que há): antes da autorização, ou se alguma das
 * permutas juntadas ainda espera, o documento sai sem o nome e sem o cargo, e o gestor completa no SEI (`assinado` diz qual dos dois saiu). Quem assina é quem autorizou (com duas, quem completou a
 * autorização, a decisão mais recente); o cargo é "Comandante da" e as siglas ("do" quando a unidade é um grupamento), sem a função cadastrada.
 */
export async function documentoParaOSei(c: Consulta, permutaId: string, hoje: string): Promise<DocumentoParaOSei> {
  const outra = await juntadaDe(c, permutaId);
  const { rows } = await c.query<LinhaDoDocumento>(
    `select p.id as permuta_id, p.numero, p.ano, p.motivo, p.unidade_id, p.situacao, p.numero_sei, p.decidida_por, extract(epoch from p.decidida_em)::float8 as decidida_em,
            i.militar_original_id as militar_id, i.servico_id, s.nome as servico, to_char(i.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim,
            mo.matricula, mo.nome_guerra, mo.nome_completo, po.sigla as posto
       from permuta p join permuta_item i on i.permuta_id = p.id join turno t on t.id = i.turno_id join servico s on s.id = i.servico_id
       join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
      where p.id = any($1::uuid[]) order by i.data, t.inicio, i.id`,
    [outra ? [permutaId, outra] : [permutaId]],
  );
  const comeco = (l: LinhaDoDocumento) => intervalo(l)[0];
  // as permutas na ordem dos turnos; os dois lados (um por militar) pelo turno mais cedo de cada um
  const inicioDaPermuta = new Map<string, number>();
  for (const r of rows) inicioDaPermuta.set(r.permuta_id, Math.min(inicioDaPermuta.get(r.permuta_id) ?? Infinity, comeco(r)));
  const permutas = [...new Map(rows.map((r) => [r.permuta_id, r])).values()].sort((a, b) => inicioDaPermuta.get(a.permuta_id)! - inicioDaPermuta.get(b.permuta_id)! || a.permuta_id.localeCompare(b.permuta_id));
  const lados = [...new Set(rows.map((r) => r.militar_id))]
    .map((m) => rows.filter((r) => r.militar_id === m).sort((a, b) => comeco(a) - comeco(b)))
    .sort((a, b) => comeco(a[0]!) - comeco(b[0]!) || a[0]!.militar_id.localeCompare(b[0]!.militar_id));
  const [primeiro, segundo] = [lados[0]![0]!, lados[1]![0]!];
  const doMilitar = (l: LinhaDoDocumento, assume: string): MilitarNoSei => ({ posto: l.posto, matricula: l.matricula, nomeCompleto: l.nome_completo, nomeGuerra: l.nome_guerra, assume });
  const unidadeId = permutas[0]!.unidade_id;
  const endereco = (await enderecoEmVigor(c, unidadeId)).endereco;

  let assinante: AssinanteDoSei | null = null;
  if (permutas.every((p) => p.situacao === 'autorizada')) {
    const quem = permutas.filter((p) => p.decidida_por).sort((a, b) => (b.decidida_em ?? 0) - (a.decidida_em ?? 0))[0];
    const militar = quem
      ? (
          await c.query<{ nome_completo: string | null; nome_guerra: string; posto: string }>(
            `select m.nome_completo, m.nome_guerra, po.sigla as posto
               from usuario u join militar m on m.id = u.militar_id join posto_grad po on po.id = m.posto_grad_id
              where u.id = $1`,
            [quem.decidida_por],
          )
        ).rows[0]
      : undefined;
    if (militar) {
      const cadeia = (await c.query<{ nome: string; aparece: boolean; grupamento: boolean }>("select a.sigla as nome, coalesce(t.aparece_na_lotacao, true) as aparece, a.tipo = 'grupamento' as grupamento from unidade u join unidade a on a.caminho @> u.caminho left join tipo_unidade t on t.codigo = a.tipo where u.id = $1 order by nlevel(a.caminho)", [unidadeId])).rows;
      // a unidade da permuta primeiro, e a de cima depois ("1ª SB / 2º GB")
      assinante = { nome: militar.nome_completo, nomeGuerra: militar.nome_guerra, posto: militar.posto, unidades: unidadesDoCabecalhoCom(cadeia).map((u) => ({ sigla: u.nome, grupamento: u.grupamento })).reverse() };
    }
  }

  const dados: DadosDoSei = {
    servico1: { data: primeiro.data, nome: primeiro.servico },
    servico2: { data: segundo.data, nome: segundo.servico },
    motivo: permutas[0]!.motivo,
    militares: [doMilitar(primeiro, segundo.data), doMilitar(segundo, primeiro.data)],
    cidade: endereco?.cidade ?? null,
    uf: endereco?.uf ?? null,
    hoje,
    assinante,
  };
  const pedida = permutas.find((p) => p.permuta_id === permutaId)!;
  return {
    html: htmlDoSei(dados),
    texto: textoDoSei(dados),
    permutas: permutas.map((p) => ({ id: p.permuta_id, numero: `${p.numero}/${p.ano}` })),
    numeroSei: pedida.numero_sei ?? permutas.find((p) => p.numero_sei)?.numero_sei ?? null,
    assinado: assinante !== null,
    autorizada: permutas.every((p) => p.situacao === 'autorizada'),
  };
}
