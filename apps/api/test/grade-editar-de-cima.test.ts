// 6.111 (item 119): de cima também edita. Cenário fictício, dezembro de 2026: a DivOp do 2º GB com a 3ª SB e a 4ª SB debaixo; o ERICK é da 3ª SB, que tem o Pronto e a escala dela; a DivOp tem a Operação.
import type { GradeDoMes, MapaDoLote, PainelDoDia } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
let divOp: string;
let sb3: string;
let sb4: string;
let gestorDivOp: Pessoa;
let auxiliar4: Pessoa;
let erick: string;
const servico: Record<string, { id: string; a: string }> = {};
const escala: Record<string, string> = {};

const painel = async (quem: Pessoa, unidade: string, n: number, consulta = '') => {
  const r = await quem.pedir('GET', `/api/unidades/${unidade}/grade/${MES}/militares/${erick}/dias/${dia(n)}${consulta}`);
  return { status: r.status, corpo: (await r.json()) as PainelDoDia };
};
const escalar = (quem: Pessoa, n: number, unidade = sb3) =>
  quem.pedir('POST', `/api/escalas/${escala.sb3}/alocacoes?unidade=${unidade}`, { militarId: erick, data: dia(n), turnoId: servico.pronto!.a, guarnicaoId: null, funcaoId: null });
const alocacaoDe = async (n: number) =>
  (await api.banco.query<{ id: string; unidade_id: string; escala_id: string }>('select id, unidade_id, escala_id from alocacao where militar_id = $1 and data = $2::date', [erick, dia(n)])).rows;
const blocosDaGrade = async (unidade: string, consulta: string, n: number) => {
  const g = (await (await gestorDivOp.pedir('GET', `/api/unidades/${unidade}/grade/${MES}${consulta}`)).json()) as GradeDoMes;
  return (g.grupos.flatMap((x) => x.linhas).find((l) => l.militarId === erick)!.dias[dia(n)] ?? []).map((b) => `${b.alocacaoId} ${b.servico.nome} ${b.letra}${b.deOutraUnidade ? ' (outra)' : ''}`);
};

beforeAll(async () => {
  api = await montarApi();
  divOp = (await divisoesDoGb(api)).divOp;
  sb3 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '3ª SB', nome: '3ª SB de teste', mae_id: divOp, desde: '2026-11-01' });
  sb4 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '4ª SB', nome: '4ª SB de teste', mae_id: divOp, desde: '2026-11-01' });
  gestorDivOp = await entrarComo(api, { matricula: '101401-1', nome: 'GDIVOP', nivel: { papel: 'gestor', unidadeId: divOp } });
  auxiliar4 = await entrarComo(api, { matricula: '101402-2', nome: 'AUXQUATRO', nivel: { papel: 'escalante', unidadeId: sb4 } });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  erick = await inserir(api.banco, 'militar', { matricula: '101403-3', posto_grad_id: sd, nome_guerra: 'ERICK', antiguidade: 1 });
  await inserir(api.banco, 'rastreio', { militar_id: erick, unidade_id: sb3, equipe_id: await equipePadrao(api.banco, 'Alfa'), jornada: 'pronto', desde: '2026-11-01' });
  const novo = async (chave: string, unidade: string, nome: string, tipo: string) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
    servico[chave] = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }) };
    const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Escala ${nome}` });
    expect(r.status).toBe(201);
    escala[chave === 'pronto' ? 'sb3' : 'divOp'] = (await r.json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[chave === 'pronto' ? 'sb3' : 'divOp']}/servicos`, { servicoIds: [id] })).status).toBe(200);
  };
  await novo('pronto', sb3, 'Pronto', 'ordinario');
  await novo('operacao', divOp, 'Operação', 'ordinario');
  await inserir(api.banco, 'vinculo_externo', { militar_id: erick, unidade_id: divOp, desde: '2026-12-01' });
  await inserir(api.banco, 'alocacao', { militar_id: erick, escala_id: escala.divOp, servico_id: servico.operacao!.id, turno_id: servico.operacao!.a, data: dia(15), origem: 'manual' });
});
afterAll(async () => {
  await api.fechar();
});

