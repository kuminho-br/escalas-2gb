import type { LinhaEscala, LinhaGuarnicao, Servico } from 'contratos';
import { somarMeses } from 'contratos';
import { normalizar } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { horariosDaUnidade } from '../src/escala/horarios.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { blocosDaSecao } from '../src/voluntariado/leitura.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.98.5: os cadastros descem. Cenário fictício (D7): CBMPE > 2º GB > 1ª SB, e o 3º GB irmão do 2º GB. O gestor da 1ª SB lê o que vem de cima, só para ler.
let api: ApiDeTeste;
let gb3: string;
const atual = hojeRecife().slice(0, 7);
const p = {} as Record<'gestorSb1', Pessoa>;
const servicoNovo = (nome: string) => ({ nome, tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
const lista = async <T>(unidade: string, cadastro: 'servicos' | 'guarnicoes' | 'escalas', consulta = ''): Promise<T[]> => (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/${cadastro}${consulta}`)).json();
// 6.307.2: só a adaptação (a ligação `adapta_id`) encobre o item de cima; o nome não esconde mais nada. O de baixo com o mesmo nome e a ligação é semeado direto (a rota recusa o nome repetido, 6.306)
const criarServico = (unidade: string, nome: string, tipo = 'diaria', extra: Record<string, unknown> = {}) => inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B', ...extra });
const adapta = (origemId: string) => ({ adapta_id: origemId, adaptacao_desde: '2020-01-01' });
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

  it('a adaptação própria ativa (outra grafia) encobre o de cima pela ligação; a inativa não', async () => {
    const origem = (await lista<Servico>(api.ids.secao, 'servicos')).find((s) => s.nome === 'Operação Verão')!.id;
    const minha = await criarServico(api.ids.secao, 'operacao verao', 'diaria', adapta(origem));
    const nomes = async () => (await lista<Servico>(api.ids.secao, 'servicos')).filter((s) => normalizar(s.nome) === normalizar('operacao verao')).map((s) => s.herdadoDe);
    expect(await nomes()).toEqual([null]);
    expect((await situacao(minha, false)).status).toBeLessThan(300);
    expect((await nomes()).sort()).toEqual(['2º GB', null].sort());
  });

  it('o de cima inativo não aparece embaixo, e entre o CBMPE e o 2º GB (ligados pelo elo) vence o mais próximo', async () => {
    const apoioRaiz = await criarServico(api.ids.raiz, 'Apoio');
    const apoioGb = await criarServico(api.ids.gb, 'Apoio', 'diaria', adapta(apoioRaiz));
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

  it('a opção "Considera o voluntariado" do serviço de cima também é só leitura para a 1ª SB: 403, e a opção não muda (6.174)', async () => {
    const corpo = { nome: 'Bioma T5', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: true };
    const antes = (await api.banco.query<{ c: boolean }>('select considera_voluntariado as c from servico where id = $1', [servicoGb])).rows[0]!.c;
    expect((await doSb1('PATCH', `/api/servicos/${servicoGb}`, corpo)).status).toBe(403);
    expect((await api.banco.query<{ c: boolean }>('select considera_voluntariado as c from servico where id = $1', [servicoGb])).rows[0]!.c).toBe(antes);
    // a ficha que desce para a 1ª SB traz a opção (só para ler)
    const ficha = await api.pedir('admin', 'GET', `/api/servicos/${servicoGb}?unidade=${api.ids.secao}`);
    expect(((await ficha.json()) as { consideraVoluntariado: boolean }).consideraVoluntariado).toBe(antes);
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
    const ok = await doSb1('PUT', `/api/escalas/${escalaSb}/vinculos/${mes}`, { itens: [{ modeloId: guarnicaoGb, inicio: '08:00', fim: '20:00' }] });
    expect(ok.status).toBe(200);
    const fora = await doSb1('PUT', `/api/escalas/${escalaSb}/vinculos/${mes}`, { itens: [{ modeloId: guarnicao3, inicio: '08:00', fim: '20:00' }] });
    expect(fora.status).toBe(400);
    expect((await fora.json()).campos['itens.0.modeloId']).toBe('Use só guarnições desta seção ou das unidades acima dela.');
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

describe('6.98.5: as leituras do mês enxergam o que desce', () => {
  const mes = somarMeses(atual, 2);
  const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
  let escalaGb: string;
  let prontoGb: string;
  let militarAdm: string;
  let militarPronto: string;
  const turnoDe = async (servico: string, letra: string, inicio: string, fim: string) => {
    const r = await api.pedir('admin', 'POST', `/api/servicos/${servico}/turnos`, { letra, inicio, fim });
    expect(r.status).toBeLessThan(300);
  };
  const escalaCom = async (unidade: string, nome: string, servicoIds: string[]) => {
    const e = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${e}/servicos`, { servicoIds })).status).toBe(200);
    return e;
  };
  const ordinario = (unidade: string, nome: string) => criarServico(unidade, nome, 'ordinario');

  beforeAll(async () => {
    prontoGb = await ordinario(api.ids.gb, 'Pronto');
    await turnoDe(prontoGb, 'A', '08:00', '20:00');
    escalaGb = await escalaCom(api.ids.gb, 'Ordinário T3', [prontoGb]);
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const alfa = await equipePadrao(api.banco, 'Alfa');
    militarAdm = await inserir(api.banco, 'militar', { matricula: '100720-1', posto_grad_id: posto, nome_guerra: 'DOADM', antiguidade: 700 });
    await inserir(api.banco, 'rastreio', { militar_id: militarAdm, unidade_id: api.ids.secao, equipe_id: null, jornada: 'adm', desde: `${atual}-01` });
    militarPronto = await inserir(api.banco, 'militar', { matricula: '100721-2', posto_grad_id: posto, nome_guerra: 'DOPRONTO', antiguidade: 701 });
    await inserir(api.banco, 'rastreio', { militar_id: militarPronto, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: `${atual}-01` });
  });

  it('os horários de choque da 1ª SB têm o serviço do 2º GB; com uma adaptação própria ativa, valem os do próprio', async () => {
    const plantao = await ordinario(api.ids.gb, 'Plantão H');
    await turnoDe(plantao, 'A', '07:00', '19:00');
    expect(JSON.stringify(await horariosDaUnidade(api.banco, api.ids.secao, mes))).toContain('"ini":420'); // 07:00
    const meu = await criarServico(api.ids.secao, 'plantao h', 'ordinario', adapta(plantao));
    await turnoDe(meu, 'A', '09:00', '17:00');
    const depois = JSON.stringify(await horariosDaUnidade(api.banco, api.ids.secao, mes));
    expect(depois).toContain('"ini":540'); // 09:00
    expect(depois).not.toContain('"ini":420');
  });

  it('a pré-escala da 1ª SB usa o Expediente do 2º GB quando ela não tem um; com o próprio, o próprio', async () => {
    const expGb = await ordinario(api.ids.gb, 'Expediente');
    await turnoDe(expGb, 'A', '08:00', '16:00');
    const alfa = await equipePadrao(api.banco, 'Alfa');
    const deles = await planejarPreEscala(api.banco, escalaGb, mes, alfa, api.ids.secao);
    expect(deles.previa.semExpediente).toBeUndefined();
    expect(deles.novas.filter((n) => n.escalaId === null).length).toBeGreaterThan(0);
    expect(deles.novas.filter((n) => n.escalaId === null).every((n) => n.servicoId === expGb)).toBe(true);
    const expSb = await ordinario(api.ids.secao, 'Expediente');
    await turnoDe(expSb, 'A', '07:00', '13:00');
    const proprios = await planejarPreEscala(api.banco, escalaGb, mes, alfa, api.ids.secao);
    expect(proprios.novas.filter((n) => n.escalaId === null).every((n) => n.servicoId === expSb)).toBe(true);
  });

  it('os blocos do voluntariado da 1ª SB cortam nos turnos da Diária do 2º GB que está numa escala ativa que monta os blocos', async () => {
    const diaria = await criarServico(api.ids.gb, 'Diária Blocos');
    // 6.174: os blocos vêm dos serviços que consideram o voluntariado (a opção, e não o tipo)
    expect((await api.pedir('admin', 'PATCH', `/api/servicos/${diaria}`, { ...servicoNovo('Diária Blocos'), consideraVoluntariado: true })).status).toBe(200);
    await turnoDe(diaria, 'A', '10:00', '14:00');
    await escalaCom(api.ids.gb, 'Blocos do GB', [diaria]);
    const blocos = await blocosDaSecao(api.banco, api.ids.secao);
    expect(blocos.some((b) => b.inicio === 600 || b.fim === 600)).toBe(true); // 10:00
  });

  it('o painel do dia da Grade da 1ª SB oferece a escala do 2º GB; a encoberta por uma adaptação própria, não', async () => {
    const painel = async () => (await (await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${mes}/militares/${militarPronto}/dias/${dia(9)}`)).json()) as { opcoes: { escalaId: string }[] };
    expect((await painel()).opcoes.map((o) => o.escalaId)).toContain(escalaGb);
    const adaptada = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'ordinario t3', titulo: 'ORDINARIO T3', militares_doc: 'todos', dias_doc: 'todos', ...adapta(escalaGb) });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [adaptada, prontoGb]);
    expect((await painel()).opcoes.map((o) => o.escalaId)).not.toContain(escalaGb);
  });

  it('o efeito de mover diz o que deixa de herdar do 2º GB: serviços, guarnições e escalas', async () => {
    const r = await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/efeito-de-mover?maeId=${gb3}`);
    expect(r.status).toBe(200);
    const doGb = ((await r.json()) as { deixaDeHerdar: { unidadeSigla: string; servicos: number; guarnicoes: number; escalas: number }[] }).deixaDeHerdar.find((h) => h.unidadeSigla === '2º GB')!;
    expect(doGb.servicos).toBeGreaterThan(0);
    expect(doGb.guarnicoes).toBeGreaterThan(0);
    expect(doGb.escalas).toBeGreaterThan(0);
  });

  it('a visibilidade: quem está escalado no mês da 1ª SB vê a prévia dela, e não a da dona na mesma escala (minor da 6.98.4)', async () => {
    const m = somarMeses(atual, 3);
    const quem = await entrarComo(api, { matricula: '100722-3', nome: 'DOGB3' });
    await inserir(api.banco, 'rastreio', { militar_id: quem.militarId, unidade_id: gb3, equipe_id: null, jornada: 'pronto', desde: `${atual}-01` });
    const turnoPronto = (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1', [prontoGb])).rows[0]!.id;
    await inserir(api.banco, 'alocacao', { militar_id: quem.militarId, escala_id: escalaGb, unidade_id: api.ids.secao, servico_id: prontoGb, turno_id: turnoPronto, data: `${m}-05`, origem: 'manual' });
    for (const unidade_id of [api.ids.gb, api.ids.secao]) await inserir(api.banco, 'escala_estado', { escala_id: escalaGb, unidade_id, mes: `${m}-01`, estado: 'previa' });
    const lista = ((await (await quem.pedir('GET', `/api/visualizacao/escalas/${m}`)).json()) as { escalaId: string; unidadeId: string }[]).filter((x) => x.escalaId === escalaGb);
    expect(lista.map((x) => x.unidadeId)).toEqual([api.ids.secao]);
  });
});

