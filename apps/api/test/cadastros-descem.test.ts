import type { LinhaEscala, LinhaGuarnicao, Servico } from 'contratos';
import { somarMeses } from 'contratos';
import { normalizar } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.98.5: os cadastros descem. Cenário fictício (D7): CBMPE > 2º GB > 1ª SB, e o 3º GB irmão do 2º GB. O gestor da 1ª SB lê o que vem de cima, só para ler.
let api: ApiDeTeste;
let gb3: string;
const atual = hojeRecife().slice(0, 7);
const p = {} as Record<'gestorSb1', Pessoa>;
const servicoNovo = (nome: string) => ({ nome, tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
const lista = async <T>(unidade: string, cadastro: 'servicos' | 'guarnicoes' | 'escalas', consulta = ''): Promise<T[]> => (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/${cadastro}${consulta}`)).json();
const criarServico = async (unidade: string, nome: string) => ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/servicos`, servicoNovo(nome))).json()) as Servico).id;
const situacao = (id: string, ativo: boolean) => api.pedir('admin', 'POST', `/api/servicos/${id}/situacao`, { ativo });

beforeAll(async () => {
  api = await montarApi();
  const maeDoGb = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  gb3 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '3º GB T5', nome: 'Terceiro Grupamento de teste', mae_id: maeDoGb, desde: '2020-01-01' });
  p.gestorSb1 = await entrarComo(api, { matricula: '100710-0', nome: 'GESTORSB75', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
});
afterAll(async () => {
  await api.fechar();
});

describe('6.98.5: os cadastros descem nas listas', () => {
  it('a lista de serviços da 1ª SB traz o do 2º GB marcado, e o próprio sem marca', async () => {
    await criarServico(api.ids.gb, 'Operação Verão');
    await criarServico(api.ids.secao, 'Diária Praia');
    const daSb = await lista<Servico>(api.ids.secao, 'servicos');
    expect(daSb.find((s) => s.nome === 'Operação Verão')).toMatchObject({ herdadoDe: '2º GB' });
    expect(daSb.find((s) => s.nome === 'Diária Praia')).toMatchObject({ herdadoDe: null });
  });

  it('o próprio ativo de mesmo nome (outra grafia) encobre o de cima; o inativo não', async () => {
    const minha = await criarServico(api.ids.secao, 'operacao verao');
    const nomes = async () => (await lista<Servico>(api.ids.secao, 'servicos')).filter((s) => normalizar(s.nome) === normalizar('operacao verao')).map((s) => s.herdadoDe);
    expect(await nomes()).toEqual([null]);
    expect((await situacao(minha, false)).status).toBeLessThan(300);
    expect((await nomes()).sort()).toEqual(['2º GB', null].sort());
  });

  it('o de cima inativo não aparece embaixo, e entre o CBMPE e o 2º GB vence o mais próximo', async () => {
    const apoioRaiz = await criarServico(api.ids.raiz, 'Apoio');
    const apoioGb = await criarServico(api.ids.gb, 'Apoio');
    const apoios = async () => (await lista<Servico>(api.ids.secao, 'servicos')).filter((s) => s.nome === 'Apoio').map((s) => s.herdadoDe);
    expect(await apoios()).toEqual(['2º GB']);
    await situacao(apoioGb, false);
    expect(await apoios()).toEqual(['CBMPE']);
    await situacao(apoioRaiz, false);
    expect(await apoios()).toEqual([]);
    // a lista do 2º GB segue mostrando o próprio inativo, como hoje
    expect((await lista<Servico>(api.ids.gb, 'servicos')).some((s) => s.id === apoioGb)).toBe(true);
  });

  it('a lista do 2º GB não traz nada da 1ª SB (só desce, não sobe), e o 3º GB não vê o do 2º GB', async () => {
    expect((await lista<Servico>(api.ids.gb, 'servicos')).some((s) => s.nome === 'Diária Praia')).toBe(false);
    expect((await lista<Servico>(gb3, 'servicos')).some((s) => s.nome === 'Operação Verão')).toBe(false);
  });

  it('guarnições: a do 2º GB aparece no mês em que a versão vigente está ativa, e some no mês da versão inativa', async () => {
    const funcao = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Combatente T5' })).json()).id as string;
    const versao = (ativa: boolean) => ({ viatura: null, tipoViatura: null, prioridade: 1, ativa, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 2, cnhExigida: null }] });
    const abt = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT do GB', vigencia: atual, versao: versao(true) })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${abt}/versoes/${somarMeses(atual, 2)}`, versao(false))).status).toBe(200);
    expect((await lista<LinhaGuarnicao>(api.ids.secao, 'guarnicoes', `?mes=${atual}`)).find((g) => g.id === abt)).toMatchObject({ herdadoDe: '2º GB' });
    expect((await lista<LinhaGuarnicao>(api.ids.secao, 'guarnicoes', `?mes=${somarMeses(atual, 2)}`)).some((g) => g.id === abt)).toBe(false);
  });

  it('escalas: a lista da 1ª SB traz a escala do 2º GB com herdadoDe "2º GB", e o 3º GB não a vê', async () => {
    const e = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: 'Ordinário do GB' })).json()).id as string;
    expect((await lista<LinhaEscala>(api.ids.secao, 'escalas')).find((x) => x.id === e)).toMatchObject({ herdadoDe: '2º GB' });
    expect((await lista<LinhaEscala>(gb3, 'escalas')).some((x) => x.id === e)).toBe(false);
  });
});