describe('de cima também edita', () => {
  it('o gestor da DivOp vê no painel do dia o Pronto da 3ª SB e escala nela: a alocação é da 3ª SB e aparece igual na Grade da seção e na de cima (Review Focus 1)', async () => {
    const p = await painel(gestorDivOp, sb3, 3, `?daGrade=${divOp}`);
    expect(p.status).toBe(200);
    expect(p.corpo.semLancar).toBeNull();
    expect(p.corpo.opcoes.some((o) => o.escalaId === escala.sb3 && o.servicos.some((s) => s.nome === 'Pronto'))).toBe(true);
    expect((await escalar(gestorDivOp, 3)).status).toBe(201);
    const [a] = await alocacaoDe(3);
    expect(a).toMatchObject({ unidade_id: sb3, escala_id: escala.sb3 });
    expect(await blocosDaGrade(sb3, '', 3)).toEqual([`${a!.id} Pronto A`]);
    expect(await blocosDaGrade(divOp, '?abaixo=1', 3)).toEqual([`${a!.id} Pronto A`]);
  });

  it('quem tem nível só na 4ª SB não escala nem remove quem é da 3ª SB (Review Focus 2)', async () => {
    expect((await escalar(auxiliar4, 8)).status).toBe(403);
    expect(await alocacaoDe(8)).toEqual([]);
    const [a] = await alocacaoDe(3);
    expect((await auxiliar4.pedir('DELETE', `/api/alocacoes/${a!.id}`)).status).toBe(403);
    expect(await alocacaoDe(3)).toHaveLength(1);
  });

  it('o lote de cima escala a linha de baixo na unidade dela', async () => {
    const mapa = (await (await gestorDivOp.pedir('GET', `/api/escalas/${escala.sb3}/mes/${MES}/lote?unidade=${sb3}&turnoId=${servico.pronto!.a}`)).json()) as MapaDoLote;
    expect(mapa.celulas.find((x) => x.militarId === erick && x.data === dia(9))).toMatchObject({ motivo: null });
    expect((await escalar(gestorDivOp, 9)).status).toBe(201);
    expect((await alocacaoDe(9))[0]).toMatchObject({ unidade_id: sb3 });
  });

  it('o painel aberto da Grade de cima trata o serviço da unidade da Grade como serviço daqui, com a escala; sem dizer de que Grade vem, como outra unidade', async () => {
    const daqui = (await painel(gestorDivOp, sb3, 15, `?daGrade=${divOp}`)).corpo.servicos[0]!;
    expect(daqui.deOutraUnidade).toBeUndefined();
    expect(daqui).toMatchObject({ escalaId: escala.divOp, escala: 'Escala Operação' });
    const semDizer = (await painel(gestorDivOp, sb3, 15)).corpo.servicos[0]!;
    expect(semDizer).toMatchObject({ escalaId: null, deOutraUnidade: { unidadeSigla: 'DivOp' } });
  });

  it('a Grade dita no pedido só vale se está acima da unidade e a pessoa tem nível nela', async () => {
    // a 4ª SB não está acima da 3ª SB
    expect((await painel(gestorDivOp, sb3, 15, `?daGrade=${sb4}`)).corpo.servicos[0]!.deOutraUnidade).toBeDefined();
    // quem não tem nível na DivOp não ganha o serviço dela aberto
    const p = await painel(auxiliar4, sb3, 15, `?daGrade=${divOp}`);
    if (p.status === 200) expect(p.corpo.servicos[0]!.deOutraUnidade).toBeDefined();
    expect((await painel(gestorDivOp, sb3, 15, '?daGrade=nada')).status).toBe(200);
  });
});
