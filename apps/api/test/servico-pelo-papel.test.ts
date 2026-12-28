import { somarMeses, type Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { servicosDosPapeis } from '../src/cadastros/servico-do-papel.ts';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { desligarOCenarioAntigo, inserir } from './banco-teste.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.307.3 (Herança, etapa 5, parte 3): o serviço fixo, que era reconhecido pelo nome, sai; quem protege o serviço é o papel que ele cumpre (rodízio, administrativo, operacional) e, enquanto durar a
// trava provisória, a escala dos oficiais. Cenário fictício (D7): um grupamento próprio (a linha dele não tem nenhum outro serviço), com uma seção filha. O `admin` é o administrador da corporação.
let api: ApiDeTeste;
let gbx: string;
let filha: string;
const atual = hojeRecife().slice(0, 7);
const prox = somarMeses(atual, 1);
const dados = (nome: string, extra: Record<string, unknown> = {}) => ({ nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });
const erro = async (r: Response) => ((await r.json()) as { erro?: string }).erro;
const criar = async (nome: string, extra: Record<string, unknown> = {}, unidade = gbx) => {
  const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade}/servicos`, dados(nome, extra));
  expect(r.status).toBe(201);
  return (await r.json()) as Servico;
};
const editar = (s: Servico, nome: string, extra: Record<string, unknown> = {}) => api.pedir('admin', 'PATCH', `/api/servicos/${s.id}`, dados(nome, { tipo: s.tipo, ...extra }));
const situacao = (s: Servico, ativo: boolean) => api.pedir('admin', 'POST', `/api/servicos/${s.id}/situacao`, { ativo });
const darPapel = (unidade: string, papel: string, servicoId: string) =>
  api.banco.query('insert into servico_do_papel (unidade_id, papel, servico_id) values ($1, $2, $3) on conflict (unidade_id, papel) do update set servico_id = excluded.servico_id', [unidade, papel, servicoId]);
const turnoA = async (s: Servico) => {
  const r = await api.pedir('admin', 'POST', `/api/servicos/${s.id}/turnos`, { letra: 'A', inicio: '08:00', fim: '16:00' });
  expect(r.status).toBe(201);
};
const FRASE_DESATIVAR = (nome: string, papel: string) => `O serviço "${nome}" é o ${papel} desta unidade. Escolha outro serviço para esse papel antes de desativá-lo.`;
const FRASE_TIPO = (nome: string, papel: string) => `O serviço "${nome}" é o ${papel} desta unidade e precisa ser do tipo Ordinário.`;

beforeAll(async () => {
  api = await montarApi();
  await desligarOCenarioAntigo(api.banco); // o que se prova é a API de verdade: sem marca nem papel pelo nome
  const raiz = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  gbx = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '5º GB PP', nome: 'Quinto Grupamento de teste', mae_id: raiz, desde: '2020-01-01' });
  filha = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '1ª SB PP', nome: 'Seção filha de teste', mae_id: gbx, desde: '2020-01-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o papel protege o serviço', () => {
  let pronto: Servico;
  beforeAll(async () => {
    pronto = await criar('Pronto');
    await darPapel(gbx, 'rodizio', pronto.id);
  });

  it('a leitura diz o papel do serviço, e o serviço sem papel vem com a lista vazia', async () => {
    const bioma = await criar('Bioma Teste', { tipo: 'diaria' });
    const lista: Servico[] = await (await api.pedir('admin', 'GET', `/api/unidades/${gbx}/servicos`)).json();
    expect(lista.find((x) => x.id === pronto.id)?.papeis).toEqual(['rodizio']);
    expect(lista.find((x) => x.id === bioma.id)?.papeis).toEqual([]);
    expect(((await (await api.pedir('admin', 'GET', `/api/servicos/${pronto.id}`)).json()) as Servico).papeis).toEqual(['rodizio']);
    expect(lista.find((x) => x.id === pronto.id)).not.toHaveProperty('fixo');
  });

  it('papelNaoDesativa: desativar o serviço do rodízio é 409, com a frase da tela; reativar e desativar outro serviço seguem livres', async () => {
    const r = await situacao(pronto, false);
    expect([r.status, await erro(r)]).toEqual([409, FRASE_DESATIVAR('Pronto', 'Serviço do rodízio das equipes')]);
    expect((await situacao(pronto, true)).status).toBe(200);
    const outro = await criar('Reforço fictício');
    expect((await situacao(outro, false)).status).toBe(200);
  });

  it('papelPrecisaSerOrdinario: mudar o tipo do serviço do rodízio para PJES é 409, com a frase da tela; mudar só a cor é 200', async () => {
    const r = await editar(pronto, 'Pronto', { tipo: 'pjes' });
    expect([r.status, await erro(r)]).toEqual([409, FRASE_TIPO('Pronto', 'Serviço do rodízio das equipes')]);
    expect((await editar(pronto, 'Pronto', { cor: '#123456' })).status).toBe(200);
    expect(((await (await api.pedir('admin', 'GET', `/api/servicos/${pronto.id}`)).json()) as Servico).tipo).toBe('ordinario');
  });

  it('renomearORodizio: renomear o Pronto para "Prontidão" é 200, o papel segue nele e a leitura do rodízio acha o mesmo serviço', async () => {
    const r = await editar(pronto, 'Prontidão');
    expect(r.status).toBe(200);
    expect(((await r.json()) as Servico)).toMatchObject({ nome: 'Prontidão', papeis: ['rodizio'] });
    expect((await servicosDosPapeis(api.banco, gbx)).rodizio).toBe(pronto.id);
    // o papel continua protegendo, agora com o nome novo
    expect(await erro(await situacao({ ...pronto, nome: 'Prontidão' }, false))).toBe(FRASE_DESATIVAR('Prontidão', 'Serviço do rodízio das equipes'));
  });

  it('trocaOPapelDepoisDesativa: com o papel administrativo trocado para outro serviço, desativar o antigo é 200 (e antes da troca era 409)', async () => {
    const antigo = await criar('Expediente', { semEscala: true });
    const novo = await criar('Expediente Novo', { semEscala: true });
    await turnoA(antigo);
    await turnoA(novo);
    await darPapel(gbx, 'administrativo', antigo.id);
    expect(await erro(await situacao(antigo, false))).toBe(FRASE_DESATIVAR('Expediente', 'Serviço Administrativo'));
    const troca = await api.pedir('admin', 'PUT', `/api/unidades/${gbx}/servicos-dos-papeis`, { papel: 'administrativo', servicoId: novo.id });
    expect(troca.status).toBe(200);
    expect((await situacao(antigo, false)).status).toBe(200);
    // o novo passou a ser o protegido
    expect(await erro(await situacao(novo, false))).toBe(FRASE_DESATIVAR('Expediente Novo', 'Serviço Administrativo'));
  });

  it('jesSemProtecao: o JES, que não cumpre papel nem está numa escala dos oficiais, pode ser renomeado e desativado', async () => {
    const jes = await criar('JES', { tipo: 'pjes' });
    expect(jes.papeis).toEqual([]);
    expect((await editar(jes, 'JES do Bioma')).status).toBe(200);
    expect((await situacao(jes, false)).status).toBe(200);
  });
});

describe('travaDosOficiais: o serviço que está numa escala dos oficiais', () => {
  it('não se desativa nem muda de tipo enquanto estiver nela; renomear é 200; tirado da escala, desativar é 200', async () => {
    const jes = await criar('JES dos Oficiais', { tipo: 'pjes' });
    const escala = await inserir(api.banco, 'escala', { unidade_id: gbx, nome: 'Oficiais', titulo: 'Oficiais', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, jes.id]);
    const frase = (nome: string) => `O serviço "${nome}" está na escala dos oficiais "Oficiais". Tire-o dessa escala antes de desativá-lo ou de mudar o tipo.`;
    const desativar = await situacao(jes, false);
    expect([desativar.status, await erro(desativar)]).toEqual([409, frase('JES dos Oficiais')]);
    const tipo = await editar(jes, 'JES dos Oficiais', { tipo: 'diaria' });
    expect([tipo.status, await erro(tipo)]).toEqual([409, frase('JES dos Oficiais')]);
    // a cor e o nome seguem livres
    const renomeado = await editar(jes, 'JES Oficiais', { cor: '#112233' });
    expect(renomeado.status).toBe(200);
    expect(await erro(await situacao({ ...jes, nome: 'JES Oficiais' }, false))).toBe(frase('JES Oficiais'));
    await api.banco.query('delete from escala_servico where escala_id = $1', [escala]);
    expect((await situacao(jes, false)).status).toBe(200);
  });

  it('a escala que não é dos oficiais não trava', async () => {
    const s = await criar('Serviço de escala comum');
    const comum = await inserir(api.banco, 'escala', { unidade_id: gbx, nome: 'Comum', titulo: 'Comum', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [comum, s.id]);
    expect((await situacao(s, false)).status).toBe(200);
  });
});

describe('adaptarQualquerServico', () => {
  it('adaptar o Pronto (o serviço do rodízio) é 201, com nome próprio; a segunda adaptação na mesma unidade é recusada pela adaptação aberta, e não pelo "fixo"', async () => {
    const origem = (await (await api.pedir('admin', 'GET', `/api/unidades/${gbx}/servicos`)).json() as Servico[]).find((s) => s.papeis?.includes('rodizio'))!;
    const r = await api.pedir('admin', 'POST', `/api/servicos/${origem.id}/adaptar`, { unidadeId: filha, desde: prox, nome: 'Plantão da Filha' });
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: string };
    expect((await api.banco.query<{ nome: string; adapta_id: string }>('select nome, adapta_id from servico where id = $1', [id])).rows[0]).toEqual({ nome: 'Plantão da Filha', adapta_id: origem.id });
    // a cópia vale pelo papel da origem (a conferência do papel e a pré-escala a tratam como ele): leva a mesma proteção
    const copia = (await (await api.pedir('admin', 'GET', `/api/servicos/${id}`)).json()) as Servico;
    expect(copia.papeis).toEqual(['rodizio']);
    const tipo = await api.pedir('admin', 'PATCH', `/api/servicos/${id}`, dados('Plantão da Filha', { tipo: 'pjes' }));
    expect([tipo.status, await erro(tipo)]).toEqual([409, FRASE_TIPO('Plantão da Filha', 'Serviço do rodízio das equipes')]);
    // trocado o rodízio na seção da cópia, a cópia deixa de ser o papel: sai a proteção e ela se desativa (a frase "escolha outro serviço" fica cumprível)
    const outroRodizio = await criar('Rodízio da filha', {}, filha);
    for (const letra of ['A', 'B']) expect((await api.pedir('admin', 'POST', `/api/servicos/${outroRodizio.id}/turnos`, { letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00' })).status).toBe(201);
    expect((await api.pedir('admin', 'PUT', `/api/unidades/${filha}/servicos-dos-papeis`, { papel: 'rodizio', servicoId: outroRodizio.id })).status).toBe(200);
    expect(((await (await api.pedir('admin', 'GET', `/api/servicos/${id}`)).json()) as Servico).papeis).toEqual([]);
    expect((await situacao({ ...copia, id } as Servico, false)).status).toBe(200);
    const sem = await api.pedir('admin', 'POST', `/api/servicos/${origem.id}/adaptar`, { unidadeId: filha, desde: somarMeses(prox, 1) });
    expect(sem.status).toBe(409); // a filha já adaptou: o que prova é que a recusa é a da adaptação aberta, e não a do "fixo"
    expect((await erro(sem))?.includes('fixo')).toBe(false);
  });
});

describe('importacaoNovoAsDuas: a planilha de serviços sem o nome decidindo', () => {
  const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
  const CAB_E = ['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS'];
  const CAB_V = ['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO'];
  const enviar = async (unidade: string, turnos: (string | number | null)[][], confirmar: boolean) => {
    const arquivo = await planilha({ TURNOS: [CAB_T, ...turnos], ESCALAS: [CAB_E], 'GUARNIÇÕES POR ESCALA': [CAB_V] });
    const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade}/importacao/servicos-escalas${confirmar ? '?confirmar=1' : ''}`, formulario(arquivo));
    expect(r.status).toBe(200);
    return (await r.json()) as { avisos: string[] };
  };
  const doBanco = async (unidade: string, nome: string) =>
    (await api.banco.query<{ tipo: string; quem_tira: string; tira_do_expediente: boolean; sem_escala: boolean }>('select tipo, quem_tira, tira_do_expediente, sem_escala from servico where unidade_id = $1 and nome = $2', [unidade, nome])).rows[0];

  it('o serviço novo entra como "As duas", com o aviso exato; sem a coluna de tipo, vale Ordinário (com o aviso do tipo); o nome não decide nada; os que já existem não mudam', async () => {
    const outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '2ª SB PP', nome: 'Seção irmã de teste', mae_id: gbx, desde: '2020-01-01' });
    // Pronto, Saldo e JES, sem tipo: ordinário (o JES não vira PJES pelo nome); com o tipo dito, vale o dito
    const linhas = [['Pronto', 'A', '08:00', '20:00', 12, '', ''], ['Saldo', 'A', '08:00', '20:00', 12, '', ''], ['JES', 'A', '08:00', '20:00', 12, 'PJES', ''], ['Reforço da planilha', 'A', '08:00', '20:00', 12, 'Ordinário', '']];
    const previa = await enviar(outra, linhas, false);
    for (const n of ['Pronto', 'Saldo', 'JES', 'Reforço da planilha']) expect(previa.avisos).toContain(`Serviço ${n}: entra como "As duas" em quem tira; ajuste no cadastro se for só do Pronto ou só do ADM.`);
    expect(previa.avisos).toContain('Confira o tipo do serviço Pronto: entrou como ordinário.');
    expect(previa.avisos.some((a) => a.includes('Confira o tipo do serviço JES'))).toBe(false);
    await enviar(outra, linhas, true);
    expect(await doBanco(outra, 'Pronto')).toMatchObject({ tipo: 'ordinario', quem_tira: 'ambas', tira_do_expediente: false, sem_escala: false });
    expect(await doBanco(outra, 'Saldo')).toMatchObject({ tipo: 'ordinario', quem_tira: 'ambas' });
    expect(await doBanco(outra, 'JES')).toMatchObject({ tipo: 'pjes', quem_tira: 'ambas' });
    // a planilha antiga de novo, agora com os serviços já existentes: nada muda neles e o aviso de "As duas" não vem mais
    await api.banco.query("update servico set quem_tira = 'pronto', tipo = 'diaria' where unidade_id = $1 and nome = 'Pronto'", [outra]);
    expect((await enviar(outra, [['Pronto', 'A', '08:00', '20:00', 12, '', '']], false)).avisos.some((a) => a.includes('entra como'))).toBe(false);
    await enviar(outra, [['Pronto', 'A', '08:00', '20:00', 12, '', '']], true);
    expect(await doBanco(outra, 'Pronto')).toMatchObject({ tipo: 'diaria', quem_tira: 'pronto' });
  });
  it('a planilha não muda o tipo do serviço do papel nem o do que está numa escala dos oficiais: problema na linha, com a mesma frase da ficha, e nada muda', async () => {
    const raiz = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    const gby = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '6º GB PP', nome: 'Sexto Grupamento de teste', mae_id: raiz, desde: '2020-01-01' });
    const imp = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '3ª SB PP', nome: 'Seção da planilha de teste', mae_id: gby, desde: '2020-01-01' });
    const pronto = await criar('Pronto', {}, imp);
    await darPapel(imp, 'rodizio', pronto.id);
    const jes = await criar('JES da Rodada', { tipo: 'pjes' }, imp);
    const escala = await inserir(api.banco, 'escala', { unidade_id: imp, nome: 'Oficiais da planilha', titulo: 'Oficiais', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, jes.id]);
    const linhas = [['Pronto', 'A', '08:00', '20:00', 12, 'Diária', ''], ['JES da Rodada', 'A', '08:00', '20:00', 12, 'Ordinário', '']];
    const arquivo = await planilha({ TURNOS: [CAB_T, ...linhas], ESCALAS: [CAB_E], 'GUARNIÇÕES POR ESCALA': [CAB_V] });
    const r = await api.pedir('admin', 'POST', `/api/unidades/${imp}/importacao/servicos-escalas`, formulario(arquivo));
    const previa = (await r.json()) as { problemas: { aba: string; linha: number; mensagem: string }[] };
    expect(previa.problemas.map((p) => p.mensagem)).toEqual([
      FRASE_TIPO('Pronto', 'Serviço do rodízio das equipes'),
      'O serviço "JES da Rodada" está na escala dos oficiais "Oficiais da planilha". Tire-o dessa escala antes de desativá-lo ou de mudar o tipo.',
    ]);
    // confirmar com problema não grava nada: os dois seguem como estavam
    await api.pedir('admin', 'POST', `/api/unidades/${imp}/importacao/servicos-escalas?confirmar=1`, formulario(arquivo));
    expect((await api.banco.query<{ nome: string; tipo: string }>('select nome, tipo from servico where unidade_id = $1 order by nome', [imp])).rows).toEqual([{ nome: 'JES da Rodada', tipo: 'pjes' }, { nome: 'Pronto', tipo: 'ordinario' }]);
    // a mesma planilha com o tipo em branco, ou igual ao do cadastro, passa
    const igual = await planilha({ TURNOS: [CAB_T, ['Pronto', 'A', '08:00', '20:00', 12, '', ''], ['JES da Rodada', 'A', '08:00', '20:00', 12, 'PJES', '']], ESCALAS: [CAB_E], 'GUARNIÇÕES POR ESCALA': [CAB_V] });
    const ok = (await (await api.pedir('admin', 'POST', `/api/unidades/${imp}/importacao/servicos-escalas`, formulario(igual))).json()) as { problemas: unknown[] };
    expect(ok.problemas).toEqual([]);
  });
});
