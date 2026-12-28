import type { ServicoDoPapelDaUnidade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { servicosDosPapeis } from '../src/cadastros/servico-do-papel.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.300, Task 4: a leitura e a troca do serviço de cada papel (a aba Equipes). Árvore da carga base: CBMPE > ... > 2º GB > 1ª SB (a seção do teste) e 2ª SB; o 2º GB tem o Pronto, o Expediente e o Saldo, e a 1ª SB tem
// cópia própria do Saldo.
let api: ApiDeTeste;
let outra: string;
const sv: Record<string, string> = {};
const servico = (unidade: string, nome: string, tipo = 'ordinario', extra: Record<string, unknown> = {}) => inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B', ...extra });
const url = (u: string) => `/api/unidades/${u}/servicos-dos-papeis`;
const ler = async (quem: 'escalante' | 'admin' | 'gestorGb' | 'semPapel', u = api.ids.secao) => api.pedir(quem, 'GET', url(u));
const trocar = (quem: 'escalante' | 'admin' | 'gestorGb' | 'semPapel', corpo: unknown, u = api.ids.secao) => api.pedir(quem, 'PUT', url(u), corpo);
const doPapel = (l: ServicoDoPapelDaUnidade[], papel: string) => l.find((x) => x.papel === papel)!;

beforeAll(async () => {
  api = await montarApi();
  outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  sv.gbPronto = await servico(api.ids.gb, 'Pronto');
  sv.gbExpediente = await servico(api.ids.gb, 'Expediente', 'ordinario', { sem_escala: true });
  await inserir(api.banco, 'turno', { servico_id: sv.gbExpediente, letra: 'A', inicio: '08:00', fim: '16:00' });
  sv.gbSaldo = await servico(api.ids.gb, 'Saldo');
  sv.sbSaldo = await servico(api.ids.secao, 'Saldo');
  sv.sbEspecial = await servico(api.ids.secao, 'Expediente especial', 'ordinario', { sem_escala: true });
  await inserir(api.banco, 'turno', { servico_id: sv.sbEspecial, letra: 'A', inicio: '08:00', fim: '16:00' });
  sv.comEscala = await servico(api.ids.secao, 'Plantão com escala');
  sv.sbPjes = await servico(api.ids.secao, 'JES próprio', 'pjes');
  sv.alheio = await servico(outra, 'Alheio');
  sv.inativo = await servico(api.ids.secao, 'Inativo', 'ordinario', { ativo: false });
});
afterAll(async () => {
  await api.fechar();
});

describe('GET /api/unidades/:u/servicos-dos-papeis', () => {
  it('traz os três papéis, o serviço, quem o define e se é a própria unidade (a cópia própria na 1ª SB, os do 2º GB nos outros)', async () => {
    const r = await ler('escalante');
    expect(r.status).toBe(200);
    const l = (await r.json()) as ServicoDoPapelDaUnidade[];
    expect(l.map((x) => x.papel)).toEqual(['rodizio', 'administrativo', 'operacional']);
    expect(doPapel(l, 'rodizio')).toEqual({ papel: 'rodizio', servicoId: sv.gbPronto, servico: 'Pronto', deQuem: '2º GB', propria: false });
    expect(doPapel(l, 'administrativo')).toMatchObject({ servicoId: sv.gbExpediente, servico: 'Expediente', deQuem: '2º GB', propria: false });
    expect(doPapel(l, 'operacional')).toMatchObject({ servicoId: sv.sbSaldo, servico: 'Saldo', propria: true });
  });

  it('a outra seção, sem cópia, herda os três do 2º GB', async () => {
    const l = (await (await ler('admin', outra)).json()) as ServicoDoPapelDaUnidade[];
    expect(l.map((x) => [x.servicoId, x.propria])).toEqual([[sv.gbPronto, false], [sv.gbExpediente, false], [sv.gbSaldo, false]]);
  });

  it('quem não tem nível de acesso na unidade recebe 403', async () => {
    expect((await ler('semPapel')).status).toBe(403);
  });
});

describe('PUT /api/unidades/:u/servicos-dos-papeis', () => {
  it('só o administrador troca: o escalante e o gestor do grupamento recebem 403, e nada muda', async () => {
    for (const quem of ['escalante', 'gestorGb', 'semPapel'] as const) expect((await trocar(quem, { papel: 'administrativo', servicoId: sv.sbEspecial })).status, quem).toBe(403);
    expect((await servicosDosPapeis(api.banco, api.ids.secao)).administrativo).toBe(sv.gbExpediente);
  });

  it('troca o serviço do papel na unidade: o da 1ª SB passa a ser o dele, a outra seção continua com o do 2º GB, e a mudança entra na auditoria', async () => {
    const r = await trocar('admin', { papel: 'administrativo', servicoId: sv.sbEspecial });
    expect(r.status).toBe(200);
    const l = (await r.json()) as ServicoDoPapelDaUnidade[];
    expect(doPapel(l, 'administrativo')).toMatchObject({ servicoId: sv.sbEspecial, servico: 'Expediente especial', propria: true });
    expect((await servicosDosPapeis(api.banco, api.ids.secao)).administrativo).toBe(sv.sbEspecial);
    expect((await servicosDosPapeis(api.banco, outra)).administrativo).toBe(sv.gbExpediente);
    expect((await api.banco.query("select 1 from auditoria where tabela = 'servico_do_papel' and acao = 'insert' and depois ->> 'servico_id' = $1", [sv.sbEspecial])).rows.length).toBeGreaterThan(0);
  });

  it('trocar de novo atualiza a mesma linha, e nulo tira a definição da unidade (volta a herdar o do 2º GB)', async () => {
    expect((await trocar('admin', { papel: 'administrativo', servicoId: sv.gbExpediente })).status).toBe(200);
    expect((await api.banco.query("select 1 from servico_do_papel where unidade_id = $1 and papel = 'administrativo'", [api.ids.secao])).rows).toHaveLength(1);
    const r = await trocar('admin', { papel: 'administrativo', servicoId: null });
    expect(r.status).toBe(200);
    expect(doPapel((await r.json()) as ServicoDoPapelDaUnidade[], 'administrativo')).toMatchObject({ servicoId: sv.gbExpediente, propria: false });
    expect((await api.banco.query("select 1 from servico_do_papel where unidade_id = $1 and papel = 'administrativo'", [api.ids.secao])).rows).toHaveLength(0);
  });

  it('só serviço ordinário, ativo e que a unidade enxerga: o PJES, o inativo e o de outra seção são 400 no campo do serviço', async () => {
    for (const id of [sv.sbPjes, sv.inativo, sv.alheio]) {
      const r = await trocar('admin', { papel: 'administrativo', servicoId: id });
      expect(r.status, id).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('Escolha um serviço ordinário e ativo desta unidade ou de uma acima dela.');
    }
    expect((await servicosDosPapeis(api.banco, api.ids.secao)).administrativo).toBe(sv.gbExpediente);
  });

  it('o Serviço Administrativo precisa ser sem escala e ter o turno A: o serviço com escala é 400', async () => {
    const r = await trocar('admin', { papel: 'administrativo', servicoId: sv.comEscala });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('O Serviço Administrativo precisa ser um serviço sem escala e com o turno A.');
    expect((await servicosDosPapeis(api.banco, api.ids.secao)).administrativo).toBe(sv.gbExpediente);
  });

  it('o papel inválido é 400; a corporação não fica sem o serviço do papel (nulo na raiz é 400)', async () => {
    expect((await trocar('admin', { papel: 'outro', servicoId: sv.sbEspecial })).status).toBe(400);
    const raiz = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    const r = await trocar('admin', { papel: 'administrativo', servicoId: null }, raiz);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe('A corporação precisa dizer qual é o serviço deste papel.');
  });
});

// 6.310: o rodízio e o Operacional também se trocam na aba Equipes. Tudo na 2ª SB (que herda os três do 2º GB), para não mexer no que os testes de cima leem.
describe('a troca do rodízio e do Operacional (6.310)', () => {
  const turnos = async (id: string, letras: string[]) => {
    for (const letra of letras) await inserir(api.banco, 'turno', { servico_id: id, letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00' });
  };
  let antigo: string;
  let novo: string;
  let soA: string;
  beforeAll(async () => {
    antigo = await servico(outra, 'Pronto');
    await turnos(antigo, ['A', 'B']);
    novo = await servico(outra, 'Plantão do rodízio');
    await turnos(novo, ['A', 'B']);
    soA = await servico(outra, 'Só o turno A');
    await turnos(soA, ['A']);
  });

  it('trocaORodizio: o administrador troca o rodízio para outro ordinário com A e B (200); depois dá para desativar o antigo (200, a 6.307.3 deixa); nulo volta ao de cima', async () => {
    expect(await servicosDosPapeis(api.banco, outra).then((p) => p.rodizio)).toBe(antigo);
    expect(((await api.pedir('admin', 'POST', `/api/servicos/${antigo}/situacao`, { ativo: false })).status)).toBe(409); // ainda é o do papel
    const r = await trocar('admin', { papel: 'rodizio', servicoId: novo }, outra);
    expect(r.status).toBe(200);
    expect(doPapel((await r.json()) as ServicoDoPapelDaUnidade[], 'rodizio')).toMatchObject({ servicoId: novo, servico: 'Plantão do rodízio', propria: true });
    expect((await servicosDosPapeis(api.banco, outra)).rodizio).toBe(novo);
    expect((await api.pedir('admin', 'POST', `/api/servicos/${antigo}/situacao`, { ativo: false })).status).toBe(200);
    // a seção que herda de cima não mudou
    expect((await servicosDosPapeis(api.banco, api.ids.secao)).rodizio).toBe(sv.gbPronto);
    const volta = await trocar('admin', { papel: 'rodizio', servicoId: null }, outra);
    expect(volta.status).toBe(200);
    expect((await servicosDosPapeis(api.banco, outra)).rodizio).toBe(sv.gbPronto);
    await api.pedir('admin', 'POST', `/api/servicos/${antigo}/situacao`, { ativo: true });
    await trocar('admin', { papel: 'rodizio', servicoId: novo }, outra);
  });

  it('rodizioSemTurnoB: o serviço sem o turno B (ou sem o A) é 400 no campo, com o texto exato, e nada muda', async () => {
    const r = await trocar('admin', { papel: 'rodizio', servicoId: soA }, outra);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('O serviço do rodízio precisa ter os turnos A e B.');
    expect((await servicosDosPapeis(api.banco, outra)).rodizio).toBe(novo);
  });

  it('trocaOOperacional: o administrador troca o Operacional (200), sem exigir turnos além do que já vale; o PJES continua recusado', async () => {
    const r = await trocar('admin', { papel: 'operacional', servicoId: soA }, outra);
    expect(r.status).toBe(200);
    expect((await servicosDosPapeis(api.banco, outra)).operacional).toBe(soA);
    expect((await trocar('admin', { papel: 'operacional', servicoId: sv.sbPjes }, outra)).status).toBe(400);
    expect((await trocar('admin', { papel: 'operacional', servicoId: null }, outra)).status).toBe(200);
    expect((await servicosDosPapeis(api.banco, outra)).operacional).toBe(sv.gbSaldo);
  });

  it('mesmoServicoEmDoisPapeis: o serviço que já é um papel da unidade não vira outro: 400 com o texto exato', async () => {
    const r = await trocar('admin', { papel: 'operacional', servicoId: novo }, outra);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('Este serviço já é o Serviço do rodízio das equipes desta unidade.');
    // o do papel herdado também conta: o Expediente do 2º GB (o Administrativo que a 2ª SB herda) não vira o Operacional dela
    const r2 = await trocar('admin', { papel: 'operacional', servicoId: sv.gbExpediente }, outra);
    expect(((await r2.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('Este serviço já é o Serviço Administrativo desta unidade.');
    // o rodízio de cima, que a 2ª SB deixou de usar mas ainda vale como rodízio para o que está gravado, também não vira o Operacional
    const r3 = await trocar('admin', { papel: 'operacional', servicoId: sv.gbPronto }, outra);
    expect(((await r3.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('Este serviço já é o Serviço do rodízio das equipes desta unidade.');
    expect((await servicosDosPapeis(api.banco, outra)).operacional).toBe(sv.gbSaldo);
  });

  it('voltarAoDeCimaNaoViraDoisPapeis: voltar ao de cima não faz a unidade herdar um serviço que já é outro papel dela', async () => {
    // o Pronto do 2º GB é o Operacional próprio da 2ª SB (posto direto no banco: a rota já o recusa), e o rodízio dela é o próprio
    await api.banco.query("insert into servico_do_papel (unidade_id, papel, servico_id) values ($1, 'operacional', $2) on conflict (unidade_id, papel) do update set servico_id = excluded.servico_id", [outra, sv.gbPronto]);
    try {
      const r = await trocar('admin', { papel: 'rodizio', servicoId: null }, outra);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos.servicoId).toBe('O serviço de cima, que a unidade herdaria, já é o Serviço Operacional desta unidade.');
      expect((await servicosDosPapeis(api.banco, outra)).rodizio).toBe(novo);
    } finally {
      await api.banco.query("delete from servico_do_papel where unidade_id = $1 and papel = 'operacional'", [outra]);
    }
  });

  it('naoAdministradorNaoTroca: o escalante e o gestor do grupamento continuam com 403 no rodízio e no Operacional', async () => {
    for (const papel of ['rodizio', 'operacional']) {
      for (const quem of ['escalante', 'gestorGb'] as const) expect((await trocar(quem, { papel, servicoId: novo }, outra)).status, `${papel} ${quem}`).toBe(403);
    }
  });
});
