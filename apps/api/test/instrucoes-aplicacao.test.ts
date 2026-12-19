import type { Instrucao } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.88, Task 3: o registro do adjunto e o painel. Dados fictícios (D7), dezembro de 2026: Pronto A (07–19) e B (19–07) na 1ª SB, abaixo do 2º GB (gestorGb).
// Dia 3: o adjunto FALCAO (vaga "Adjunto de dia"), ALMEIDA e CORREIA no A; VIEIRA no B; DUARTE no B do dia 2 (vira o dia às 07h); LIMA no A, num afastamento do tipo Curso que manteve o serviço
// (6.181: ele saiu da função, como numa permuta, e não conta como de serviço: sai das listas e vem em `sairamPorAfastamento`); FOLGA não está escalado.
fixarHoje('2026-12-03'); // hoje é o dia 3, o dos registros: fora da gestão só se registra no próprio dia (6.117)

let api: ApiDeTeste;
let escala: string;
let servico: { id: string; a: string; b: string };
let funcaoAdjunto: string;
let funcaoComum: string;
let instrucao: string;
let tipoDeAfastamento: (nome: string) => Promise<string>;
const pessoa: Record<string, Pessoa> = {};
const militar: Record<string, string> = {};
const DATA = '2026-12-03';
const secao = () => `/api/unidades/${api.ids.secao}`;
const nome = (n: string) => `SD ${n}`;

const alocar = (quem: string, letra: 'a' | 'b', data: string, funcao: string | null = funcaoComum) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[quem], escala_id: escala, servico_id: servico.id, turno_id: servico[letra], data, funcao_id: funcao, origem: 'manual' });
type Lista = { militarId: string; nome: string; presente: boolean; motivo: string | null }[];
type Saiu = { militarId: string; posto: string; nomeGuerra: string; afastamento: string; guarnicao: string | null; funcao: string | null };
type Resposta = {
  instrucoes: Instrucao[]; instrucaoId: string | null; podeCorrigir: boolean; adjuntoEscalado: { militarId: string; nome: string } | null; deServicoNoDia: { militarId: string; nome: string }[];
  registro: { horario: string; quemMinistrou: string; adjuntoId: string | null; observacao: string | null; registradaPor: string | null } | null; lista: Lista; sairamPorAfastamento: Saiu[]; adjuntoQueSaiu: { posto: string; nomeGuerra: string } | null;
};
const ler = async (quem: Pessoa | 'gestorGb', data = DATA, horario = ''): Promise<Resposta> => {
  const caminho = `${secao()}/aplicacao?data=${data}${horario ? `&horario=${horario}` : ''}`;
  const r = quem === 'gestorGb' ? await api.pedir('gestorGb', 'GET', caminho) : await quem.pedir('GET', caminho);
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  return (await r.json()) as Resposta;
};
const nomes = (l: Lista) => l.map((x) => x.nome);
const pedirDe = (quem: Pessoa | 'gestorGb' | 'escalante' | 'admin' | 'semPapel', metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', caminho: string, corpo?: unknown) =>
  typeof quem === 'string' ? api.pedir(quem, metodo, caminho, corpo) : quem.pedir(metodo, caminho, corpo);
/** Uma foto de mentira, gerada aqui (nunca foto real): o começo de um JPEG e o resto em zeros. */
const formDaFoto = (data: string, tamanho = 1000, nomeDoArquivo = 'foto.jpg', tipo = 'image/jpeg') => {
  const bytes = new Uint8Array(tamanho);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  const f = new FormData();
  f.append('data', data);
  f.append('arquivo', new File([bytes], nomeDoArquivo, { type: tipo }));
  return f;
};
/** Sobe uma foto e devolve a lista para o envio (vazia se quem pede não pode subir: os testes de recusa seguem sem foto). */
const foto = async (quem: Pessoa | 'gestorGb', data = DATA): Promise<string[]> => {
  const r = await pedirDe(quem, 'POST', `${secao()}/aplicacao/fotos`, formDaFoto(data));
  return r.status === 201 ? [((await r.json()) as { id: string }).id] : [];
};
const comFoto = async <T extends { data: string }>(quem: Pessoa | 'gestorGb', corpo: T) => ({ ...corpo, fotos: await foto(quem, corpo.data) });
const enviar = async (quem: Pessoa | 'gestorGb', extra: object = {}, data = DATA) => {
  const corpo = { instrucaoId: instrucao, data, horario: '10:00', quemMinistrou: 'O adjunto de dia', adjuntoId: null, participacao: [], ...extra };
  return pedirDe(quem, 'PUT', `${secao()}/aplicacao`, 'fotos' in extra ? corpo : await comFoto(quem, corpo));
};
const participacaoDe = (...quem: string[]) => quem.map((q) => ({ militarId: militar[q]!, presente: true }));

beforeAll(async () => {
  api = await montarApi();
  funcaoAdjunto = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Adjunto de dia' });
  funcaoComum = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '07:00', fim: '19:00' }), b: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '19:00', fim: '07:00' }) };
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.id] })).status).toBe(200);
  for (const [k, n] of ['FALCAO', 'ALMEIDA', 'CORREIA', 'VIEIRA', 'DUARTE', 'LIMA', 'FOLGA'].entries()) {
    pessoa[n] = await entrarComo(api, { matricula: `10098${k}-${k + 1}`, nome: n });
    militar[n] = pessoa[n]!.militarId;
    await inserir(api.banco, 'rastreio', { militar_id: militar[n], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
  }
  await alocar('FALCAO', 'a', DATA, funcaoAdjunto);
  await alocar('ALMEIDA', 'a', DATA);
  await alocar('CORREIA', 'a', DATA);
  await alocar('LIMA', 'a', DATA);
  await alocar('VIEIRA', 'b', DATA);
  await alocar('DUARTE', 'b', '2026-12-02');
  tipoDeAfastamento = async (nome) => (await api.banco.query<{ id: string }>('select id from tipo_afastamento where nome = $1', [nome])).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.LIMA, tipo_afastamento_id: await tipoDeAfastamento('Curso'), inicio: DATA, fim: DATA });
  instrucao = (await (await api.pedir('gestorGb', 'POST', `${secao()}/instrucoes`, { titulo: 'Salvamento aquático', objetivo: '', inicio: '2026-12-01', fim: '2026-12-06', quemMinistra: 'O adjunto de dia' })).json() as Instrucao).id;
  expect((await api.pedir('gestorGb', 'PUT', `${secao()}/instrucoes/config`, { funcaoAdjuntoId: funcaoAdjunto })).status).toBe(200);
});
afterAll(async () => {
  await api.fechar();
});

