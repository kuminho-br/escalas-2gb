import { MSG_DESCANSO_DO_PJES } from 'contratos';
import { MSG_SO_PRONTO } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BLOCO_DE_PJES, conferenciaDeFora, JA_ESCALADO, motivoDeFora, MSG_EXTERNO_SO_EM_OPERACOES, type RegraRelevavel } from '../src/escala/elegibilidade.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.324 (RN-87): a elegibilidade releva uma regra escolhida e segue conferindo as outras. Cenário fictício, na 1ª SB: Pronto (08h às 20h, só do Pronto), Madrugada (ordinário, 06h às 14h),
// JES (PJES, 09h às 17h), JES Noite (PJES, 19h às 07h), Bioma (diária, A das 08h às 16h e C das 16h às 00h), numa escala só.
fixarHoje();

let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let motorista: string;
const servico: Record<string, { id: string; turno: string; turnoC?: string }> = {};
const militar: Record<string, string> = {};
const atual = '2026-11';
const dia = (n: number) => `${atual}-${String(n).padStart(2, '0')}`;
const D = dia(10);
const FAIXA = { PRONTO: { inicio: '08:00', fim: '20:00' }, MADRUGADA: { inicio: '06:00', fim: '14:00' }, JES: { inicio: '09:00', fim: '17:00' }, BIOMA_C: { inicio: '16:00', fim: '00:00' } };
const secao = () => `/api/unidades/${api.ids.secao}`;
const SEM_CNH = 'Sem a CNH exigida';
const NAO_LOTADO = 'Não está lotado na seção neste dia';
const relevar = (...r: RegraRelevavel[]) => new Set<RegraRelevavel>(r);

