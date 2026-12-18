import type { GradeDoMes, LinhaDaGrade, LinhasDaGrade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.251: depois de lançar, a Grade que está na tela relê só as linhas de quem mudou (`GET /grade/:mes/linhas?militares=`), em vez do mês inteiro. A regra é uma só: as linhas que a rota nova devolve
// são IGUAIS às mesmas linhas da Grade inteira (`GET /grade/:mes`) depois do lançamento, e cada cenário abaixo compara as duas (`confere`).
//
// O INVENTÁRIO do que um lançamento muda, dentro e fora da linha do militar (lido em `montarGradeDoMes`), e onde cada item está provado:
//   - os dias da linha (os serviços do mês, com a marca da permuta e o serviço de outra unidade) ......... "escalar, remover e desfazer", "a permuta"
//   - os choques e os pares de choque (do motor, entre os serviços do militar em qualquer unidade) ...... "os choques e o resolverChoque"
//   - as horas tiradas, os PJES e as Diárias do mês (somam os serviços do militar) ..................... "escalar, remover e desfazer"
//   - a cota de saldo da linha do Adm (os Saldos do próprio militar) .................................... "a cota de saldo do Adm"
//   - as travas do Remover (6.206, `marcarTravasDoRemover`: a rota as põe, como a Grade inteira) ......... "as travas do Remover"
//   - os externos das unidades de baixo (6.121): a linha do externo e o serviço dela como daqui ......... "os externos de baixo"
//   - a linha que aparece ou some no mês (o primeiro serviço de um externo, o último removido) ........... "a linha que aparece ou some"
//   - o militar com mais de um período no mês: uma linha por período, todas na resposta ................... "mais de um período no mês"
//   - o grupo da busca (6.239/6.250): fica fora; a rota nunca o devolve ................................... "quem não está na Grade"
//   - os máximos do cabeçalho (as barras de PJES e Diária) e as marcas de nota: não vêm da rota; o site
//     os calcula das linhas que tem e lê as marcas pela rota delas (`/notas/marcas`), que um lançamento não muda.
// Cenário fictício, dezembro de 2026: DivOp > 8ª SB e 9ª SB; a DA (fora da DivOp) é de onde vêm os externos. Matrículas 109xxx-x.
fixarHoje('2026-12-17');
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;

let api: ApiDeTeste;
const unidade: Record<string, string> = {};
const militar: Record<string, string> = {};
const servico: Record<string, { id: string; turno: string }> = {};
const escala: Record<string, string> = {};
let sd: string;

async function novaSecao(sigla: string, mae: string) {
  unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: mae, desde: '2026-11-01' });
  const s = await inserir(api.banco, 'servico', { unidade_id: unidade[sigla], nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico[`Pronto ${sigla}`] = { id: s, turno: await inserir(api.banco, 'turno', { servico_id: s, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade[sigla]}/escalas`, { nome: `Escala ${sigla}` });
  expect(r.status).toBe(201);
  escala[sigla] = (await r.json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[sigla]}/servicos`, { servicoIds: [s] })).status).toBe(200);
}
async function novoServico(nome: string, u: string, tipo: 'ordinario' | 'pjes' | 'diaria', inicio: string, fim: string) {
  const s = await inserir(api.banco, 'servico', { unidade_id: unidade[u], nome, tipo, cor: '#2F8F5B', sem_escala: true });
  servico[nome] = { id: s, turno: await inserir(api.banco, 'turno', { servico_id: s, letra: 'A', inicio, fim }) };
}
let seq = 0;
async function criar(nome: string, periodos: { u: string; desde: string; ate?: string | null; jornada?: 'pronto' | 'adm'; equipe?: string | null }[]) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `${String(109000 + seq)}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq });
  for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade[p.u], jornada: p.jornada ?? 'pronto', equipe_id: p.equipe ?? null, desde: p.desde, ate: p.ate ?? null });
}
/** Uma alocação da escala da unidade (o Pronto). */
const escalar = (nome: string, u: string, n: number) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[u], unidade_id: unidade[u], servico_id: servico[`Pronto ${u}`]!.id, turno_id: servico[`Pronto ${u}`]!.turno, data: dia(n), origem: 'manual' });
/** Um serviço sem escala (o Saldo, o Reforço, o JES): vale como o lançado pela pré-escala. */
const lancar = (nome: string, u: string, quem: string, n: number) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[quem], escala_id: null, unidade_id: unidade[u], servico_id: servico[nome]!.id, turno_id: servico[nome]!.turno, data: dia(n), origem: 'pre_escala' });
const apagar = (id: string) => api.banco.query('delete from alocacao where id = $1', [id]);

const ler = async <T>(caminho: string): Promise<T> => {
  const r = await api.pedir('admin', 'GET', caminho);
  expect(r.status, caminho).toBe(200);
  return (await r.json()) as T;
};
const gradeInteira = (u: string, consulta: string) => ler<GradeDoMes>(`/api/unidades/${unidade[u]}/grade/${MES}${consulta}`);
const linhasDaRota = (nomes: string[], u: string, consulta: string) => ler<LinhasDaGrade>(`/api/unidades/${unidade[u]}/grade/${MES}/linhas?militares=${nomes.map((n) => militar[n]).join(',')}${consulta ? `&${consulta}` : ''}`);

/**
 * A regra da 6.251: as linhas da rota nova, no mesmo agrupamento e na mesma ordem, são as mesmas da Grade inteira para esses militares (e só elas). Devolve o que a rota respondeu.
 * `consulta`: o que a Grade aberta manda (`abaixo=1&agrupar=unidade`, ou nada, a Grade só da unidade).
 */
async function confere(nomes: string[], { u = 'DivOp', consulta = 'abaixo=1&agrupar=unidade' }: { u?: string; consulta?: string } = {}): Promise<LinhasDaGrade> {
  const rota = await linhasDaRota(nomes, u, consulta);
  const inteira = await gradeInteira(u, consulta ? `?${consulta}` : '');
  const ids = new Set(nomes.map((n) => militar[n]));
  const esperado = inteira.grupos.map((g) => ({ chave: g.chave, linhas: g.linhas.filter((l) => ids.has(l.militarId)) })).filter((g) => g.linhas.length);
  expect(rota.grupos).toEqual(esperado);
  return rota;
}
const linhaDe = (r: LinhasDaGrade, nome: string): LinhaDaGrade[] => r.grupos.flatMap((g) => g.linhas).filter((l) => l.militarId === militar[nome]);
const blocos = (l: LinhaDaGrade, n: number) => (l.dias[dia(n)] ?? []).map((b) => `${b.servico.nome} ${b.letra}`);

beforeAll(async () => {
  api = await montarApi();
  const { da, divOp } = await divisoesDoGb(api);
  Object.assign(unidade, { DA: da, DivOp: divOp });
  for (const sigla of ['8ª SB', '9ª SB']) await novaSecao(sigla, divOp);
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  await novoServico('Saldo', '8ª SB', 'ordinario', '08:00', '16:00');
  await novoServico('Reforço', '8ª SB', 'ordinario', '10:00', '22:00');
  await novoServico('JES', '8ª SB', 'pjes', '08:00', '12:00');
  const alfa = await equipePadrao(api.banco, 'Alfa');
  await criar('AALFA', [{ u: '8ª SB', desde: '2026-11-01', equipe: alfa }]);
  await criar('BALFA', [{ u: '8ª SB', desde: '2026-11-01', equipe: alfa }]);
  await criar('CADM', [{ u: '8ª SB', desde: '2026-11-01', jornada: 'adm' }]);
  await criar('DCHOQUE', [{ u: '8ª SB', desde: '2026-11-01', equipe: alfa }]);
  // dois períodos no mês, em unidades diferentes: duas linhas, cada uma com os dias do seu período
  await criar('EDUPLO', [{ u: '8ª SB', desde: '2026-11-01', ate: dia(9), equipe: alfa }, { u: '9ª SB', desde: dia(10), equipe: alfa }]);
  // externos da DA: um trazido pela 8ª SB (a linha já existe), um sem nada (a linha nasce com o primeiro serviço) e um sem ligação nenhuma
  await criar('FEXTERNO', [{ u: 'DA', desde: '2026-11-01' }]);
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.FEXTERNO, unidade_id: unidade['8ª SB'], desde: dia(1), ate: null });
  await criar('GNOVO', [{ u: 'DA', desde: '2026-11-01' }]);
  await criar('HLONGE', [{ u: 'DA', desde: '2026-11-01' }]);
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('as linhas da Grade relidas: as mesmas da Grade inteira depois do lançamento (6.251)', () => {
  it('escalar, remover e desfazer: os dias, as horas tiradas e os PJES acompanham', async () => {
    const antes = await confere(['AALFA']);
    expect(linhaDe(antes, 'AALFA')[0]!.dias).toEqual({});

    const pronto = await escalar('AALFA', '8ª SB', 3);
    const jes = await lancar('JES', '8ª SB', 'AALFA', 4);
    const depois = linhaDe(await confere(['AALFA']), 'AALFA')[0]!;
    expect(blocos(depois, 3)).toEqual(['Pronto A']);
    expect(depois).toMatchObject({ pjes: 1, horasTiradas: 4 * 60 });

    // remover o JES: a linha volta a não ter PJES
    await apagar(jes);
    expect(linhaDe(await confere(['AALFA']), 'AALFA')[0]).toMatchObject({ pjes: 0, horasTiradas: 0 });

    // desfazer a remoção: o serviço volta com outro id e a linha o mostra
    const devolvido = await lancar('JES', '8ª SB', 'AALFA', 4);
    expect(devolvido).not.toBe(jes);
    expect(linhaDe(await confere(['AALFA']), 'AALFA')[0]).toMatchObject({ pjes: 1 });
    await apagar(pronto);
    await apagar(devolvido);
    await confere(['AALFA']);
  });

  it('a permuta: as duas linhas mudam juntas, com a marca nos dois serviços', async () => {
    const a = await escalar('AALFA', '8ª SB', 12);
    const b = await escalar('BALFA', '8ª SB', 13);
    // a permuta troca os dois: o de AALFA passa a BALFA e o de BALFA a AALFA, com os dois itens da permuta autorizada
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a, militar.BALFA]);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [b, militar.AALFA]);
    await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { mes: `${MES}-01`, unidade_id: unidade['8ª SB'], numero: 251, ano: 2026, motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      const item = (alocacao: string, original: string, novo: string, n: number) =>
        inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: alocacao, militar_original_id: militar[original], militar_novo_id: militar[novo], data: dia(n), servico_id: servico['Pronto 8ª SB']!.id, turno_id: servico['Pronto 8ª SB']!.turno });
      await item(a, 'AALFA', 'BALFA', 12);
      await item(b, 'BALFA', 'AALFA', 13);
    });
    const rota = await confere(['AALFA', 'BALFA']);
    expect(linhaDe(rota, 'AALFA')[0]!.dias[dia(13)]![0]!.permuta).toMatchObject({ numero: '251/2026' });
    expect(linhaDe(rota, 'BALFA')[0]!.dias[dia(12)]![0]!.permuta).toMatchObject({ numero: '251/2026' });
    // o militar de fora da permuta não é lido: só as linhas pedidas vêm
    expect(rota.grupos.flatMap((g) => g.linhas).map((l) => l.nomeGuerra).sort()).toEqual(['AALFA', 'BALFA']);
  });

  it('os choques e o resolverChoque: o par de choque sai e entra com o serviço, e "tirar de lá e escalar aqui" troca as duas linhas', async () => {
    const pronto = await escalar('DCHOQUE', '8ª SB', 20);
    const reforco = await lancar('Reforço', '8ª SB', 'DCHOQUE', 20);
    const com = linhaDe(await confere(['DCHOQUE']), 'DCHOQUE')[0]!;
    expect(com.choques).toEqual([dia(20)]);
    expect(com.paresDeChoque).toEqual([{ de: dia(20), ate: dia(20) }]);
    // resolverChoque: o Reforço sai (tirado de lá) e o militar é escalado em outro dia; BALFA recebe o serviço que o DCHOQUE deixou
    await apagar(reforco);
    const outro = await escalar('BALFA', '8ª SB', 21);
    const rota = await confere(['DCHOQUE', 'BALFA']);
    expect(linhaDe(rota, 'DCHOQUE')[0]).toMatchObject({ choques: [], paresDeChoque: [] });
    expect(blocos(linhaDe(rota, 'BALFA')[0]!, 21)).toEqual(['Pronto A']);
    await apagar(pronto);
    await apagar(outro);
  });

  it('a cota de saldo do Adm: os Saldos do mês aparecem na linha dele', async () => {
    const zero = linhaDe(await confere(['CADM']), 'CADM')[0]!;
    expect(zero).toMatchObject({ jornada: 'adm', saldos: { feitos: 0 } });
    await lancar('Saldo', '8ª SB', 'CADM', 14);
    await lancar('Saldo', '8ª SB', 'CADM', 15);
    expect(linhaDe(await confere(['CADM']), 'CADM')[0]).toMatchObject({ saldos: { feitos: 2 } });
  });

  it('as travas do Remover: o turno que já começou vem travado, o de amanhã não, como na Grade inteira', async () => {
    // a escala do mês tem estado (o Remover só trava serviço de escala com estado), e o dia 10 já passou (hoje é 17/12)
    await inserir(api.banco, 'escala_estado', { escala_id: escala['8ª SB'], unidade_id: unidade['8ª SB'], mes: `${MES}-01`, estado: 'previa' });
    await escalar('BALFA', '8ª SB', 10);
    await escalar('BALFA', '8ª SB', 25);
    const linha = linhaDe(await confere(['BALFA']), 'BALFA')[0]!;
    expect(linha.dias[dia(10)]![0]!.travaNoLote).toEqual(expect.any(String));
    expect(linha.dias[dia(25)]![0]!.travaNoLote).toBeUndefined();
  });

  it('os externos de baixo: a linha do externo trazido pela 8ª SB, com o serviço dela como daqui', async () => {
    const sem = linhaDe(await confere(['FEXTERNO']), 'FEXTERNO')[0]!;
    expect(sem).toMatchObject({ externo: true, unidadeSigla: '8ª SB', dias: {} });
    await escalar('FEXTERNO', '8ª SB', 6);
    const com = await confere(['FEXTERNO']);
    expect(blocos(linhaDe(com, 'FEXTERNO')[0]!, 6)).toEqual(['Pronto A']);
    expect(com.grupos.map((g) => g.chave)).toEqual([`unidade:${unidade['8ª SB']}`]);
  });

  it('mais de um período no mês: as duas linhas do militar vêm, cada uma com os dias do seu período', async () => {
    await escalar('EDUPLO', '8ª SB', 5);
    await escalar('EDUPLO', '9ª SB', 12);
    const rota = await confere(['EDUPLO']);
    const linhas = linhaDe(rota, 'EDUPLO');
    expect(linhas).toHaveLength(2);
    expect(rota.grupos.map((g) => g.chave).sort()).toEqual([`unidade:${unidade['8ª SB']}`, `unidade:${unidade['9ª SB']}`].sort());
    expect(linhas.map((l) => Object.keys(l.dias))).toEqual(expect.arrayContaining([[dia(5)], [dia(12)]]));
  });

  it('a linha que aparece ou some no mês: o primeiro serviço de um externo faz a linha nascer, e o último removido a faz sumir', async () => {
    const antes = await confere(['GNOVO']);
    expect(antes.grupos).toEqual([]);
    const id = await escalar('GNOVO', '8ª SB', 8);
    const nasceu = await confere(['GNOVO']);
    expect(linhaDe(nasceu, 'GNOVO')).toHaveLength(1);
    expect(linhaDe(nasceu, 'GNOVO')[0]).toMatchObject({ externo: true, unidadeSigla: '8ª SB' });
    await apagar(id);
    expect((await confere(['GNOVO'])).grupos).toEqual([]);
  });

  it('quem não está na Grade não ganha linha, e o grupo da busca nunca vem', async () => {
    const rota = await confere(['HLONGE']);
    expect(rota).toEqual({ grupos: [] });
    const varios = await confere(['AALFA', 'HLONGE']);
    expect(varios.grupos.map((g) => g.chave)).not.toContain('busca');
  });

  it('agrupando por equipe, e a Grade só da unidade (sem as de baixo): as mesmas linhas da Grade inteira de cada uma', async () => {
    await confere(['AALFA', 'EDUPLO', 'FEXTERNO'], { consulta: 'abaixo=1&agrupar=equipe' });
    await confere(['AALFA', 'BALFA', 'CADM'], { u: '8ª SB', consulta: '' });
  });

  it('o pedido inválido é recusado: sem militares, id que não é id, mês errado e mais de 10', async () => {
    const base = `/api/unidades/${unidade['8ª SB']}/grade/${MES}/linhas`;
    expect((await api.pedir('admin', 'GET', base)).status).toBe(400);
    expect((await api.pedir('admin', 'GET', `${base}?militares=x`)).status).toBe(400);
    expect((await api.pedir('admin', 'GET', `/api/unidades/${unidade['8ª SB']}/grade/2026-13/linhas?militares=${militar.AALFA}`)).status).toBe(400);
    const onze = Array.from({ length: 11 }, (_, i) => `00000000-0000-4000-8000-0000000000${String(i + 10)}`).join(',');
    expect((await api.pedir('admin', 'GET', `${base}?militares=${onze}`)).status).toBe(400);
    expect((await api.pedir('admin', 'GET', `${base}?militares=${militar.AALFA}`)).status).toBe(200);
  });
});

describe('as linhas da Grade relidas: o tráfego cai de verdade (6.251)', () => {
  let outra: ApiDeTeste;
  beforeAll(async () => {
    outra = await montarApi();
    const secao = outra.ids.secao;
    const soldado = (await outra.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const s = await inserir(outra.banco, 'servico', { unidade_id: secao, nome: 'Expediente', tipo: 'ordinario', cor: '#2F8F5B' });
    const turno = await inserir(outra.banco, 'turno', { servico_id: s, letra: 'A', inicio: '08:00', fim: '20:00' });
    const equipe = await inserir(outra.banco, 'equipe', { unidade_id: secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
    // 200 militares lotados com serviço o mês inteiro (30 dias)
    await outra.banco.query(
      `insert into militar (matricula, posto_grad_id, nome_guerra, antiguidade)
       select lpad((110000 + i)::text, 6, '0') || '-' || (i % 10), $1::uuid, 'LEITURA' || lpad(i::text, 3, '0'), i from generate_series(1, 200) i`,
      [soldado],
    );
    await outra.banco.query(`insert into rastreio (militar_id, unidade_id, equipe_id, jornada, desde) select m.id, $1::uuid, $2::uuid, 'pronto', '2026-01-01' from militar m where m.nome_guerra like 'LEITURA%'`, [secao, equipe]);
    await outra.banco.query(
      `insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, origem)
       select m.id, null, $1::uuid, $2::uuid, $3::uuid, d::date, 'pre_escala' from militar m, generate_series('2026-12-01'::date, '2026-12-30'::date, '1 day') d where m.nome_guerra like 'LEITURA%'`,
      [secao, s, turno],
    );
  }, 120_000);
  afterAll(async () => {
    await outra.fechar();
  });

  it('com 200 militares e o mês cheio de alocações, reler uma linha lê menos de 10% do que a Grade inteira lê, e dá a mesma linha', async () => {
    const inteira = await noPedido(() => montarGradeDoMes(outra.banco, outra.ids.secao, MES));
    const todas = inteira.resultado.grupos.flatMap((g) => g.linhas);
    expect(todas).toHaveLength(200);
    const escolhido = todas[7]!;
    const uma = await noPedido(() => montarGradeDoMes(outra.banco, outra.ids.secao, MES, { soOsMilitares: [escolhido.militarId] }));
    expect(uma.resultado.grupos.flatMap((g) => g.linhas)).toEqual([escolhido]);
    const duas = await noPedido(() => montarGradeDoMes(outra.banco, outra.ids.secao, MES, { soOsMilitares: [escolhido.militarId, todas[8]!.militarId] }));
    expect(duas.resultado.grupos.flatMap((g) => g.linhas)).toEqual([escolhido, todas[8]!]);
    // 6.251, a medida neste cenário: a Grade inteira lê 14 consultas, 6.602 linhas e 1.288.129 bytes; reler uma linha, 12 consultas, 433 linhas e 49.951 bytes; reler duas (a permuta), 464 linhas e 56.173 bytes
    expect(uma.medida.linhas).toBeLessThanOrEqual(500);
    expect(uma.medida.bytesLidos).toBeLessThanOrEqual(65_000);
    expect(duas.medida.linhas).toBeLessThanOrEqual(550);
    expect(uma.medida.linhas).toBeLessThan(inteira.medida.linhas * 0.1);
    expect(duas.medida.linhas).toBeLessThan(inteira.medida.linhas * 0.1);
    expect(uma.medida.bytesLidos).toBeLessThan(inteira.medida.bytesLidos * 0.1);
  });
});
