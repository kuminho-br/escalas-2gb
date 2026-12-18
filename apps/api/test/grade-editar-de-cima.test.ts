// 6.111 (item 119): de cima também edita. Cenário fictício, dezembro de 2026: a DivOp do 2º GB com a 3ª SB e a 4ª SB debaixo; o ERICK é da 3ª SB, que tem o Pronto e a escala dela; a DivOp tem a Operação.
import { MSG_FORA_DO_VINCULO, type GradeDoMes, type MapaDoLote, type PainelDoDia } from 'contratos';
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

  // 6.234: o Pronto só é da equipe no dia dela; com o Pronto da Alfa gravado no dia 3, a Alfa trabalha nos dias 3, 7, 11, 15, 19…
  it('o lote de cima escala a linha de baixo na unidade dela', async () => {
    const mapa = (await (await gestorDivOp.pedir('GET', `/api/escalas/${escala.sb3}/mes/${MES}/lote?unidade=${sb3}&turnoId=${servico.pronto!.a}`)).json()) as MapaDoLote;
    expect(mapa.celulas.find((x) => x.militarId === erick && x.data === dia(7))).toMatchObject({ motivo: null });
    expect((await escalar(gestorDivOp, 7)).status).toBe(201);
    expect((await alocacaoDe(7))[0]).toMatchObject({ unidade_id: sb3 });
  });

  it('o painel aberto da Grade de cima trata o serviço da unidade da Grade como serviço daqui, com a escala; sem dizer de que Grade vem, como outra unidade', async () => {
    const daqui = (await painel(gestorDivOp, sb3, 15, `?daGrade=${divOp}`)).corpo.servicos[0]!;
    expect(daqui.deOutraUnidade).toBeUndefined();
    expect(daqui).toMatchObject({ escalaId: escala.divOp, escala: 'Escala Operação' });
    const semDizer = (await painel(gestorDivOp, sb3, 15)).corpo.servicos[0]!;
    expect(semDizer).toMatchObject({ escalaId: null, deOutraUnidade: { unidadeSigla: 'DivOp' } });
  });

  // 6.121: a DivOp só tem o ERICK como externo, e o externo só entra em operações: o ordinário dela não vira opção dela
  it('quem a DivOp só tem como externo não ganha o ordinário dela como opção da DivOp', async () => {
    expect((await painel(gestorDivOp, sb3, 10, `?daGrade=${divOp}`)).corpo.opcoes.some((o) => o.unidadeId === divOp)).toBe(false);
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

// 6.121: na linha de baixo, aberta da Grade de cima, também as escalas da unidade da Grade em que ele pode entrar (a mesma elegibilidade de quando ela o escala sem o botão); a opção dela leva
// a sigla e lança na unidade dela. Depois dos testes acima: aqui a competência Escalas da DivOp passa a alcançar a 3ª SB e a DA.
describe('na linha de baixo, também as escalas da unidade da Grade (6.121)', () => {
  const competencias: string[] = [];
  let gugu: string;
  const painelDe = async (militarId: string, unidade: string, n: number, consulta = '') =>
    (await (await gestorDivOp.pedir('GET', `/api/unidades/${unidade}/grade/${MES}/militares/${militarId}/dias/${dia(n)}${consulta}`)).json()) as PainelDoDia;
  const opcoes = (p: PainelDoDia) => p.opcoes.map((o) => `${o.escala}|${o.unidadeId === divOp ? 'DivOp' : (o.unidadeId ?? '')}|${o.servicos.map((s) => s.nome).join('+')}`);

  beforeAll(async () => {
    const da = (await divisoesDoGb(api)).da;
    for (const alcance of [sb3, da]) competencias.push(await inserir(api.banco, 'competencia', { unidade_id: divOp, assunto: 'escalas', alcance_unidade_id: alcance, inclui_abaixo: false, desde: '2026-11-01' }));
    // uma escala do 2º GB, que a DivOp e a 3ª SB leem
    const apoio = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Apoio', tipo: 'ordinario', cor: '#2F8F5B' });
    await inserir(api.banco, 'turno', { servico_id: apoio, letra: 'A', inicio: '08:00', fim: '20:00' });
    const r = await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: 'Escala Apoio' });
    expect(r.status).toBe(201);
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${(await r.json()).id}/servicos`, { servicoIds: [apoio] })).status).toBe(200);
    // o GUGU, da DA, escalado pela 4ª SB no dia 2: a linha dele na 4ª SB não aceita serviço novo dela
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    gugu = await inserir(api.banco, 'militar', { matricula: '101404-4', posto_grad_id: sd, nome_guerra: 'GUGU', antiguidade: 2 });
    await inserir(api.banco, 'rastreio', { militar_id: gugu, unidade_id: da, jornada: 'adm', desde: '2026-11-01' });
    await inserir(api.banco, 'alocacao', { militar_id: gugu, escala_id: escala.divOp, unidade_id: sb4, servico_id: servico.operacao!.id, turno_id: servico.operacao!.a, data: dia(2), origem: 'manual' });
  });
  afterAll(async () => {
    await api.banco.query('delete from competencia where id = any($1::uuid[])', [competencias]);
  });

  it('o painel oferece as escalas da seção e as da DivOp em que ele entra, a da DivOp com a sigla; a mesma escala não aparece duas vezes', async () => {
    const o = opcoes(await painelDe(erick, sb3, 19, `?daGrade=${divOp}`));
    expect(o).toContain('Escala Pronto||Pronto');
    expect(o).toContain('Escala Operação (DivOp)|DivOp|Operação');
    expect(o).not.toContain('Escala Operação||Operação');
    // a escala que vem de cima das duas fica uma vez só, como a seção a lança
    expect(o.filter((x) => x.startsWith('Escala Apoio'))).toEqual(['Escala Apoio||Apoio']);
  });

  it('lançar pela opção da DivOp grava a alocação com a unidade da DivOp, e ela aparece na linha dele na Grade de cima', async () => {
    const opcao = (await painelDe(erick, sb3, 21, `?daGrade=${divOp}`)).opcoes.find((o) => o.unidadeId === divOp)!;
    const r = await gestorDivOp.pedir('POST', `/api/escalas/${opcao.escalaId}/alocacoes?unidade=${opcao.unidadeId}`, { militarId: erick, data: dia(21), turnoId: opcao.servicos[0]!.turnoId, guarnicaoId: null, funcaoId: null });
    expect(r.status).toBe(201);
    const [a] = await alocacaoDe(21);
    expect(a).toMatchObject({ unidade_id: divOp, escala_id: escala.divOp });
    expect(await blocosDaGrade(divOp, '?abaixo=1', 21)).toEqual([`${a!.id} Operação A`]);
  });

  it('sem dizer de que Grade vem, o painel não muda', async () => {
    const o = opcoes(await painelDe(erick, sb3, 22));
    expect(o).toContain('Escala Operação||Operação');
    expect(o.some((x) => x.includes('(DivOp)'))).toBe(false);
  });

  it('quem a seção não pode lançar no dia, mas a DivOp pode: o painel oferece as dela, sem o aviso de fora do vínculo', async () => {
    const semDizer = await painelDe(gugu, sb4, 10);
    expect(semDizer.semLancar).toBe(MSG_FORA_DO_VINCULO);
    const daGrade = await painelDe(gugu, sb4, 10, `?daGrade=${divOp}`);
    expect(daGrade.semLancar).toBeNull();
    expect(daGrade.opcoes.length).toBeGreaterThan(0);
    expect(daGrade.opcoes.every((o) => o.unidadeId === divOp)).toBe(true);
  });

  // 6.261: o "Escalar" de uma aba, tudo ou nada, também lança pela opção da Grade de cima (`unidadeId` no item)
  it('o lançamento de vários pela opção da DivOp grava com a unidade da DivOp; quem só tem nível na 4ª SB recebe 403, e uma unidade que não é de cima também', async () => {
    const opcao = (await painelDe(erick, sb3, 23, `?daGrade=${divOp}`)).opcoes.find((o) => o.unidadeId === divOp)!;
    const item = { escalaId: opcao.escalaId, turnoId: opcao.servicos[0]!.turnoId, guarnicaoId: null, funcaoId: null, unidadeId: divOp };
    const rota = `/api/unidades/${sb3}/grade/${MES}/militares/${erick}/dias/${dia(23)}/alocacoes`;
    expect((await auxiliar4.pedir('POST', rota, { itens: [item] })).status).toBe(403);
    // o item que diz uma unidade que não está acima da linha
    expect((await gestorDivOp.pedir('POST', rota, { itens: [{ ...item, unidadeId: sb4 }] })).status).toBe(403);
    expect(await alocacaoDe(23)).toEqual([]);
    const r = await gestorDivOp.pedir('POST', rota, { itens: [item] });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const [a] = await alocacaoDe(23);
    expect(a).toMatchObject({ unidade_id: divOp, escala_id: escala.divOp });
    expect(((await r.json()) as { alocacoes: string[] }).alocacoes).toEqual([a!.id]);
  });
});