describe('6.98.5: a ficha herdada só lê, e a escala, a cota e a meta aceitam o que vem de cima', () => {
  let servicoGb: string;
  let servico3: string;
  let guarnicaoGb: string;
  let guarnicao3: string;
  let escalaGb: string;
  let escalaSb: string;
  const doSb1 = (metodo: string, caminho: string, corpo?: unknown) => p.gestorSb1.pedir(metodo, caminho, corpo);
  const mes = somarMeses(atual, 1);
  const versao = (funcaoId: string) => ({ viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId, minimo: 0, maximo: 2, cnhExigida: null }] });
  const guarnicaoDe = async (unidade: string, nome: string) => {
    const funcao = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/funcoes`, { nome: `Função ${nome}` })).json()).id as string;
    return (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/guarnicoes`, { nome, vigencia: atual, versao: versao(funcao) })).json()).id as string;
  };

  beforeAll(async () => {
    servicoGb = await criarServico(api.ids.gb, 'Bioma T5');
    servico3 = await criarServico(gb3, 'Bioma de fora');
    expect((await api.pedir('admin', 'POST', `/api/servicos/${servicoGb}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).status).toBeLessThan(300);
    guarnicaoGb = await guarnicaoDe(api.ids.gb, 'AR do GB');
    guarnicao3 = await guarnicaoDe(gb3, 'AR de fora');
    escalaGb = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: 'Operação do GB' })).json()).id as string;
    escalaSb = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Operação da SB' })).json()).id as string;
  });

  it('o gestor da 1ª SB lê a ficha do 2º GB pela unidade dele, com a marca; sem a unidade, 403', async () => {
    for (const caminho of [`/api/servicos/${servicoGb}`, `/api/guarnicoes/${guarnicaoGb}`, `/api/escalas/${escalaGb}`]) {
      const r = await doSb1('GET', `${caminho}?unidade=${api.ids.secao}`);
      expect(r.status, caminho).toBe(200);
      expect((await r.json()).herdadoDe, caminho).toBe('2º GB');
      expect((await doSb1('GET', caminho)).status, caminho).toBe(403);
    }
    const propria = await doSb1('GET', `/api/escalas/${escalaSb}?unidade=${api.ids.secao}`);
    expect((await propria.json()).herdadoDe ?? null).toBeNull();
  });

  it('a unidade de fora da árvore da dona é recusada na ficha', async () => {
    const r = await api.pedir('admin', 'GET', `/api/servicos/${servicoGb}?unidade=${gb3}`);
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('Este cadastro não é desta unidade nem de uma acima dela.');
    expect((await api.pedir('admin', 'GET', `/api/servicos/${servicoGb}?unidade=x`)).status).toBe(400);
  });

  it('o gestor da 1ª SB não grava o item de cima: 403, como hoje', async () => {
    expect((await doSb1('PATCH', `/api/servicos/${servicoGb}`, { nome: 'Outro' })).status).toBe(403);
    expect((await doSb1('POST', `/api/guarnicoes/${guarnicaoGb}/situacao`, { ativa: false, aPartirDe: mes })).status).toBe(403);
    expect((await doSb1('PATCH', `/api/escalas/${escalaGb}`, { nome: 'Outra' })).status).toBe(403);
  });

  it('a escala da 1ª SB aceita serviço do 2º GB e recusa o do 3º GB; regravar os mesmos ids vale mesmo depois de um próprio de mesmo nome', async () => {
    expect((await doSb1('PUT', `/api/escalas/${escalaSb}/servicos`, { servicoIds: [servicoGb] })).status).toBe(200);
    const fora = await doSb1('PUT', `/api/escalas/${escalaSb}/servicos`, { servicoIds: [servico3] });
    expect(fora.status).toBe(400);
    expect((await fora.json()).campos.servicoIds).toBe('Use só serviços desta seção ou das unidades acima dela.');
    await criarServico(api.ids.secao, 'bioma t5');
    const regravar = await doSb1('PUT', `/api/escalas/${escalaSb}/servicos`, { servicoIds: [servicoGb] });
    expect(regravar.status).toBe(200);
    expect(((await regravar.json()) as { servicos: { id: string }[] }).servicos.map((x) => x.id)).toEqual([servicoGb]);
  });

  it('os vínculos aceitam a guarnição do 2º GB e recusam a do 3º GB', async () => {
    const ok = await doSb1('PUT', `/api/escalas/${escalaSb}/vinculos/${mes}`, { itens: [{ guarnicaoId: guarnicaoGb, inicio: '08:00', fim: '20:00' }] });
    expect(ok.status).toBe(200);
    const fora = await doSb1('PUT', `/api/escalas/${escalaSb}/vinculos/${mes}`, { itens: [{ guarnicaoId: guarnicao3, inicio: '08:00', fim: '20:00' }] });
    expect(fora.status).toBe(400);
    expect((await fora.json()).campos['itens.0.guarnicaoId']).toBe('Use só guarnições desta seção ou das unidades acima dela.');
  });

  it('a 1ª SB lança a cota num serviço do 2º GB, e a meta do dia aceita o modelo do 2º GB e recusa o do 3º GB', async () => {
    expect((await doSb1('POST', `/api/unidades/${api.ids.secao}/cotas`, { mes, servicoId: servicoGb, quantidade: 3, prioridade: 1 })).status).toBe(201);
    const dia = `${mes}-10`;
    expect((await doSb1('PUT', `/api/unidades/${api.ids.secao}/meta-do-dia/${dia}`, { guarnicoes: [guarnicaoGb] })).status).toBeLessThan(300);
    const fora = await doSb1('PUT', `/api/unidades/${api.ids.secao}/meta-do-dia/${dia}`, { guarnicoes: [guarnicao3] });
    expect(fora.status).toBe(400);
    expect(JSON.stringify(await fora.json())).toContain('Use modelos de guarnição desta seção ou das unidades acima dela.');
  });
});