describe('quem estava de serviço no horário (6.88)', () => {
  it('a lista das 10:00 traz o turno A; a das 20:00, o B', async () => {
    // o LIMA manteve o serviço num afastamento (6.181): não está de serviço, e não entra
    expect(nomes((await ler('gestorGb', DATA, '10:00')).lista)).toEqual([nome('ALMEIDA'), nome('CORREIA'), nome('FALCAO')]);
    expect(nomes((await ler('gestorGb', DATA, '20:00')).lista)).toEqual([nome('VIEIRA')]);
    // o limite: às 19:00 em ponto já é o B
    expect(nomes((await ler('gestorGb', DATA, '19:00')).lista)).toEqual([nome('VIEIRA')]);
    expect(nomes((await ler('gestorGb', DATA, '07:00')).lista)).toContain(nome('FALCAO'));
  });

  it('às 03:00 do dia de serviço 02/12 entra quem está no turno de 19h às 7h que começou nele (6.204)', async () => {
    const lista = nomes((await ler('gestorGb', '2026-12-02', '03:00')).lista);
    expect(lista).toEqual([nome('DUARTE')]);
    // às 07:00 o turno da madrugada já acabou
    expect(nomes((await ler('gestorGb', DATA, '07:00')).lista)).not.toContain(nome('DUARTE'));
  });

  it('quem manteve o serviço num afastamento sai da lista de presença e vem em sairamPorAfastamento, com a guarnição e a função (6.181)', async () => {
    const r = await ler('gestorGb', DATA, '10:00');
    expect(nomes(r.lista)).not.toContain(nome('LIMA'));
    // ninguém da lista leva o tipo do afastamento: o campo deixou de existir
    for (const x of r.lista) expect(x, x.nome).not.toHaveProperty('afastamento');
    // o LIMA, sem guarnição no horário (sem posto): só quem saiu, com o tipo; a função da alocação vem como está
    expect(r.sairamPorAfastamento).toEqual([{ militarId: militar.LIMA, posto: 'SD', nomeGuerra: 'LIMA', afastamento: 'Curso', guarnicao: null, funcao: 'Combatente' }]);
    // com guarnição e função na alocação, as duas vêm
    const resgate = await inserir(api.banco, 'guarnicao', { unidade_id: api.ids.secao, nome: 'Resgate' });
    await api.banco.query('update alocacao set guarnicao_id = $2 where militar_id = $1 and data = $3::date', [militar.LIMA, resgate, DATA]);
    try {
      expect((await ler('gestorGb', DATA, '10:00')).sairamPorAfastamento).toEqual([{ militarId: militar.LIMA, posto: 'SD', nomeGuerra: 'LIMA', afastamento: 'Curso', guarnicao: 'Resgate', funcao: 'Combatente' }]);
    } finally {
      await api.banco.query('update alocacao set guarnicao_id = null where militar_id = $1 and data = $2::date', [militar.LIMA, DATA]);
    }
  });

  it('quem não cobre o horário não vem em sairamPorAfastamento, e sem horário a lista de quem saiu vem vazia', async () => {
    // o LIMA está no A (07h às 19h): às 20:00 ele não cobre o horário; sem horário, nada
    expect((await ler('gestorGb', DATA, '20:00')).sairamPorAfastamento).toEqual([]);
    expect((await ler('gestorGb', DATA)).sairamPorAfastamento).toEqual([]);
  });

  it('o turno que vira o dia: às 03:00, quem está no turno que começou na véspera e tem afastamento no dia sai da lista (Review Focus 4); num dia que o afastamento não cobre, fica nela', async () => {
    // DUARTE está no B de 02/12, que passa da meia-noite; o afastamento dele cobre só 03/12 (e sai ao fim do teste, para não mudar os outros)
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.DUARTE, tipo_afastamento_id: await tipoDeAfastamento('Curso'), inicio: DATA, fim: DATA });
    try {
      // às 03:00 de 03/12 (a madrugada do serviço de 02/12) ele cobre o horário, e o afastamento cobre 03/12, o dia em que a instrução é dada: sai da lista
      const as03 = await ler('gestorGb', '2026-12-02', '03:00');
      expect(nomes(as03.lista)).not.toContain(nome('DUARTE'));
      expect(as03.sairamPorAfastamento.map((x) => [x.nomeGuerra, x.afastamento])).toEqual([['DUARTE', 'Curso']]);
      // às 23:00 de 02/12 o mesmo turno vale para o dia 02/12, que o afastamento não cobre: continua na lista
      const naVespera = await ler('gestorGb', '2026-12-02', '23:00');
      expect(nomes(naVespera.lista)).toContain(nome('DUARTE'));
      expect(naVespera.sairamPorAfastamento).toEqual([]);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('sem registro, todos vêm marcados; sem horário, a lista vem vazia', async () => {
    const r = await ler('gestorGb', DATA, '10:00');
    expect(r.registro).toBeNull();
    expect(r.lista.every((x) => x.presente && x.motivo === null)).toBe(true);
    expect((await ler('gestorGb', DATA)).lista).toEqual([]);
    expect(r.instrucaoId).toBe(instrucao);
    expect(r.instrucoes.map((i) => i.id)).toEqual([instrucao]);
  });
});

describe('o registro do adjunto (6.88)', () => {
  it('quem estava de serviço registra; militar de folga recebe 403; o gestor registra', async () => {
    // FALCAO, ALMEIDA e CORREIA (o LIMA, que manteve o serviço num afastamento, não está de serviço: 6.181)
    expect((await ler(pessoa.FALCAO!, DATA, '10:00')).lista).toHaveLength(3);
    expect((await pessoa.FOLGA!.pedir('GET', `${secao()}/aplicacao?data=${DATA}`)).status).toBe(403);
    expect((await enviar(pessoa.FOLGA!, { participacao: participacaoDe('ALMEIDA') })).status).toBe(403);
    expect((await api.pedir('escalante', 'PUT', `${secao()}/aplicacao`, { instrucaoId: instrucao, data: DATA, horario: '10:00', quemMinistrou: 'x', adjuntoId: null, participacao: [] })).status).toBe(403);
    expect((await enviar(pessoa.FALCAO!, { participacao: participacaoDe('FALCAO', 'ALMEIDA', 'CORREIA') })).status).toBe(200);
    expect((await enviar('gestorGb', { participacao: participacaoDe('FALCAO', 'ALMEIDA', 'CORREIA') })).status).toBe(200);
  });

  it('o adjunto escalado vem pré-marcado e pode ser trocado por outro militar de serviço no dia', async () => {
    const r = await ler(pessoa.FALCAO!, DATA, '10:00');
    expect(r.adjuntoEscalado).toEqual({ militarId: militar.FALCAO, nome: nome('FALCAO') });
    // de serviço no dia: quem tem alocação nele (e o turno do dia anterior que ainda vale de madrugada), menos quem manteve o serviço num afastamento no dia (6.181)
    expect(r.deServicoNoDia.map((x) => x.nome).sort()).toEqual([nome('ALMEIDA'), nome('CORREIA'), nome('DUARTE'), nome('FALCAO'), nome('VIEIRA')]);
    for (const x of r.deServicoNoDia) expect(x, x.nome).not.toHaveProperty('afastamento');
    // trocar por outro militar de serviço no dia (VIEIRA está no B do mesmo dia)
    expect((await enviar(pessoa.FALCAO!, { adjuntoId: militar.VIEIRA, participacao: participacaoDe('ALMEIDA') })).status).toBe(200);
    expect((await ler(pessoa.FALCAO!, DATA)).registro).toMatchObject({ adjuntoId: militar.VIEIRA });
    // quem não está de serviço no dia não pode ser o adjunto
    const folga = await enviar(pessoa.FALCAO!, { adjuntoId: militar.FOLGA, participacao: participacaoDe('ALMEIDA') });
    expect(folga.status).toBe(400);
    expect(((await folga.json()) as { erro: string }).erro).toBe('O adjunto precisa estar de serviço neste dia.');
  });

  it('enviar grava a lista, e a escala mudar depois não muda o registro; pedir outro horário recalcula e mantém os desmarcados', async () => {
    const r = await enviar(pessoa.FALCAO!, { horario: '10:00', quemMinistrou: '1º SGT FALCÃO', observacao: 'No pátio, por causa da chuva.', participacao: [{ militarId: militar.FALCAO, presente: true }, { militarId: militar.ALMEIDA, presente: false, motivo: 'Consulta médica' }, { militarId: militar.CORREIA, presente: true }] });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    // a escala muda depois: sai o ALMEIDA do serviço, entra o VIEIRA no A
    await api.banco.query('delete from alocacao where militar_id = $1 and data = $2', [militar.ALMEIDA, DATA]);
    const guardado = await ler(pessoa.FALCAO!, DATA);
    expect(guardado.registro).toMatchObject({ horario: '10:00', quemMinistrou: '1º SGT FALCÃO', observacao: 'No pátio, por causa da chuva.' });
    expect(guardado.lista.map((x) => [x.nome, x.presente, x.motivo]).sort()).toEqual([[nome('ALMEIDA'), false, 'Consulta médica'], [nome('CORREIA'), true, null], [nome('FALCAO'), true, null]]);
    // outro horário recalcula pela escala de agora; quem já estava desmarcado e continua na lista fica desmarcado (o ALMEIDA saiu da escala: não volta)
    const novo = await ler(pessoa.FALCAO!, DATA, '12:00');
    expect(novo.lista.map((x) => [x.nome, x.presente])).toEqual([[nome('CORREIA'), true], [nome('FALCAO'), true]]);
    await alocar('ALMEIDA', 'a', DATA);
    const volta = await ler(pessoa.FALCAO!, DATA, '12:00');
    expect(volta.lista.find((x) => x.nome === nome('ALMEIDA'))).toMatchObject({ presente: false, motivo: 'Consulta médica' });
    // o registro enviado antes continua como estava
    expect((await ler(pessoa.FALCAO!, DATA)).lista).toHaveLength(3);
  });

  it('o participante que não está na lista do horário é recusado', async () => {
    const r = await enviar(pessoa.FALCAO!, { horario: '10:00', participacao: participacaoDe('VIEIRA') });
    expect(r.status).toBe(400);
  });

  it('quem saiu por afastamento não pode ser o adjunto ao enviar, nem estar na lista enviada (6.181)', async () => {
    // o adjunto: a frase de sempre
    const comoAdjunto = await enviar('gestorGb', { adjuntoId: militar.LIMA, participacao: participacaoDe('ALMEIDA') });
    expect(comoAdjunto.status).toBe(400);
    expect(((await comoAdjunto.json()) as { erro: string }).erro).toBe('O adjunto precisa estar de serviço neste dia.');
    // a lista: quem não estava de serviço no horário
    const naLista = await enviar('gestorGb', { participacao: participacaoDe('ALMEIDA', 'LIMA') });
    expect(naLista.status).toBe(400);
    expect(((await naLista.json()) as { erro: string }).erro).toBe('Alguém da lista não estava de serviço nesse horário. Atualize a lista.');
  });

  it('quem saiu por afastamento não registra a instrução: a leitura e o envio da conta dele são 403', async () => {
    expect((await pessoa.LIMA!.pedir('GET', `${secao()}/aplicacao?data=${DATA}`)).status).toBe(403);
    expect((await enviar(pessoa.LIMA!, { participacao: participacaoDe('ALMEIDA') })).status).toBe(403);
  });

  it('o registro guardado com quem saiu: ao reabrir, ele vem em sairamPorAfastamento e não volta à lista (decisão F)', async () => {
    // um registro feito entre a 6.175.1 e a 6.181: o LIMA está nele como presente. Hoje a API o recusa, então o registro é gravado direto
    expect((await enviar('gestorGb', { participacao: participacaoDe('ALMEIDA', 'CORREIA') })).status).toBe(200);
    const aplicacao = (await api.banco.query<{ id: string }>('select id from instrucao_aplicacao where data = $1::date', [DATA])).rows[0]!.id;
    await inserir(api.banco, 'instrucao_participacao', { aplicacao_id: aplicacao, militar_id: militar.LIMA, presente: true });
    try {
      const reaberto = await ler('gestorGb', DATA);
      expect(reaberto.registro).not.toBeNull();
      expect(nomes(reaberto.lista).sort()).toEqual([nome('ALMEIDA'), nome('CORREIA')]);
      expect(reaberto.sairamPorAfastamento.map((x) => [x.nomeGuerra, x.afastamento])).toEqual([['LIMA', 'Curso']]);
      // enviado de novo (pela tela, sem ele), o LIMA sai do registro
      expect((await enviar('gestorGb', { participacao: participacaoDe('ALMEIDA', 'CORREIA') })).status).toBe(200);
      expect((await api.banco.query('select 1 from instrucao_participacao where aplicacao_id = $1 and militar_id = $2', [aplicacao, militar.LIMA])).rows).toEqual([]);
    } finally {
      await api.banco.query('delete from instrucao_participacao where aplicacao_id = $1 and militar_id = $2', [aplicacao, militar.LIMA]);
    }
  });

  it('o registro guardado com o adjunto que saiu traz adjuntoQueSaiu, e o envio com ele dá 400 com a frase', async () => {
    const frase = 'O adjunto do registro, SD LIMA, saiu por afastamento. Escolha outro.';
    // um registro feito antes da 6.181: o adjunto guardado é o LIMA, que hoje saiu por afastamento no dia (a API de hoje não o aceitaria: o registro é gravado direto)
    expect((await enviar('gestorGb', { adjuntoId: militar.FALCAO, participacao: participacaoDe('ALMEIDA', 'CORREIA') })).status).toBe(200);
    const aplicacao = (await api.banco.query<{ id: string }>('select id from instrucao_aplicacao where data = $1::date', [DATA])).rows[0]!.id;
    try {
      // com o adjunto de serviço, nada a dizer
      expect((await ler('gestorGb', DATA)).adjuntoQueSaiu).toBeNull();
      await api.banco.query('update instrucao_aplicacao set adjunto_id = $2 where id = $1', [aplicacao, militar.LIMA]);
      const reaberto = await ler('gestorGb', DATA);
      expect(reaberto.registro?.adjuntoId).toBe(militar.LIMA);
      expect(reaberto.adjuntoQueSaiu).toEqual({ posto: 'SD', nomeGuerra: 'LIMA' });
      // sem registro guardado (outro dia), não há adjunto que saiu
      expect((await ler('gestorGb', '2026-12-04')).adjuntoQueSaiu).toBeNull();
      // o envio com ele: 400 com a frase, no campo do adjunto, e o registro continua como estava
      const r = await enviar('gestorGb', { adjuntoId: militar.LIMA, participacao: participacaoDe('ALMEIDA', 'CORREIA') });
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ erro: frase, campos: { adjuntoId: frase } });
      // trocando o adjunto, passa, e a frase some
      expect((await enviar('gestorGb', { adjuntoId: militar.FALCAO, participacao: participacaoDe('ALMEIDA', 'CORREIA') })).status).toBe(200);
      expect((await ler('gestorGb', DATA)).adjuntoQueSaiu).toBeNull();
    } finally {
      await api.banco.query('delete from instrucao_participacao where aplicacao_id = $1', [aplicacao]);
      await api.banco.query('delete from instrucao_aplicacao where id = $1', [aplicacao]);
    }
  });

  it('o registro guardado de quem teve o serviço removido pelo afastamento: ele continua na lista, com a presença que tinha, e fora do quadro (revisão final)', async () => {
    // o registro é enviado com o ALMEIDA presente; à tarde lançam um afastamento para o dia e escolhem "remover os serviços": o serviço sai, e ele já não cobre o horário (não "saiu da função": nunca a mantém)
    expect((await enviar('gestorGb', { participacao: participacaoDe('ALMEIDA', 'CORREIA') })).status).toBe(200);
    await api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [militar.ALMEIDA, DATA]);
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.ALMEIDA, tipo_afastamento_id: await tipoDeAfastamento('Curso'), inicio: DATA, fim: DATA });
    try {
      const reaberto = await ler('gestorGb', DATA);
      expect(nomes(reaberto.lista).sort()).toEqual([nome('ALMEIDA'), nome('CORREIA')]);
      // só o LIMA, que ainda cobre o horário com o serviço mantido, vem no quadro; o ALMEIDA, não
      expect(reaberto.sairamPorAfastamento.map((x) => x.nomeGuerra)).toEqual(['LIMA']);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
      await alocar('ALMEIDA', 'a', DATA);
    }
  });

  it('o registro de outro dia que não é hoje vale pelo dia da instrução, e não por hoje (6.176, Review Focus 4)', async () => {
    // hoje é o dia 3; o registro é do dia 6, e o afastamento do ALMEIDA cobre só o dia 6
    const OUTRO = '2026-12-06';
    const alocacao = await alocar('ALMEIDA', 'a', OUTRO);
    expect((await enviar('gestorGb', { participacao: participacaoDe('ALMEIDA') }, OUTRO)).status).toBe(200);
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.ALMEIDA, tipo_afastamento_id: await tipoDeAfastamento('Curso'), inicio: OUTRO, fim: OUTRO });
    try {
      const reaberto = await ler('gestorGb', OUTRO);
      expect(reaberto.registro).not.toBeNull();
      // o afastamento cobre o dia 6 (o da instrução), mesmo que hoje seja o dia 3: o ALMEIDA vem em sairamPorAfastamento e sai da lista
      expect(nomes(reaberto.lista)).not.toContain(nome('ALMEIDA'));
      expect(reaberto.sairamPorAfastamento.map((x) => [x.nomeGuerra, x.afastamento])).toEqual([['ALMEIDA', 'Curso']]);
    } finally {
      // o registro, o afastamento e o serviço são deste teste: os painéis dos outros contam os dias da semana
      await api.banco.query('delete from instrucao_participacao where aplicacao_id in (select id from instrucao_aplicacao where data = $1::date)', [OUTRO]);
      await api.banco.query('delete from instrucao_aplicacao where data = $1::date', [OUTRO]);
      await api.banco.query('delete from afastamento where id = $1', [af]);
      await api.banco.query('delete from alocacao where id = $1', [alocacao]);
    }
  });

  it('o adjunto corrige no mesmo dia e é recusado no dia seguinte; o gestor corrige', async () => {
    // o registro de um dia que já passou: o adjunto daquele dia não corrige mais; o gestor sim
    const ontem = somarDias(hojeRecife(), -2);
    await alocar('FALCAO', 'a', ontem, funcaoAdjunto);
    await alocar('ALMEIDA', 'a', ontem);
    const nova = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'De ontem', inicio: somarDias(ontem, -2), fim: somarDias(ontem, 4), quem_ministra: 'X' });
    const dia = (extra: object = {}) => ({ instrucaoId: nova, data: ontem, horario: '10:00', quemMinistrou: 'X', adjuntoId: null, participacao: participacaoDe('ALMEIDA'), ...extra });
    // 6.117: o primeiro envio de um dia que passou também é só da gestão
    const atrasado = await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, dia());
    expect(atrasado.status).toBe(400);
    expect(((await atrasado.json()) as { erro: string }).erro).toBe('Fora da gestão, a instrução só é registrada no próprio dia.');
    expect((await api.pedir('gestorGb', 'PUT', `${secao()}/aplicacao`, await comFoto('gestorGb', dia()))).status).toBe(200);
    const recusado = await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, dia({ quemMinistrou: 'Corrigido' }));
    expect(recusado.status).toBe(409);
    expect(((await recusado.json()) as { erro: string }).erro).toBe('O registro só pode ser corrigido até o fim do dia.');
    expect((await api.pedir('gestorGb', 'PUT', `${secao()}/aplicacao`, await comFoto('gestorGb', dia({ quemMinistrou: 'Corrigido pelo gestor' })))).status).toBe(200);
    // no próprio dia, o adjunto corrige quantas vezes quiser
    const hoje = hojeRecife();
    // hoje é o dia 3, em que FALCAO e ALMEIDA já estão escalados; sai o registro dos testes de cima, para o cartão começar sem envio
    await api.banco.exec("delete from instrucao_participacao where aplicacao_id in (select id from instrucao_aplicacao where data = '2026-12-03'); delete from instrucao_aplicacao where data = '2026-12-03'");
    const hojeCorpo = (extra: object = {}) => ({ instrucaoId: nova, data: hoje, horario: '10:00', quemMinistrou: 'X', adjuntoId: null, participacao: participacaoDe('ALMEIDA'), ...extra });
    // o cartão do adjunto: no dia dele leva ao registro; depois de enviado, volta ao normal (enviado)
    const antes = (await (await pessoa.FALCAO!.pedir('GET', '/api/minhas-instrucoes')).json()) as { registrarHoje: unknown };
    expect(antes.registrarHoje).toEqual({ unidadeId: api.ids.secao, data: hoje, enviado: false });
    expect(((await (await pessoa.ALMEIDA!.pedir('GET', '/api/minhas-instrucoes')).json()) as { registrarHoje: unknown }).registrarHoje).toBeNull();
    expect((await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, await comFoto(pessoa.FALCAO!, hojeCorpo()))).status).toBe(200);
    expect(((await (await pessoa.FALCAO!.pedir('GET', '/api/minhas-instrucoes')).json()) as { registrarHoje: unknown }).registrarHoje).toEqual({ unidadeId: api.ids.secao, data: hoje, enviado: true });
    expect((await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, hojeCorpo({ quemMinistrou: 'De novo' }))).status).toBe(200);
  });
});