describe('6.98.5: o choque conta o serviço gravado, mesmo encoberto por uma adaptação', () => {
  const mes = somarMeses(atual, 4);
  const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
  const quem = {} as Record<'comMar' | 'comGuarda' | 'comOsDois', string>;
  let mar: string;
  let guarda: string;
  let marGb: string;
  let guardaSb: string;
  let turnoMar: string;
  let turnoGuarda: string;
  const servico = async (unidade: string, nome: string, inicio: string, fim: string, extra: Record<string, unknown> = {}) => {
    const id = await criarServico(unidade, nome, 'ordinario', extra);
    expect((await api.pedir('admin', 'POST', `/api/servicos/${id}/turnos`, { letra: 'A', inicio, fim })).status).toBeLessThan(300);
    return id;
  };
  const escalaDe = async (nome: string, servicoId: string) => {
    const e = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${e}/servicos`, { servicoIds: [servicoId] })).status).toBe(200);
    return e;
  };
  const turnoDo = async (servicoId: string) => (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1', [servicoId])).rows[0]!.id;
  const gravar = (militar: string, escala: string, servicoId: string, turnoId: string, d: number) =>
    inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: api.ids.secao, servico_id: servicoId, turno_id: turnoId, data: dia(d), origem: 'manual' });
  const emChoque = async (escala: string, d: number, inicio: string, fim: string) => {
    const r = await api.pedir('admin', 'GET', `/api/escalas/${escala}/mes/${mes}/candidatos?unidade=${api.ids.secao}&data=${dia(d)}&inicio=${inicio}&fim=${fim}`);
    expect(r.status).toBe(200);
    return ((await r.json()) as { emChoque: { militarId: string }[] }).emChoque.map((x) => x.militarId);
  };

  beforeAll(async () => {
    // o GB tem o "Resgate Mar" (14–20); a 1ª SB já o usa numa escala e depois adapta o "resgate mar" dela (08–12), que encobre o do GB pela ligação
    marGb = await servico(api.ids.gb, 'Resgate Mar', '14:00', '20:00');
    mar = await escalaDe('Mar da SB', marGb);
    const copiaMar = await servico(api.ids.secao, 'resgate mar', '08:00', '12:00', adapta(marGb));
    guardaSb = await servico(api.ids.secao, 'Guarda Mar', '13:00', '19:00');
    guarda = await escalaDe('Guarda da SB', guardaSb);
    turnoMar = await turnoDo(marGb);
    turnoGuarda = await turnoDo(guardaSb);
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const alfa = await equipePadrao(api.banco, 'Alfa');
    for (const [i, nome] of (['comMar', 'comGuarda', 'comOsDois'] as const).entries()) {
      quem[nome] = await inserir(api.banco, 'militar', { matricula: `100730-${i}`, posto_grad_id: posto, nome_guerra: nome.toUpperCase(), antiguidade: 800 + i });
      await inserir(api.banco, 'rastreio', { militar_id: quem[nome], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: `${atual}-01` });
    }
    await gravar(quem.comMar, mar, marGb, turnoMar, 5);
    await gravar(quem.comGuarda, guarda, guardaSb, turnoGuarda, 6);
    await gravar(quem.comOsDois, mar, marGb, turnoMar, 7);
    await gravar(quem.comOsDois, guarda, guardaSb, turnoGuarda, 7);
    // a adaptação só encobre a origem no mês em que ela também tem serviço gravado (sem ele, cederia à origem, que tem): um dia em que ninguém mais está de serviço
    await gravar(quem.comMar, await escalaDe('Resgate da SB', copiaMar), copiaMar, await turnoDo(copiaMar), 20);
  });

  it('quem já está no serviço encoberto aparece em choque na vaga de horário que cruza o dele', async () => {
    expect(await emChoque(guarda, 5, '13:00', '19:00')).toContain(quem.comMar);
  });

  it('a escala que liga o serviço de cima passa a ler a adaptação em vigor: a faixa do de cima (14–20) já não existe, e a da adaptação (08–12) existe', async () => {
    const antiga = await api.pedir('admin', 'GET', `/api/escalas/${mar}/mes/${mes}/candidatos?unidade=${api.ids.secao}&data=${dia(6)}&inicio=14:00&fim=20:00`);
    expect(antiga.status).toBe(400);
    expect(await emChoque(mar, 6, '08:00', '12:00')).not.toContain(quem.comGuarda);
  });

  it('a Grade marca o choque, e o painel do dia diz de quem é o serviço sem mudar o nome na lista', async () => {
    const grade = (await (await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${mes}`)).json()) as { grupos: { linhas: { militarId: string; choques: string[] }[] }[] };
    expect(grade.grupos.flatMap((g) => g.linhas).find((l) => l.militarId === quem.comOsDois)!.choques).toContain(dia(7));
    const painel = (await (await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${mes}/militares/${quem.comOsDois}/dias/${dia(7)}`)).json()) as { choques: string[]; servicos: { servico: { nome: string } }[] };
    expect(painel.choques.join(' ')).toContain('Resgate Mar (2º GB) A (14h às 20h)');
    expect(painel.servicos.map((x) => x.servico.nome).sort()).toEqual(['Guarda Mar', 'Resgate Mar']);
  });

  it('a adaptação inativa não encobre: os horários de choque usam o de cima', async () => {
    const doGb = await servico(api.ids.gb, 'Apoio H', '07:00', '19:00');
    const meu = await servico(api.ids.secao, 'apoio h', '09:00', '17:00', adapta(doGb));
    await situacao(meu, false);
    const h = (await horariosDaUnidade(api.banco, api.ids.secao, mes)).horarios;
    expect(h['Apoio H|A']).toBeDefined();
    expect(h['apoio h|A']).toBeUndefined();
  });
});

describe('6.98.5: a ficha lida de uma unidade acima da dona, e o "Onde é usada"', () => {
  let guarnicao: string;
  let daSb: string;
  let daIrma: string;
  // o "Onde é usada" mostra os vínculos em vigor hoje
  const mes = atual;

  beforeAll(async () => {
    const irma = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const funcao = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Função de uso' })).json()).id as string;
    guarnicao = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'AR de uso', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 2, cnhExigida: null }] } })).json()).id as string;
    const plantao = ((await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/servicos`, servicoNovo('Uso do GB'))).json()) as Servico).id;
    expect((await api.pedir('admin', 'POST', `/api/servicos/${plantao}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).status).toBeLessThan(300);
    const escala = async (unidade: string, nome: string) => {
      const e = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome })).json()).id as string;
      expect((await api.pedir('admin', 'PUT', `/api/escalas/${e}/servicos`, { servicoIds: [plantao] })).status).toBe(200);
      expect((await api.pedir('admin', 'PUT', `/api/escalas/${e}/vinculos/${mes}`, { itens: [{ modeloId: guarnicao, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
      return e;
    };
    daSb = await escala(api.ids.secao, 'Uso na 1ª SB');
    daIrma = await escala(irma, 'Uso na 2ª SB');
  });

  it('a unidade acima da dona abre a ficha como dona dela: 200, sem a marca', async () => {
    for (const unidade of [api.ids.gb, api.ids.raiz]) {
      const r = await api.pedir('admin', 'GET', `/api/escalas/${daSb}?unidade=${unidade}`);
      expect(r.status).toBe(200);
      expect((await r.json()).herdadoDe ?? null).toBeNull();
    }
  });

  it('o "Onde é usada" lido de baixo não traz a escala da seção irmã; lido pela dona, traz as duas', async () => {
    const usos = async (consulta: string) => ((await (await api.pedir('admin', 'GET', `/api/guarnicoes/${guarnicao}${consulta}`)).json()) as { usadaEm: { escalaId: string }[] }).usadaEm.map((u) => u.escalaId).sort();
    expect(await usos(`?unidade=${api.ids.secao}`)).toEqual([daSb]);
    expect(await usos('')).toEqual([daSb, daIrma].sort());
  });
});

describe('6.98.6: as listas conhecem a adaptação e a trava', () => {
  let origem: string;
  let copia: string;
  const daSb = async () => (await lista<Servico>(api.ids.secao, 'servicos')).filter((x) => x.id === origem || x.id === copia);
  const comDesde = (desde: string) => api.banco.query('update servico set adaptacao_desde = $2::date where id = $1', [copia, `${desde}-01`]);

  beforeAll(async () => {
    origem = await criarServico(api.ids.gb, 'Reserva 986');
    copia = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Reserva da SB', tipo: 'diaria', cor: '#2F8F5B', adapta_id: origem, adaptacao_desde: `${somarMeses(atual, 1)}-01` });
  });

  it('antes do início, a lista mostra a origem e a adaptação, com de quem é e desde quando', async () => {
    const l = await daSb();
    expect(l.map((x) => x.id).sort()).toEqual([origem, copia].sort());
    expect(l.find((x) => x.id === copia)!.adaptacao).toEqual({ origemId: origem, origemNome: 'Reserva 986', de: '2º GB', desde: somarMeses(atual, 1), ate: null });
    expect(l.find((x) => x.id === origem)!.adaptacao ?? null).toBeNull();
  });

  it('a partir do início, a lista mostra só a adaptação', async () => {
    await comDesde(atual);
    expect((await daSb()).map((x) => x.id)).toEqual([copia]);
  });

  it('com a origem travada desde o mês passado, aparecem as duas e a adaptação sai guardada', async () => {
    const admin = (await api.banco.query<{ id: string }>('select id from usuario where id = $1', [api.usuarios.admin])).rows[0]!.id;
    const trava = await inserir(api.banco, 'trava', { assunto: 'servicos', unidade_id: api.ids.gb, item_id: origem, marcada_por: admin, marcada_em: `${somarMeses(atual, -1)}-10T12:00:00-03:00` });
    const l = await daSb();
    expect(l.map((x) => x.id).sort()).toEqual([origem, copia].sort());
    expect(l.find((x) => x.id === copia)!.guardadoPor).toBe('2º GB');
    await api.banco.query('delete from trava where id = $1', [trava]);
  });

  it('as listas de guarnições e de escalas também trazem a adaptação', async () => {
    const g = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.gb, nome: 'Viatura 986' });
    const gc = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.secao, nome: 'Viatura 986', adapta_id: g, adaptacao_desde: `${atual}-01` });
    await inserir(api.banco, 'modelo_guarnicao_versao', { modelo_id: gc, vigencia_desde: `${atual}-01`, ativa: true });
    expect((await lista<LinhaGuarnicao>(api.ids.secao, 'guarnicoes')).find((x) => x.id === gc)!.adaptacao).toMatchObject({ origemId: g, de: '2º GB' });
    const e = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Rotina 986', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    const ec = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Rotina 986', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos', adapta_id: e, adaptacao_desde: `${atual}-01` });
    const escalas = await lista<LinhaEscala>(api.ids.secao, 'escalas');
    expect(escalas.find((x) => x.id === ec)!.adaptacao).toMatchObject({ origemId: e, de: '2º GB', desde: atual });
    expect(escalas.some((x) => x.id === e)).toBe(false);
  });
});

describe('6.98.6: a trava do tema do 2º GB não troca o item do GB pelo do CBMPE', () => {
  it('a 1ª SB continua lendo o do 2º GB', async () => {
    const doRaiz = await criarServico(api.ids.raiz, 'Meio 986');
    const doGb = await criarServico(api.ids.gb, 'meio 986', 'diaria', adapta(doRaiz));
    const trava = await inserir(api.banco, 'trava', { assunto: 'servicos', unidade_id: api.ids.gb, marcada_por: api.usuarios.admin, marcada_em: `${somarMeses(atual, -1)}-10T12:00:00-03:00` });
    expect((await lista<Servico>(api.ids.secao, 'servicos')).filter((s) => normalizar(s.nome) === normalizar('Meio 986')).map((s) => s.id)).toEqual([doGb]);
    await api.banco.query('delete from trava where id = $1', [trava]);
  });
});
