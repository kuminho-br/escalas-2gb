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

  it('o Serviço do rodízio e o Serviço Operacional só se leem até a etapa 5: o PUT os recusa, mesmo com um serviço válido, e nada muda', async () => {
    for (const papel of ['rodizio', 'operacional']) {
      const r = await trocar('admin', { papel, servicoId: sv.sbEspecial });
      expect(r.status, papel).toBe(400);
      expect(((await r.json()) as { erro: string }).erro).toBe('Este papel só muda depois da etapa 5 da herança.');
    }
    const antes = await servicosDosPapeis(api.banco, api.ids.secao);
    expect(antes.operacional).toBe(sv.sbSaldo);
    expect((await trocar('admin', { papel: 'operacional', servicoId: null })).status).toBe(400);
    expect(await servicosDosPapeis(api.banco, api.ids.secao)).toEqual(antes);
  });

  it('o papel inválido é 400; a corporação não fica sem o serviço do papel (nulo na raiz é 400)', async () => {
    expect((await trocar('admin', { papel: 'outro', servicoId: sv.sbEspecial })).status).toBe(400);
    const raiz = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    const r = await trocar('admin', { papel: 'administrativo', servicoId: null }, raiz);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe('A corporação precisa dizer qual é o serviço deste papel.');
  });
});