describe('os casos de borda do registro (6.88)', () => {
  it('data que não existe e participante repetido são 400, e a instrução precisa estar vigente no dia', async () => {
    expect((await pessoa.FALCAO!.pedir('GET', `${secao()}/aplicacao?data=2026-13-45`)).status).toBe(400);
    expect((await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/painel?semana=2026-02-31`)).status).toBe(400);
    expect((await enviar('gestorGb', { data: '2026-13-45' })).status).toBe(400);
    expect((await enviar(pessoa.FALCAO!, { participacao: [...participacaoDe('ALMEIDA'), ...participacaoDe('ALMEIDA')] })).status).toBe(400);
    // 2026-12-09 não está no período da instrução (1 a 6/12)
    await alocar('FALCAO', 'a', '2026-12-09', funcaoAdjunto);
    const fora = await enviar('gestorGb', { data: '2026-12-09' });
    expect(fora.status).toBe(400);
    expect(((await fora.json()) as { erro: string }).erro).toBe('Esta instrução não está vigente neste dia.');
  });

  it('o adjunto afastado no dia não vem pré-marcado', async () => {
    await alocar('CORREIA', 'a', '2026-12-04', funcaoAdjunto);
    const tipoAfastamento = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.CORREIA, tipo_afastamento_id: tipoAfastamento, inicio: '2026-12-04', fim: '2026-12-04' });
    expect((await ler('gestorGb', '2026-12-04')).adjuntoEscalado).toBeNull();
  });

  it('o painel da unidade que aplica a instrução da de cima mostra a instrução e os registros dela', async () => {
    const doGb = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.gb, titulo: 'Do 2º GB', inicio: '2027-02-01', fim: '2027-02-06', quem_ministra: 'X' });
    await alocar('FALCAO', 'a', '2027-02-02', funcaoAdjunto);
    await alocar('ALMEIDA', 'a', '2027-02-02');
    expect((await enviar('gestorGb', { instrucaoId: doGb, data: '2027-02-02', participacao: participacaoDe('ALMEIDA') })).status).toBe(200);
    const doSb = (await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/painel?semana=2027-02-01`)).json()) as { instrucoes: { id: string; dias: { data: string; registrado: boolean }[] }[] };
    expect(doSb.instrucoes.map((i) => i.id)).toEqual([doGb]);
    expect(doSb.instrucoes[0]!.dias.find((d) => d.data === '2027-02-02')!.registrado).toBe(true);
    // e o painel do 2º GB conta o registro da 1ª SB, que é de baixo dele
    const doGbPainel = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/instrucoes/painel?semana=2027-02-01`)).json()) as { instrucoes: { id: string; dias: { data: string; registrado: boolean }[] }[] };
    expect(doGbPainel.instrucoes[0]!.dias.find((d) => d.data === '2027-02-02')!.registrado).toBe(true);
  });
});

describe('o painel (6.88)', () => {
  it('conta leram e total sem os afastados, marca os dias sem registro e lista os pendentes, com semAcesso', async () => {
    // a instrução do painel: semana 30/11 a 6/12, só dela
    await api.banco.exec('delete from instrucao_participacao; delete from instrucao_aplicacao; delete from instrucao_leitura');
    // quem não criou o acesso: sem usuário (militar lotado na 1ª SB); quem está afastado a semana toda sai das contas
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    militar.SEMACESSO = await inserir(api.banco, 'militar', { matricula: '100999-9', posto_grad_id: sd, nome_guerra: 'SEMACESSO' });
    militar.FERIAS = await inserir(api.banco, 'militar', { matricula: '100998-8', posto_grad_id: sd, nome_guerra: 'FERIAS' });
    for (const k of ['SEMACESSO', 'FERIAS']) await inserir(api.banco, 'rastreio', { militar_id: militar[k], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    const tipoAfastamento = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.FERIAS, tipo_afastamento_id: tipoAfastamento, inicio: '2026-11-25', fim: '2026-12-10' });
    // um militar com senha provisória (ainda não criou o acesso de verdade)
    await api.banco.query('update usuario set senha_provisoria_ate = now() + interval \'1 day\' where militar_id = $1', [militar.FOLGA]);
    // leram: FALCAO e ALMEIDA
    for (const k of ['FALCAO', 'ALMEIDA']) expect((await pessoa[k]!.pedir('POST', `/api/instrucoes/${instrucao}/leitura`)).status).toBe(200);
    // registros do adjunto: dia 2 (ALMEIDA ausente, com motivo; CORREIA ausente, sem motivo) e dia 3 (todos presentes); os outros dias, sem registro
    await alocar('CORREIA', 'a', '2026-12-02');
    await alocar('ALMEIDA', 'a', '2026-12-02');
    await alocar('FALCAO', 'a', '2026-12-02', funcaoAdjunto);
    expect((await enviar('gestorGb', { data: '2026-12-02', participacao: [{ militarId: militar.FALCAO, presente: true }, { militarId: militar.ALMEIDA, presente: false, motivo: 'Consulta médica' }, { militarId: militar.CORREIA, presente: false }] })).status).toBe(200);
    expect((await enviar('gestorGb', { data: DATA, participacao: participacaoDe('FALCAO', 'ALMEIDA', 'CORREIA') })).status).toBe(200);
    const r = await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/painel?semana=2026-11-30`);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    const painel = (await r.json()) as { instrucoes: { id: string; leitura: { leram: number; total: number }; dias: { data: string; registrado: boolean }[]; pendentes: { naoLeram: { nome: string; semAcesso: boolean }[]; ausentes: { nome: string; data: string; motivo: string | null }[] } }[] };
    const p = painel.instrucoes.find((i) => i.id === instrucao)!;
    // total: os 7 da 1ª SB (FALCAO, ALMEIDA, CORREIA, VIEIRA, DUARTE, LIMA, FOLGA) mais SEMACESSO, menos FERIAS (afastado o período todo) = 8; leram 2
    expect(p.leitura).toEqual({ leram: 2, total: 8 });
    expect(p.dias.map((d) => [d.data, d.registrado])).toEqual([['2026-12-01', false], ['2026-12-02', true], ['2026-12-03', true], ['2026-12-04', false], ['2026-12-05', false], ['2026-12-06', false]]);
    const naoLeram = p.pendentes.naoLeram.map((x) => [x.nome, x.semAcesso]);
    expect(naoLeram).toContainEqual([nome('SEMACESSO'), true]);
    expect(naoLeram).toContainEqual([nome('FOLGA'), true]);
    expect(naoLeram).toContainEqual([nome('VIEIRA'), false]);
    expect(naoLeram.map((x) => x[0])).not.toContain(nome('FERIAS'));
    expect(naoLeram.map((x) => x[0])).not.toContain(nome('FALCAO'));
    expect(p.pendentes.ausentes.map((a) => [a.nome, a.data, a.motivo])).toEqual([[nome('ALMEIDA'), '2026-12-02', 'Consulta médica'], [nome('CORREIA'), '2026-12-02', null]]);
    // só quem escala vê o painel
    expect((await pessoa.FALCAO!.pedir('GET', `${secao()}/instrucoes/painel?semana=2026-11-30`)).status).toBe(403);
    expect((await api.pedir('escalante', 'GET', `${secao()}/instrucoes/painel?semana=2026-11-30`)).status).toBe(200);
    expect((await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/painel?semana=lixo`)).status).toBe(400);
  });
});

describe('a segunda volta (6.117)', () => {
  const MSG = 'Fora da gestão, a instrução só é registrada no próprio dia.';
  let outra: string;
  const corpo = (data: string, quem: string) => ({ instrucaoId: outra, data, horario: '10:00', quemMinistrou: 'X', adjuntoId: null, participacao: participacaoDe(quem) });
  const put = async (quem: string, data: string, de = quem) => pessoa[quem]!.pedir('PUT', `${secao()}/aplicacao`, await comFoto(pessoa[quem]!, corpo(data, de)));
  const minhas = async (quem: string) => (await (await pessoa[quem]!.pedir('GET', '/api/minhas-instrucoes')).json()) as { deServicoHoje: { unidadeId: string } | null };

  beforeAll(async () => {
    // o painel (acima) deixou FOLGA com senha provisória: sem isto a conta dela não lê nada
    await api.banco.query('update usuario set senha_provisoria_ate = null where militar_id = $1', [militar.FOLGA]);
    outra = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'Segunda volta', inicio: '2026-12-01', fim: '2026-12-10', quem_ministra: 'X' });
  });

  it('o militar de serviço não registra o dia de amanhã; o gestor registra (Review Focus 1)', async () => {
    await alocar('ALMEIDA', 'a', '2026-12-04');
    const r = await put('ALMEIDA', '2026-12-04');
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG);
    expect((await api.pedir('gestorGb', 'PUT', `${secao()}/aplicacao`, await comFoto('gestorGb', corpo('2026-12-04', 'ALMEIDA')))).status).toBe(200);
  });

  it('quem esteve de serviço ontem não registra hoje o dia de ontem, mesmo sem registro (Review Focus 2)', async () => {
    await alocar('VIEIRA', 'a', '2026-12-02');
    const r = await put('VIEIRA', '2026-12-02');
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG);
  });

  it('a tela desliga o envio fora do próprio dia, com registro ou sem ele; para o gestor, não', async () => {
    const ler6 = (quem: Pessoa | 'gestorGb', data: string) => ler(quem, data);
    expect((await ler6(pessoa.ALMEIDA!, '2026-12-04')).podeCorrigir).toBe(false);
    await alocar('ALMEIDA', 'a', '2026-12-07');
    expect((await ler6(pessoa.ALMEIDA!, '2026-12-07')).podeCorrigir).toBe(false);
    expect((await ler6(pessoa.ALMEIDA!, DATA)).podeCorrigir).toBe(true);
    expect((await ler6('gestorGb', '2026-12-07')).podeCorrigir).toBe(true);
  });

  it('sem titular, o adjunto pré-marcado é quem cobre a função por acúmulo; com os dois, o titular vem primeiro (Review Focus 3)', async () => {
    const abt = await inserir(api.banco, 'guarnicao', { unidade_id: api.ids.secao, nome: 'ABT' });
    const acumular = async (quem: string, data: string) => {
      const id = await alocar(quem, 'a', data);
      await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: id, guarnicao_id: abt, funcao_id: funcaoAdjunto });
    };
    await acumular('VIEIRA', '2026-12-05');
    await acumular('CORREIA', '2026-12-05');
    // entre os do acúmulo vale a antiguidade (sem número, o nome)
    expect((await ler('gestorGb', '2026-12-05')).adjuntoEscalado).toEqual({ militarId: militar.CORREIA, nome: nome('CORREIA') });
    // o titular da vaga vem antes do acúmulo, ainda que o do acúmulo seja o primeiro na ordem
    await alocar('DUARTE', 'a', '2026-12-05', funcaoAdjunto);
    expect((await ler('gestorGb', '2026-12-05')).adjuntoEscalado).toEqual({ militarId: militar.DUARTE, nome: nome('DUARTE') });
  });

  it('"minhas instruções" diz quem está de serviço hoje na unidade da lotação (o item do menu)', async () => {
    expect((await minhas('VIEIRA')).deServicoHoje).toEqual({ unidadeId: api.ids.secao });
    // o turno que começou ontem e passa da meia-noite
    expect((await minhas('DUARTE')).deServicoHoje).toEqual({ unidadeId: api.ids.secao });
    // quem manteve o serviço num afastamento hoje não está de serviço (6.181), como quem está de folga
    expect((await minhas('LIMA')).deServicoHoje).toBeNull();
    expect((await minhas('FOLGA')).deServicoHoje).toBeNull();
    // de serviço noutra unidade que não a da lotação: nada (Review Focus 4)
    const gb = (await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: 'Do GB' }));
    const escalaDoGb = ((await gb.json()) as { id: string }).id;
    await inserir(api.banco, 'escala_servico', { escala_id: escalaDoGb, servico_id: servico.id, ordem: 1 }, 'escala_id');
    await inserir(api.banco, 'alocacao', { militar_id: militar.FOLGA, escala_id: escalaDoGb, servico_id: servico.id, turno_id: servico.a, data: DATA, origem: 'manual' });
    expect((await minhas('FOLGA')).deServicoHoje).toBeNull();
  });
});

describe('as fotos da instrução (6.204)', () => {
  const SEM_FOTO = 'Ponha pelo menos uma foto da instrução.';
  type Foto = { id: string; enviadaEm: string; enviadaPor: string | null; apagadaEm: string | null };
  type ComFotos = { podeApagarFoto: boolean; registro: { fotos: Foto[] } | null };
  let daFoto: string;
  let deNovembro: string;
  let sict: Pessoa;
  const corpo = (extra: object = {}) => ({ instrucaoId: daFoto, data: DATA, horario: '10:00', quemMinistrou: 'X', adjuntoId: null, participacao: participacaoDe('ALMEIDA'), ...extra });
  const tela = async (quem: Pessoa | 'gestorGb', data = DATA, instrucaoId = daFoto) => (await (await pedirDe(quem, 'GET', `${secao()}/aplicacao?data=${data}&instrucaoId=${instrucaoId}`)).json()) as ComFotos;
  const erroDe = async (r: Response) => ((await r.json()) as { erro: string }).erro;
  const enviarDe = (quem: Pessoa | 'gestorGb', c: object) => pedirDe(quem, 'PUT', `${secao()}/aplicacao`, c);
  const arquivoDaFoto = async (id: string) => (await api.banco.query<{ arquivo_id: string | null }>('select arquivo_id from instrucao_foto where id = $1', [id])).rows[0]!.arquivo_id;

  beforeAll(async () => {
    daFoto = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'Das fotos', inicio: '2026-12-01', fim: '2026-12-06', quem_ministra: 'X' });
    deNovembro = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'De novembro', inicio: '2026-11-20', fim: '2026-11-26', quem_ministra: 'X' });
    await alocar('ALMEIDA', 'a', '2026-11-24');
    // a SICT: uma unidade do 2º GB dona da competência Instrução sobre ele e as de baixo, e uma pessoa com nível só nela
    const unidadeDaSict = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SICT', nome: 'Seção de Instrução', mae_id: api.ids.gb, desde: '2026-01-01' });
    await inserir(api.banco, 'competencia', { unidade_id: unidadeDaSict, assunto: 'instrucao', alcance_unidade_id: api.ids.gb, inclui_abaixo: true, desde: '2026-01-01' });
    sict = await entrarComo(api, { matricula: '100990-1', nome: 'SICT', nivel: { papel: 'escalante', unidadeId: unidadeDaSict } });
  });

  it('sem foto o registro não é enviado, nem pelo gestor depois do prazo (Review Focus 1)', async () => {
    const r = await enviarDe(pessoa.FALCAO!, corpo());
    expect(r.status).toBe(400);
    expect(await erroDe(r)).toBe(SEM_FOTO);
    const doGestor = await enviarDe('gestorGb', corpo({ data: '2026-12-02', participacao: [] }));
    expect(doGestor.status).toBe(400);
    expect(await erroDe(doGestor)).toBe(SEM_FOTO);
    expect((await tela('gestorGb')).registro).toBeNull();
  });

  it('com foto envia; o registro traz quem a enviou, e a correção não pede outra', async () => {
    expect((await enviarDe(pessoa.FALCAO!, await comFoto(pessoa.FALCAO!, corpo()))).status).toBe(200);
    const vista = await tela(pessoa.FALCAO!);
    expect(vista.registro!.fotos).toEqual([{ id: expect.any(String), enviadaEm: expect.any(String), enviadaPor: nome('FALCAO'), apagadaEm: null }]);
    expect(vista.podeApagarFoto).toBe(false);
    expect((await tela('gestorGb')).podeApagarFoto).toBe(true);
    // corrigir sem mandar foto mantém a que há; reenviar o mesmo id não duplica
    expect((await enviarDe(pessoa.FALCAO!, corpo({ quemMinistrou: 'Corrigido', fotos: [vista.registro!.fotos[0]!.id] }))).status).toBe(200);
    expect((await tela(pessoa.FALCAO!)).registro!.fotos).toHaveLength(1);
    expect((await enviarDe(pessoa.FALCAO!, corpo())).status).toBe(200);
  });

  it('a foto da instrução vai com ETag e cache que revalida sempre; com o ETag igual, 304 sem ler o conteúdo, e só para quem tem acesso (6.213)', async () => {
    const { id } = (await tela(pessoa.FALCAO!)).registro!.fotos[0]!;
    const url = `${secao()}/aplicacao/fotos/${id}`;
    const primeira = await pessoa.FALCAO!.pedir('GET', url);
    expect(primeira.status).toBe(200);
    expect(primeira.headers.get('cache-control')).toBe('private, no-cache');
    const etag = primeira.headers.get('etag')!;
    expect(etag).toBeTruthy();
    const espiao = vi.spyOn(api.banco, 'query');
    const segunda = await pessoa.FALCAO!.pedir('GET', url, undefined, { 'If-None-Match': etag });
    expect(segunda.status).toBe(304);
    expect(await segunda.text()).toBe('');
    expect(espiao.mock.calls.filter(([sql]) => /conteudo/.test(String(sql)))).toEqual([]);
    espiao.mockRestore();
    expect((await pessoa.FOLGA!.pedir('GET', url, undefined, { 'If-None-Match': etag })).status).toBe(403);
  });

  it('a foto abre para quem registra o dia; não para quem está de folga, e nunca pela rota do depósito', async () => {
    const { id } = (await tela(pessoa.FALCAO!)).registro!.fotos[0]!;
    const r = await pessoa.FALCAO!.pedir('GET', `${secao()}/aplicacao/fotos/${id}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect((await r.arrayBuffer()).byteLength).toBe(1000);
    expect((await pessoa.FOLGA!.pedir('GET', `${secao()}/aplicacao/fotos/${id}`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `${secao()}/aplicacao/fotos/${id}`)).status).toBe(403);
    // a unidade do caminho tem de ser a da foto
    expect((await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/aplicacao/fotos/${id}`)).status).toBe(404);
    expect((await api.pedir('gestorGb', 'GET', `/api/arquivos/${await arquivoDaFoto(id)}`)).status).toBe(404);
  });

  it('o envio da foto recusa quem não registra, o dia que passou, o que não é imagem e o que passa de 4 MB', async () => {
    const subir = (quem: Pessoa | 'gestorGb', form: FormData) => pedirDe(quem, 'POST', `${secao()}/aplicacao/fotos`, form);
    expect((await subir(pessoa.FOLGA!, formDaFoto(DATA))).status).toBe(403);
    await alocar('VIEIRA', 'a', '2026-11-30');
    const passado = await subir(pessoa.VIEIRA!, formDaFoto('2026-11-30'));
    expect(passado.status).toBe(400);
    expect(await erroDe(passado)).toBe('Fora da gestão, a instrução só é registrada no próprio dia.');
    const pdf = await subir(pessoa.FALCAO!, formDaFoto(DATA, 100, 'a.pdf', 'application/pdf'));
    expect(pdf.status).toBe(400);
    expect(await erroDe(pdf)).toBe('Envie a foto em JPG ou PNG.');
    const grande = await subir(pessoa.FALCAO!, formDaFoto(DATA, 4 * 1024 * 1024 + 1));
    expect(grande.status).toBe(400);
    expect(await erroDe(grande)).toBe('O arquivo passa de 4 MB.');
    // mais de 1 MB passa: o limite do envio é o do depósito, não o das rotas comuns
    expect((await subir(pessoa.FALCAO!, formDaFoto(DATA, 2 * 1024 * 1024))).status).toBe(201);
  });

  it('a foto pendente de outra pessoa não entra no registro, e a pendente velha é apagada no envio seguinte', async () => {
    const [deOutro] = await foto(pessoa.ALMEIDA!);
    const r = await enviarDe(pessoa.FALCAO!, corpo({ fotos: [deOutro] }));
    expect(r.status).toBe(400);
    expect(await erroDe(r)).toBe('Foto não encontrada. Tire de novo.');
    const arquivo = await arquivoDaFoto(deOutro!);
    await api.banco.query("update instrucao_foto set enviada_em = now() - interval '2 days' where id = $1", [deOutro]);
    await foto(pessoa.FALCAO!);
    expect((await api.banco.query('select 1 from instrucao_foto where id = $1', [deOutro])).rows).toEqual([]);
    expect((await api.banco.query('select 1 from arquivo where id = $1', [arquivo])).rows).toEqual([]);
  });

  it('só o gestor e a SICT apagam uma foto; o registro continua enviado (Review Focus 5)', async () => {
    const { id } = (await tela(pessoa.FALCAO!)).registro!.fotos[0]!;
    const arquivo = await arquivoDaFoto(id);
    const apagar = (quem: Pessoa | 'gestorGb' | 'escalante', unidade = secao()) => pedirDe(quem, 'DELETE', `${unidade}/aplicacao/fotos/${id}`);
    expect((await apagar(pessoa.FALCAO!)).status).toBe(403);
    expect((await apagar('escalante')).status).toBe(403);
    expect((await apagar('gestorGb', `/api/unidades/${api.ids.gb}`)).status).toBe(404);
    expect((await apagar('gestorGb')).status).toBe(200);
    const depois = (await tela('gestorGb')).registro!;
    expect(depois.fotos).toEqual([expect.objectContaining({ id, apagadaEm: DATA })]);
    expect((await api.banco.query('select 1 from arquivo where id = $1', [arquivo])).rows).toEqual([]);
    expect((await apagar('gestorGb')).status).toBe(404);
    // a SICT também
    const [outra] = await foto('gestorGb');
    expect((await enviarDe('gestorGb', corpo({ fotos: [outra] }))).status).toBe(200);
    expect((await sict.pedir('DELETE', `${secao()}/aplicacao/fotos/${outra}`)).status).toBe(200);
  });

  it('a SICT apaga as fotos de um mês da unidade e das de baixo, sem tocar no registro, no material nem nos outros meses (Review Focus 4)', async () => {
    const gb = `/api/unidades/${api.ids.gb}/instrucoes/fotos`;
    const novembro = corpo({ instrucaoId: deNovembro, data: '2026-11-24' });
    expect((await enviarDe('gestorGb', await comFoto('gestorGb', novembro))).status).toBe(200);
    expect((await enviarDe('gestorGb', await comFoto('gestorGb', corpo()))).status).toBe(200);
    // um material antigo, de arquivo (o envio de arquivo saiu na 6.245.1, mas os que já existem seguem): entra direto no banco
    const unidadeDaInstrucao = (await api.banco.query<{ unidade_id: string }>('select unidade_id from instrucao where id = $1', [deNovembro])).rows[0]!.unidade_id;
    const arquivoDoMaterial = await inserir(api.banco, 'arquivo', { unidade_id: unidadeDaInstrucao, nome: 'manual.pdf', tipo: 'application/pdf', tamanho: 10, conteudo: new Uint8Array(10).fill(1) });
    await inserir(api.banco, 'instrucao_material', { instrucao_id: deNovembro, titulo: 'Manual', arquivo_id: arquivoDoMaterial });
    const doMaterial = (await api.banco.query<{ arquivo_id: string }>('select arquivo_id from instrucao_material where instrucao_id = $1', [deNovembro])).rows[0]!.arquivo_id;

    // o gestor da seção zera as da seção (6.270: o nível de acesso basta), mas não as do 2º GB, que é de cima dela
    const daSecao = await entrarComo(api, { matricula: '100991-2', nome: 'CHEFE', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
    expect((await daSecao.pedir('GET', gb)).status).toBe(403);
    expect((await daSecao.pedir('POST', `${gb}/apagar-mes`, { mes: '2026-11' })).status).toBe(403);
    expect((await daSecao.pedir('GET', `${secao()}/instrucoes/fotos`)).status).toBe(200);
    expect((await api.pedir('gestorGb', 'GET', gb)).status).toBe(200);
    const antes = (await (await sict.pedir('GET', gb)).json()) as { meses: { mes: string; fotos: number }[] };
    expect(antes.meses.map((m) => m.mes)).toEqual(['2026-11', '2026-12']);
    expect(antes.meses[0]!.fotos).toBe(1);
    expect((await sict.pedir('POST', `${gb}/apagar-mes`, { mes: '2026-13' })).status).toBe(400);
    const r = await sict.pedir('POST', `${gb}/apagar-mes`, { mes: '2026-11' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(await r.json()).toEqual({ apagadas: 1 });

    const nov = (await tela('gestorGb', '2026-11-24', deNovembro)).registro!;
    expect(nov.fotos).toEqual([expect.objectContaining({ apagadaEm: DATA })]);
    expect((await tela('gestorGb')).registro!.fotos.some((f) => f.apagadaEm === null)).toBe(true);
    expect((await api.banco.query('select 1 from arquivo where id = $1', [doMaterial])).rows).toHaveLength(1);
    // o registro zerado continua enviado e ainda dá para corrigir sem foto nova
    expect((await enviarDe('gestorGb', { ...novembro, quemMinistrou: 'Corrigido' })).status).toBe(200);
  });
});

describe('o zeramento das fotos pelo auxiliar administrativo (6.270, item 206)', () => {
  let deSetembro: string;
  let doGb: string;
  let sictDaSetembro: Pessoa;
  const gb = () => `/api/unidades/${api.ids.gb}`;
  const registro = (instrucaoId: string, data: string, fotos: string[]) => ({ instrucaoId, data, horario: '10:00', quemMinistrou: 'X', adjuntoId: null, participacao: [], fotos });
  /** Registra um dia com uma foto de mentira na unidade (pelo gestor do 2º GB, que alcança as duas). */
  const registrarComFoto = async (base: string, instrucaoId: string, data: string) => {
    const f = await api.pedir('gestorGb', 'POST', `${base}/aplicacao/fotos`, formDaFoto(data));
    expect(f.status).toBe(201);
    const r = await api.pedir('gestorGb', 'PUT', `${base}/aplicacao`, registro(instrucaoId, data, [((await f.json()) as { id: string }).id]));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  };
  const comArquivo = async (unidadeId: string) => Number((await api.banco.query<{ n: string }>("select count(*) as n from instrucao_foto f join instrucao_aplicacao a on a.id = f.aplicacao_id where a.unidade_id = $1 and a.data between '2026-09-01' and '2026-09-30' and f.arquivo_id is not null", [unidadeId])).rows[0]!.n);

  beforeAll(async () => {
    deSetembro = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'De setembro', inicio: '2026-09-01', fim: '2026-09-10', quem_ministra: 'X' });
    doGb = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.gb, titulo: 'Do 2º GB', inicio: '2026-09-01', fim: '2026-09-10', quem_ministra: 'X' });
    await registrarComFoto(secao(), deSetembro, '2026-09-05');
    await registrarComFoto(gb(), doGb, '2026-09-05');
    // a SICT do 2º GB (a unidade com a competência Instrução, criada no bloco das fotos acima), com outra pessoa
    const unidadeDaSict = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'SICT'")).rows[0]!.id;
    sictDaSetembro = await entrarComo(api, { matricula: '100995-6', nome: 'SICT2', nivel: { papel: 'escalante', unidadeId: unidadeDaSict } });
  });

  it('o auxiliar administrativo da unidade lista e apaga as fotos do mês, só as da unidade dele e das de baixo', async () => {
    const lista = (await (await api.pedir('escalante', 'GET', `${secao()}/instrucoes/fotos`)).json()) as { meses: { mes: string; fotos: number }[] };
    expect(lista.meses.filter((m) => m.mes === '2026-09')).toEqual([{ mes: '2026-09', fotos: 1 }]);
    const r = await api.pedir('escalante', 'POST', `${secao()}/instrucoes/fotos/apagar-mes`, { mes: '2026-09' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(await r.json()).toEqual({ apagadas: 1 });
    expect(await comArquivo(api.ids.secao)).toBe(0);
    // a foto do 2º GB, a unidade de cima, não foi tocada
    expect(await comArquivo(api.ids.gb)).toBe(1);
  });

  it('o auxiliar da seção não vê nem apaga as fotos do 2º GB', async () => {
    expect((await api.pedir('escalante', 'GET', `${gb()}/instrucoes/fotos`)).status).toBe(403);
    const r = await api.pedir('escalante', 'POST', `${gb()}/instrucoes/fotos/apagar-mes`, { mes: '2026-09' });
    expect(r.status).toBe(403);
    expect(((await r.json()) as { erro: string }).erro).toBe('Só o auxiliar administrativo, o gestor ou a SICT apaga as fotos do mês.');
    expect(await comArquivo(api.ids.gb)).toBe(1);
  });

  it('quem só consulta (sem nível de acesso na unidade) não vê nem apaga', async () => {
    expect((await api.pedir('semPapel', 'GET', `${secao()}/instrucoes/fotos`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `${secao()}/instrucoes/fotos/apagar-mes`, { mes: '2026-09' })).status).toBe(403);
  });

  it('o auxiliar do 2º GB zera as do 2º GB e as da seção de baixo; a SICT continua zerando', async () => {
    await registrarComFoto(secao(), deSetembro, '2026-09-06');
    const doGb2 = await entrarComo(api, { matricula: '100993-4', nome: 'AUXGB', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
    const lista = (await (await doGb2.pedir('GET', `${gb()}/instrucoes/fotos`)).json()) as { meses: { mes: string; fotos: number }[] };
    expect(lista.meses.filter((m) => m.mes === '2026-09')).toEqual([{ mes: '2026-09', fotos: 2 }]);
    expect(await (await doGb2.pedir('POST', `${gb()}/instrucoes/fotos/apagar-mes`, { mes: '2026-09' })).json()).toEqual({ apagadas: 2 });
    expect(await comArquivo(api.ids.gb)).toBe(0);
    expect(await comArquivo(api.ids.secao)).toBe(0);
    // a SICT (competência) segue como antes
    await registrarComFoto(gb(), doGb, '2026-09-07');
    expect(await (await pedirDe(sictDaSetembro, 'POST', `${gb()}/instrucoes/fotos/apagar-mes`, { mes: '2026-09' })).json()).toEqual({ apagadas: 1 });
  });

  it('quem cuida da Instrução da unidade de cima vê a foto de uma subunidade', async () => {
    await registrarComFoto(secao(), deSetembro, '2026-09-08');
    const id = (await api.banco.query<{ id: string }>("select f.id from instrucao_foto f join instrucao_aplicacao a on a.id = f.aplicacao_id where a.unidade_id = $1 and a.data = '2026-09-08'", [api.ids.secao])).rows[0]!.id;
    expect((await pedirDe(sictDaSetembro, 'GET', `${secao()}/aplicacao/fotos/${id}`)).status).toBe(200);
    const doGb2 = await entrarComo(api, { matricula: '100994-5', nome: 'AUXGB2', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
    expect((await doGb2.pedir('GET', `${secao()}/aplicacao/fotos/${id}`)).status).toBe(200);
  });
});

describe('o registro até o fim do dia de serviço (6.204)', () => {
  let daNoite: string;
  const corpo = (extra: object = {}) => ({ instrucaoId: daNoite, data: DATA, horario: '21:00', quemMinistrou: 'X', adjuntoId: null, participacao: participacaoDe('VIEIRA'), ...extra });
  const as = (instante: string) => vi.setSystemTime(new Date(instante));

  beforeAll(async () => {
    daNoite = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'Da noite', inicio: '2026-12-01', fim: '2026-12-06', quem_ministra: 'X' });
  });
  afterAll(() => {
    vi.setSystemTime(new Date(`${DATA}T15:00:00Z`));
  });

  it('antes das 8h o horário é a madrugada seguinte, a não ser que um turno do dia já o cubra', async () => {
    // 02:00 do dia de serviço 3 é a madrugada do dia 4: está o B que começou no dia 3, e não o que veio da véspera
    const madrugada = (await (await api.pedir('gestorGb', 'GET', `${secao()}/aplicacao?data=${DATA}&horario=02:00&instrucaoId=${daNoite}`)).json()) as Resposta & { diaDoHorario?: string };
    expect(nomes(madrugada.lista)).toEqual([nome('VIEIRA')]);
    expect(madrugada.diaDoHorario).toBe('2026-12-04');
    // às 07:30 o turno A do próprio dia 3 já começou: a instrução é dele
    const passagem = (await (await api.pedir('gestorGb', 'GET', `${secao()}/aplicacao?data=${DATA}&horario=07:30&instrucaoId=${daNoite}`)).json()) as Resposta & { diaDoHorario?: string };
    expect(nomes(passagem.lista)).toContain(nome('FALCAO'));
    expect(nomes(passagem.lista)).not.toContain(nome('VIEIRA'));
    expect(passagem.diaDoHorario).toBeUndefined();
    // e o envio confere a lista pela mesma conta
    as('2026-12-04T05:30:00Z'); // 02:30 do dia 4
    const outra = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'Da madrugada', inicio: '2026-12-01', fim: '2026-12-06', quem_ministra: 'X' });
    const r = await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, await comFoto(pessoa.FALCAO!, corpo({ instrucaoId: outra, horario: '02:00' })));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  });

  it('a instrução das 21h é registrada à 1h30 e corrigida às 7h59; às 8h01 já não (Review Focus 2)', async () => {
    as('2026-12-04T04:30:00Z'); // 01:30 do dia 4 em Recife
    const minhas = (await (await pessoa.FALCAO!.pedir('GET', '/api/minhas-instrucoes')).json()) as { registrarHoje: { data: string } | null; deServicoHoje: unknown };
    expect(minhas.registrarHoje?.data).toBe(DATA);
    // sem a data no pedido, vale o dia de serviço aberto
    expect(((await (await pessoa.FALCAO!.pedir('GET', `${secao()}/aplicacao?instrucaoId=${daNoite}`)).json()) as { data: string }).data).toBe(DATA);
    const r = await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, await comFoto(pessoa.FALCAO!, corpo()));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(((await r.json()) as { podeCorrigir: boolean }).podeCorrigir).toBe(true);
    as('2026-12-04T10:59:00Z'); // 07:59
    expect((await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, corpo({ quemMinistrou: 'Corrigido' }))).status).toBe(200);
    as('2026-12-04T11:01:00Z'); // 08:01
    const tarde = await pessoa.FALCAO!.pedir('PUT', `${secao()}/aplicacao`, corpo());
    expect(tarde.status).toBe(409);
    expect(((await tarde.json()) as { erro: string }).erro).toBe('O registro só pode ser corrigido até o fim do dia.');
    expect(((await (await pessoa.FALCAO!.pedir('GET', `${secao()}/aplicacao?data=${DATA}&instrucaoId=${daNoite}`)).json()) as { podeCorrigir: boolean }).podeCorrigir).toBe(false);
  });
});

describe('o registro do dia no Painel (6.270, item 207)', () => {
  const DIA = '2027-03-02';
  let doGb: string;
  let outraSecao: string;
  const gb = () => `/api/unidades/${api.ids.gb}`;
  const registros = (quem: Pessoa | 'gestorGb' | 'escalante' | 'semPapel', base: string, instrucaoId: string, consulta = `data=${DIA}`) => pedirDe(quem, 'GET', `${base}/instrucoes/${instrucaoId}/registros?${consulta}`);
  type Registro = { unidadeId: string; sigla: string; horario: string; quemMinistrou: string; adjunto: string | null; observacao: string | null; registradaPor: string | null; enviadaEm: string; presentes: { nome: string }[]; ausentes: { nome: string; motivo: string | null }[]; fotos: Foto[] };
  type Foto = { id: string; enviadaEm: string; enviadaPor: string | null; apagadaEm: string | null };
  const lidos = async (r: Response) => ((await r.json()) as { data: string; registros: Registro[] });
  const enviarNa = async (base: string, corpo: object) => {
    const f = await api.pedir('gestorGb', 'POST', `${base}/aplicacao/fotos`, formDaFoto(DIA));
    expect(f.status).toBe(201);
    const r = await api.pedir('gestorGb', 'PUT', `${base}/aplicacao`, { instrucaoId: doGb, data: DIA, horario: '10:00', quemMinistrou: 'O ministrante', adjuntoId: null, participacao: [], ...corpo, fotos: [((await f.json()) as { id: string }).id] });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  };

  beforeAll(async () => {
    doGb = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.gb, titulo: 'Do 2º GB para todas', inicio: '2027-03-01', fim: '2027-03-07', quem_ministra: 'X' });
    outraSecao = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: 'Nona seção', mae_id: api.ids.gb, desde: '2026-01-01' });
    await alocar('FALCAO', 'a', DIA, funcaoAdjunto);
    await alocar('ALMEIDA', 'a', DIA);
    await alocar('CORREIA', 'a', DIA);
    await enviarNa(secao(), {
      adjuntoId: militar.FALCAO, observacao: 'Chuva forte',
      participacao: [{ militarId: militar.FALCAO, presente: true }, { militarId: militar.ALMEIDA, presente: false, motivo: 'Consulta médica' }, { militarId: militar.CORREIA, presente: true }],
    });
    await enviarNa(`/api/unidades/${outraSecao}`, { quemMinistrou: 'Outro ministrante' });
  });

  it('devolve o registro do dia com adjunto, presentes, ausentes com o motivo e fotos', async () => {
    const r = await registros('gestorGb', secao(), doGb);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    const corpo = await lidos(r);
    expect(corpo.data).toBe(DIA);
    expect(corpo.registros).toHaveLength(1);
    const reg = corpo.registros[0]!;
    expect(reg).toMatchObject({ unidadeId: api.ids.secao, sigla: '1ª SB', horario: '10:00', quemMinistrou: 'O ministrante', adjunto: nome('FALCAO'), observacao: 'Chuva forte' });
    expect(reg.presentes.map((p) => p.nome).sort()).toEqual([nome('CORREIA'), nome('FALCAO')].sort());
    expect(reg.ausentes).toEqual([{ nome: nome('ALMEIDA'), motivo: 'Consulta médica' }]);
    expect(reg.fotos).toEqual([expect.objectContaining({ apagadaEm: null })]);
    expect(reg.registradaPor).toBeTruthy();
  });

  it('junta os registros das subunidades, em ordem de sigla, e cada unidade vê os da sua árvore', async () => {
    const dosDois = await lidos(await registros('gestorGb', gb(), doGb));
    expect(dosDois.registros.map((x) => x.sigla)).toEqual(['1ª SB', '9ª SB']);
    expect(dosDois.registros[1]!).toMatchObject({ quemMinistrou: 'Outro ministrante', adjunto: null, presentes: [], ausentes: [] });
    expect((await lidos(await registros('escalante', secao(), doGb))).registros.map((x) => x.sigla)).toEqual(['1ª SB']);
  });

  it('a foto zerada continua na janela, com a marca de apagada', async () => {
    const reg = (await lidos(await registros('gestorGb', `/api/unidades/${outraSecao}`, doGb))).registros[0]!;
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${outraSecao}/aplicacao/fotos/${reg.fotos[0]!.id}`)).status).toBe(200);
    const depois = (await lidos(await registros('gestorGb', `/api/unidades/${outraSecao}`, doGb))).registros[0]!;
    expect(depois.fotos).toEqual([expect.objectContaining({ id: reg.fotos[0]!.id, apagadaEm: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) })]);
  });

  it('o militar que saiu da unidade depois do dia continua na presença gravada', async () => {
    await api.banco.query("update rastreio set ate = '2027-03-03' where militar_id = $1 and ate is null", [militar.ALMEIDA]);
    const reg = (await lidos(await registros('gestorGb', secao(), doGb))).registros[0]!;
    expect(reg.ausentes.map((a) => a.nome)).toEqual([nome('ALMEIDA')]);
  });

  it('dia sem registro devolve lista vazia; data inválida ou ausente é 400', async () => {
    expect((await lidos(await registros('gestorGb', secao(), doGb, 'data=2027-03-05'))).registros).toEqual([]);
    expect((await registros('gestorGb', secao(), doGb, 'data=lixo')).status).toBe(400);
    expect((await registros('gestorGb', secao(), doGb, '')).status).toBe(400);
  });

  it('quem não cuida da Instrução da unidade é 403, e a unidade do caminho tem de ser a da conta', async () => {
    expect((await registros(pessoa.FALCAO!, secao(), doGb)).status).toBe(403);
    expect((await registros('semPapel', secao(), doGb)).status).toBe(403);
    // o auxiliar da 1ª SB não lê a árvore do 2º GB
    expect((await registros('escalante', gb(), doGb)).status).toBe(403);
  });
});