let seq = 0;
async function criarMilitar(nome: string, extra: { cnh?: string[]; jes?: boolean; jornada?: 'pronto' | 'adm'; unidadeId?: string } = {}) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `108${800 + seq}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, motorista: (extra.cnh ?? []).length > 0, cnh: extra.cnh ?? [], voluntario_pjes: extra.jes ?? true, de_teste: true,
  });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: extra.unidadeId ?? api.ids.secao, jornada: extra.jornada ?? 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const alocar = (nome: string, servicoNome: string, data: string, turno = servico[servicoNome]!.turno) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: turno, data, origem: 'manual' });
const vaga = (data: string, faixa: { inicio: string; fim: string }, comMotorista = false) => ({
  escalaId, unidadeId: api.ids.secao, data, ...faixa, guarnicaoId: comMotorista ? abt : null, funcaoId: comMotorista ? motorista : null,
});
const pedir = (nome: string, data: string, faixa: { inicio: string; fim: string }, servicoNome: string, comMotorista = false, turno = servico[servicoNome]!.turno) => ({ ...vaga(data, faixa, comMotorista), militarId: militar[nome]!, turnoId: turno });

beforeAll(async () => {
  api = await montarApi();
  const novo = async (nome: string, tipo: string, inicio: string, fim: string, extra: Record<string, unknown> = {}) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', ...extra });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim }) };
  };
  await novo('Pronto', 'ordinario', '08:00', '20:00', { quem_tira: 'pronto' });
  await novo('Madrugada', 'ordinario', '06:00', '14:00');
  await novo('JES', 'pjes', '09:00', '17:00');
  await novo('JES Noite', 'pjes', '19:00', '07:00');
  await novo('Bioma', 'diaria', '08:00', '16:00');
  await novo('JES Dia', 'pjes', '08:00', '20:00');
  await novo('JES Noite 2', 'pjes', '20:00', '08:00');
  servico.Bioma!.turnoC = await inserir(api.banco, 'turno', { servico_id: servico.Bioma!.id, letra: 'C', inicio: '16:00', fim: '00:00' });
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: Object.values(servico).map((s) => s.id) })).status).toBe(200);
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }] },
  });
  abt = ((await g.json()) as { id: string }).id;
  for (const nome of ['AFASTADO', 'AFASTCHOQUE', 'APTO', 'DESCANSO', 'DESCANSOCHOQUE', 'DIARIAS']) await criarMilitar(nome);
  await criarMilitar('CNHB', { cnh: ['B'] });
  await criarMilitar('NAOJES', { jes: false });
  await criarMilitar('ADMIN', { jornada: 'adm' });
  await criarMilitar('OUTRASECAO2', { unidadeId: (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id });
  const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
  for (const nome of ['AFASTADO', 'AFASTCHOQUE']) await inserir(api.banco, 'afastamento', { militar_id: militar[nome], tipo_afastamento_id: tipo, inicio: dia(8), fim: dia(12) });
  // o choque: o afastado também tem a Madrugada (06h às 14h) neste dia, que se sobrepõe ao Pronto (08h às 20h)
  await alocar('AFASTCHOQUE', 'Madrugada', D);
  // o descanso: o JES Noite da véspera termina às 07h; o Pronto das 08h fica sem o descanso de 12h, e a Madrugada das 06h se sobrepõe a ele
  for (const nome of ['DESCANSO', 'DESCANSOCHOQUE']) await alocar(nome, 'JES Noite', dia(9));
  // a diária das 08h às 16h do dia: a das 16h às 00h, no mesmo dia, é a segunda
  await alocar('DIARIAS', 'Bioma', D);
});
afterAll(async () => {
  await api.fechar();
});

describe('relevar uma regra: o motivo some e vai para relevados', () => {
  it('relevar afastamento: o afastado passa e o motivo vai para relevados', async () => {
    const v = pedir('AFASTADO', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('afastamento') })).toEqual({ motivo: null, relevados: ['Afastado'] });
    // sem a opção, o motivo é o de hoje, e motivoDeFora devolve o mesmo
    expect(await conferenciaDeFora(api.banco, v)).toEqual({ motivo: 'Afastado', relevados: [] });
    expect(await motivoDeFora(api.banco, v)).toBe('Afastado');
  });

  it('relevar afastamento não esconde o choque: o motivo é o do choque e o afastamento fica nos relevados', async () => {
    const v = pedir('AFASTCHOQUE', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('afastamento') })).toEqual({ motivo: 'Choque de horário', relevados: ['Afastado'] });
    expect(await motivoDeFora(api.banco, v)).toBe('Afastado');
  });

  it('relevar descanso_pjes só releva o descanso, não a sobreposição', async () => {
    const semDescanso = pedir('DESCANSO', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, semDescanso, { relevar: relevar('descanso_pjes') })).toEqual({ motivo: null, relevados: [MSG_DESCANSO_DO_PJES] });
    expect(await conferenciaDeFora(api.banco, semDescanso)).toEqual({ motivo: MSG_DESCANSO_DO_PJES, relevados: [] });
    // a Madrugada (06h às 14h) começa antes de o JES Noite acabar (07h): é sobreposição, e a chave não a libera
    const sobreposta = pedir('DESCANSOCHOQUE', D, FAIXA.MADRUGADA, 'Madrugada');
    expect(await conferenciaDeFora(api.banco, sobreposta, { relevar: relevar('descanso_pjes') })).toEqual({ motivo: 'Choque de horário', relevados: [] });
    expect(await motivoDeFora(api.banco, sobreposta)).toBe('Choque de horário');
  });

  it('relevar cnh: quem não tem a CNH da vaga passa, com o motivo nos relevados', async () => {
    const v = pedir('CNHB', D, FAIXA.PRONTO, 'Pronto', true);
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('cnh') })).toEqual({ motivo: null, relevados: [SEM_CNH] });
    expect(await conferenciaDeFora(api.banco, v)).toEqual({ motivo: SEM_CNH, relevados: [] });
  });

  it('relevar voluntario_pjes: quem não é voluntário PJES assume o PJES, com o motivo nos relevados', async () => {
    const v = pedir('NAOJES', D, FAIXA.JES, 'JES');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('voluntario_pjes') })).toEqual({ motivo: null, relevados: ['Não é voluntário PJES'] });
    expect(await motivoDeFora(api.banco, v)).toBe('Não é voluntário PJES');
  });

  it('relevar diaria_unica: quem já tem uma diária no dia assume a segunda, com o motivo nos relevados', async () => {
    const v = pedir('DIARIAS', D, FAIXA.BIOMA_C, 'Bioma', false, servico.Bioma!.turnoC);
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('diaria_unica') })).toEqual({ motivo: null, relevados: ['Já tem uma diária neste dia'] });
    expect(await motivoDeFora(api.banco, v)).toBe('Já tem uma diária neste dia');
  });

  it('relevar jornada: o Adm assume o serviço só do Pronto, com o motivo nos relevados', async () => {
    const v = pedir('ADMIN', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('jornada') })).toEqual({ motivo: null, relevados: [MSG_SO_PRONTO] });
    expect(await motivoDeFora(api.banco, v)).toBe(MSG_SO_PRONTO);
  });

  it('o que não tem chave nunca é relevado: já escalado neste horário e o militar já com o serviço', async () => {
    const todas = relevar('afastamento', 'cnh', 'voluntario_pjes', 'diaria_unica', 'descanso_pjes', 'jornada', 'lotacao');
    // o Pronto das 08h às 20h, quando o militar já tem o Pronto no mesmo horário
    await alocar('APTO', 'Pronto', D);
    expect(await conferenciaDeFora(api.banco, pedir('APTO', D, FAIXA.PRONTO, 'Pronto'), { relevar: todas, deQualquerLotacao: true })).toEqual({ motivo: JA_ESCALADO, relevados: [] });
  });

  it('relevar vários: um militar com duas regras barrando passa com as duas nos relevados', async () => {
    // afastado e sem a CNH da vaga: as duas regras do militar
    await criarMilitar('DOISMOTIVOS', { cnh: ['B'] });
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.DOISMOTIVOS, tipo_afastamento_id: tipo, inicio: dia(8), fim: dia(12) });
    const v = pedir('DOISMOTIVOS', D, FAIXA.PRONTO, 'Pronto', true);
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('afastamento') })).toEqual({ motivo: SEM_CNH, relevados: ['Afastado'] });
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('afastamento', 'cnh') })).toEqual({ motivo: null, relevados: ['Afastado', SEM_CNH] });
  });

  it('relevar descanso_pjes também releva o bloco de PJES seguidos que passa de 24 h', async () => {
    // o JES Dia e o JES Noite 2 do dia 20 já são 24 h colados; o terceiro, colado, passa do bloco
    await criarMilitar('BLOCO');
    await alocar('BLOCO', 'JES Dia', dia(20));
    await alocar('BLOCO', 'JES Noite 2', dia(20));
    const v = pedir('BLOCO', dia(21), FAIXA.PRONTO, 'JES Dia');
    expect(await conferenciaDeFora(api.banco, v)).toEqual({ motivo: BLOCO_DE_PJES, relevados: [] });
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('descanso_pjes') })).toEqual({ motivo: null, relevados: [BLOCO_DE_PJES] });
  });
});

describe('a lotação: o militar de outra seção', () => {
  it('deQualquerLotacao com lotacao relevada: o militar de outra seção é avaliado', async () => {
    const v = pedir('OUTRASECAO2', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('lotacao'), deQualquerLotacao: true })).toEqual({ motivo: null, relevados: [NAO_LOTADO] });
  });

  it('sem a opção, o motivo continua sendo o de não estar lotado na seção', async () => {
    const v = pedir('OUTRASECAO2', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v)).toEqual({ motivo: NAO_LOTADO, relevados: [] });
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('lotacao') })).toEqual({ motivo: NAO_LOTADO, relevados: [] });
    expect(await conferenciaDeFora(api.banco, v, { deQualquerLotacao: true })).toEqual({ motivo: NAO_LOTADO, relevados: [] });
    expect(await motivoDeFora(api.banco, v)).toBe(NAO_LOTADO);
  });

  it('o militar de outra seção continua conferido pelas outras regras (jornada, afastamento, CNH)', async () => {
    await criarMilitar('OUTRAADM', { jornada: 'adm', unidadeId: (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id });
    const v = pedir('OUTRAADM', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('lotacao'), deQualquerLotacao: true })).toEqual({ motivo: MSG_SO_PRONTO, relevados: [NAO_LOTADO] });
  });

  it('o externo continua externo: com a lotação relevada, não assume serviço ordinário (I6)', async () => {
    // o EXT é da 2ª SB e foi trazido para a 1ª SB pelo vínculo: no Pronto (ordinário) da 1ª SB ele nunca entra, relevada a lotação ou não
    const doutra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
    await criarMilitar('EXT', { unidadeId: doutra });
    await api.banco.query('insert into vinculo_externo (militar_id, unidade_id, desde) values ($1, $2, $3::date)', [militar.EXT, api.ids.secao, `${atual}-01`]);
    const v = pedir('EXT', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v)).toEqual({ motivo: MSG_EXTERNO_SO_EM_OPERACOES, relevados: [] });
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('lotacao'), deQualquerLotacao: true })).toEqual({ motivo: MSG_EXTERNO_SO_EM_OPERACOES, relevados: [] });
  });

  it('quem é da própria seção não ganha o relevado de lotação', async () => {
    const v = pedir('AFASTADO', D, FAIXA.PRONTO, 'Pronto');
    expect(await conferenciaDeFora(api.banco, v, { relevar: relevar('lotacao', 'afastamento'), deQualquerLotacao: true })).toEqual({ motivo: null, relevados: ['Afastado'] });
  });
});
