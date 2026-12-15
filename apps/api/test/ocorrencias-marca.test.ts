import type { EspelhoDoMapa, IncendiosFlorestais, Ocorrencia, ServicoDeOcorrencias, TabelaDeOcorrencias } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { cenarioDeOcorrencias, DIA, type CenarioDeOcorrencias } from './apoio-ocorrencias.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.216: a marca do dia. A releitura de 10 s manda a marca que recebeu; sem mudança, a API responde só "sem mudança" (uma consulta a mais que a sessão). Dados fictícios; 12:00 (Recife) do dia 10/03/2027.
// O relógio fica parado de propósito: as gravações têm todas a mesma hora, e a marca tem de mudar pelo conteúdo e não pelo relógio de quem gravou.
fixarHoje(DIA);
let c: CenarioDeOcorrencias;
const como = (iso: string) => vi.setSystemTime(new Date(iso));
const MEIO_DIA = `${DIA}T15:00:00Z`;

beforeAll(async () => {
  c = await cenarioDeOcorrencias();
});
afterAll(async () => {
  await c.api.fechar();
});

type Quem = keyof CenarioDeOcorrencias['p'];
const json = async <T>(r: Response, status = 200): Promise<T> => {
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(status);
  return (await r.json()) as T;
};
const servico = (quem: Quem, consulta = '') => c.p[quem].pedir('GET', `/api/ocorrencias/servico${consulta}`);
/** A marca de agora, lida como a tela lê (sem mandar marca). */
const marcaDe = async (quem: Quem = 'desp', consulta = '') => (await json<ServicoDeOcorrencias>(await servico(quem, consulta))).marca!;
const nova = async (extra: Record<string, unknown> = {}) => json<Ocorrencia>(await c.p.desp.pedir('POST', '/api/ocorrencias', { unidadeId: c.ids.sb, codigoIbge: '2600001', naturezaId: c.ids.natureza, ...extra }), 201);
const empenhar = async (o: { id: string }, guarnicaoId: string) => json<Ocorrencia>(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/empenhos`, { guarnicaoId }), 201);
const agoraIso = () => new Date().toISOString();

/** Roda a mudança e confere que a marca de depois é outra; devolve a de depois. */
async function mudaAMarca(mudar: () => Promise<unknown>): Promise<string> {
  const antes = await marcaDe();
  expect(await marcaDe(), 'sem mudança, a marca é a mesma').toBe(antes);
  await mudar();
  const depois = await marcaDe();
  expect(depois).not.toBe(antes);
  return depois;
}

describe('a releitura sem mudança', () => {
  it('lê só a sessão e mais uma consulta, e responde que nada mudou', async () => {
    await nova();
    const completa = await noPedido(() => servico('desp'));
    const corpo = await json<ServicoDeOcorrencias>(completa.resultado);
    expect(corpo.marca).toBeTruthy();
    // o piso: o que a sessão sozinha custa (uma rota sob /ocorrencias que não existe passa só pela sessão)
    const sessao = (await noPedido(() => c.p.desp.pedir('GET', '/api/ocorrencias/nao-existe'))).medida;
    const sem = await noPedido(() => servico('desp', `?marca=${corpo.marca}`));
    expect(await json<{ semMudanca: true; marca: string }>(sem.resultado)).toEqual({ semMudanca: true, marca: corpo.marca });
    expect(sem.medida.consultas).toBeLessThanOrEqual(sessao.consultas + 1);
    expect(sem.medida.linhas).toBeLessThanOrEqual(sessao.linhas + 1);
    expect(sem.medida.bytesLidos).toBeLessThan(sessao.bytesLidos + 200);
    // a resposta com dado de saúde nunca vai para o cache do navegador
    expect(sem.resultado.headers.get('etag')).toBeNull();
    expect(completa.resultado.headers.get('etag')).toBeNull();
    expect(`${sem.resultado.headers.get('cache-control') ?? ''}`).not.toMatch(/max-age|public|immutable/);
  });

  it('a marca diferente (ou sem marca) traz o serviço inteiro, com a marca nova', async () => {
    const atual = await marcaDe();
    const outra = await json<ServicoDeOcorrencias>(await servico('desp', '?marca=outra-coisa'));
    expect(outra.ocorrencias.length).toBeGreaterThan(0);
    expect(outra.marca).toBe(atual);
    expect(outra.versao).toBeTruthy();
  });
});

describe('cada mudança muda a marca (Review Focus 1)', () => {
  let o: Ocorrencia;
  let empenhoAbt: string;
  beforeAll(async () => {
    o = await nova();
  });

  it('o empenho de uma guarnição', async () => {
    await mudaAMarca(async () => {
      empenhoAbt = (await empenhar(o, c.ids.abt)).empenhos[0]!.id;
    });
  });
  it('um horário do empenho (com a mesma hora de gravação)', async () => {
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/empenhos/${empenhoAbt}/horarios`, { horario: 'saiu_do_quartel', em: agoraIso() }));
  });
  it('o 1º andamento e o 2º (a ocorrência já em andamento)', async () => {
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: agoraIso(), situacao: 'Fogo controlado.' }));
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: agoraIso(), situacao: 'Rescaldo.' }));
  });
  it('o "chegou no zero", a finalização e a reabertura', async () => {
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/empenhos/${empenhoAbt}/horarios`, { horario: 'chegou_no_zero', em: agoraIso() }));
    await mudaAMarca(async () => json(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/finalizar`, { motivoId: await c.motivo('Trote'), encerradaEm: agoraIso() })));
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/reabrir`));
  });
  it('a baixa e a volta da guarnição', async () => {
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.apoio}/baixa`, { motivo: 'Pane no motor' }));
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.apoio}/voltou`));
  });
  it('quem assume o despacho', async () => {
    await mudaAMarca(async () => json(await c.p.aux.pedir('POST', '/api/ocorrencias/despacho/assumir')));
  });
  it('o habilitado incluído e tirado', async () => {
    let habilitado = '';
    await mudaAMarca(async () => {
      habilitado = await inserir(c.api.banco, 'despachante_habilitado', { unidade_id: c.ids.sb, militar_id: c.p.folga.militarId });
    });
    await mudaAMarca(() => c.api.banco.query('update despachante_habilitado set tirado_em = now() where id = $1', [habilitado]));
  });
  it('uma ocorrência nova e a correção do relato', async () => {
    await mudaAMarca(() => nova());
    await mudaAMarca(() => c.p.desp.pedir('PATCH', `/api/ocorrencias/${o.id}`, { relato: 'Chamado repetido por vizinhos.' }));
  });
});

describe('a ocorrência de outro dia que continua na tela (Review Focus 2)', () => {
  it('a aberta de ontem muda a marca de hoje; a finalizada de ontem com guarnição fora também', async () => {
    const ontem = await inserir(c.api.banco, 'ocorrencia', {
      unidade_id: c.ids.sb, codigo_ibge: '2600001', natureza_id: c.ids.natureza, registrada_por: c.p.desp.usuarioId, dia_de_servico: '2027-03-09', turno_do_mapa: 2, acionada_em: '2027-03-09T22:00:00-03:00', estado: 'em_andamento',
    });
    await mudaAMarca(() => c.p.desp.pedir('POST', `/api/ocorrencias/${ontem}/andamentos`, { quando: agoraIso(), situacao: 'Segue o rescaldo.' }));
    const fora = await inserir(c.api.banco, 'ocorrencia', {
      unidade_id: c.ids.sb, codigo_ibge: '2600001', natureza_id: c.ids.natureza, registrada_por: c.p.desp.usuarioId, dia_de_servico: '2027-03-09', turno_do_mapa: 2, acionada_em: '2027-03-09T21:00:00-03:00', estado: 'finalizada',
      motivo_id: await c.motivo('Trote'), encerrada_em: '2027-03-09T21:30:00-03:00',
    });
    const empenho = await inserir(c.api.banco, 'ocorrencia_empenho', { ocorrencia_id: fora, guarnicao_id: c.ids.ur, empenhada_em: '2027-03-09T21:10:00-03:00' });
    await mudaAMarca(() => c.api.banco.query('update ocorrencia_empenho set saiu_do_quartel = $2 where id = $1', [empenho, '2027-03-09T21:12:00-03:00']));
    // a guarnição volta (chegou no zero): sai da tela e a marca muda de novo
    await mudaAMarca(() => c.api.banco.query('update ocorrencia_empenho set chegou_no_zero = $2 where id = $1', [empenho, '2027-03-09T21:40:00-03:00']));
  });

  it('o painel de hoje mostra o empenho aberto mesmo vendo o dia de ontem: a mudança nele muda a marca do ?dia=', async () => {
    const o = await nova();
    const antes = await marcaDe('desp', '?dia=2027-03-09');
    await empenhar(o, c.ids.ur);
    expect(await marcaDe('desp', '?dia=2027-03-09')).not.toBe(antes);
  });
});

describe('o relógio: o dia e o bloco de 5 minutos (Review Focus 3)', () => {
  it('a troca de serviço às 08h, sem nenhuma gravação, traz o serviço novo inteiro', async () => {
    como(`${DIA}T10:59:00Z`); // 07:59 em Recife: ainda o dia de serviço de ontem
    const de = await json<ServicoDeOcorrencias>(await servico('desp'));
    expect(de.dia).toBe('2027-03-09');
    como(`${DIA}T11:00:00Z`); // 08:00
    const r = await json<ServicoDeOcorrencias>(await servico('desp', `?marca=${de.marca}`));
    expect(r.dia).toBe(DIA);
    expect(r.marca).not.toBe(de.marca);
    expect('semMudanca' in r).toBe(false);
    como(MEIO_DIA);
  });

  it('dentro do mesmo bloco de 5 minutos a marca é a mesma; no bloco seguinte, outra', async () => {
    como(`${DIA}T15:00:00Z`);
    const a = await marcaDe();
    como(`${DIA}T15:04:59Z`);
    expect(await marcaDe()).toBe(a);
    como(`${DIA}T15:05:00Z`);
    expect(await marcaDe()).not.toBe(a);
    como(MEIO_DIA);
  });
});

describe('a escala e os afastamentos mudam a marca (I-1: o painel e o acesso leem essas linhas)', () => {
  /** Roda a mudança e confere que a marca continua a mesma. */
  async function naoMudaAMarca(mudar: () => Promise<unknown>): Promise<void> {
    const antes = await marcaDe();
    await mudar();
    expect(await marcaDe(), 'a marca não muda').toBe(antes);
  }
  const tipoDeAfastamento = async () => (await c.api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
  // um teste que falha no meio não deixa linha para o seguinte
  afterEach(async () => {
    await c.api.banco.query('delete from alocacao where militar_id = $1', [c.p.folga.militarId]);
    await c.api.banco.query('delete from afastamento where militar_id = $1', [c.p.aux.militarId]);
  });
  const aloc = (id: string, sets: string, params: unknown[] = []) => c.api.banco.query(`update alocacao set ${sets} where id = $1`, [id, ...params]);

  it('a alocação do dia criada, trocada (a função, a guarnição) e removida', async () => {
    let id = '';
    await mudaAMarca(async () => {
      id = await c.alocar('folga', c.ids.funcaoAux, c.ids.ur);
    });
    await mudaAMarca(() => aloc(id, 'funcao_id = $2', [c.ids.funcaoChefe]));
    await mudaAMarca(() => aloc(id, 'guarnicao_id = $2', [c.ids.abt]));
    await mudaAMarca(() => c.api.banco.query('delete from alocacao where id = $1', [id]));
  });

  it('a alocação da noite de ontem (o turno que passa da meia-noite) também conta', async () => {
    let id = '';
    await mudaAMarca(async () => {
      id = await c.alocar('folga', c.ids.funcaoAux, c.ids.ur, '2027-03-09');
    });
    await mudaAMarca(() => c.api.banco.query('delete from alocacao where id = $1', [id]));
  });

  it('um afastamento que passa a cobrir hoje', async () => {
    let id = '';
    await mudaAMarca(async () => {
      id = await inserir(c.api.banco, 'afastamento', { militar_id: c.p.aux.militarId, tipo_afastamento_id: await tipoDeAfastamento(), inicio: DIA, fim: DIA });
    });
    await mudaAMarca(() => c.api.banco.query('delete from afastamento where id = $1', [id]));
  });

  it('o afastamento de outros dias não muda a marca', async () => {
    const id = await inserir(c.api.banco, 'afastamento', { militar_id: c.p.aux.militarId, tipo_afastamento_id: await tipoDeAfastamento(), inicio: '2027-07-01', fim: '2027-07-10' });
    await naoMudaAMarca(() => c.api.banco.query('update afastamento set fim = $2 where id = $1', [id, '2027-07-15']));
    await c.api.banco.query('delete from afastamento where id = $1', [id]);
  });

  it('a função acumulada (alocacao_acumulo) criada, trocada e removida', async () => {
    const id = await c.alocar('folga', c.ids.funcaoAux, c.ids.ur);
    let acumulo = '';
    await mudaAMarca(async () => {
      acumulo = await inserir(c.api.banco, 'alocacao_acumulo', { alocacao_id: id, guarnicao_id: c.ids.abt, funcao_id: c.ids.funcaoAux });
    });
    await mudaAMarca(() => c.api.banco.query('update alocacao_acumulo set funcao_id = $2 where id = $1', [acumulo, c.ids.funcaoChefe]));
    await mudaAMarca(() => c.api.banco.query('delete from alocacao_acumulo where id = $1', [acumulo]));
    await c.api.banco.query('delete from alocacao where id = $1', [id]);
  });

  it('a escala de um mês longe do dia não muda a marca (a marca não lê demais)', async () => {
    const longe = await c.alocar('folga', c.ids.funcaoAux, c.ids.ur, '2027-01-15');
    const acumuloLonge = await inserir(c.api.banco, 'alocacao_acumulo', { alocacao_id: longe, guarnicao_id: c.ids.abt, funcao_id: c.ids.funcaoAux });
    await naoMudaAMarca(() => aloc(longe, 'funcao_id = $2', [c.ids.funcaoChefe]));
    await naoMudaAMarca(() => c.api.banco.query('update alocacao_acumulo set funcao_id = $2 where id = $1', [acumuloLonge, c.ids.funcaoChefe]));
    await naoMudaAMarca(() => c.api.banco.query('delete from alocacao where id = $1', [longe]));
  });

  it('marcar a presença do militar (não entra no painel) não muda a marca', async () => {
    const id = await c.alocar('folga', c.ids.funcaoAux, c.ids.ur);
    await naoMudaAMarca(() => aloc(id, 'presente = true'));
    await c.api.banco.query('delete from alocacao where id = $1', [id]);
  });
});

describe('a marca de outro dia ou de outra pessoa não serve (Review Focus 4)', () => {
  it('a marca de hoje no ?dia= de ontem traz a resposta inteira', async () => {
    const hoje = await marcaDe();
    const r = await json<ServicoDeOcorrencias>(await servico('desp', `?dia=2027-03-09&marca=${hoje}`));
    expect(r.dia).toBe('2027-03-09');
    expect(r.marca).not.toBe(hoje);
  });
  it('a marca de quem despacha, mandada pelo chefe, traz a resposta inteira dele', async () => {
    const dela = await marcaDe('desp');
    const r = await json<ServicoDeOcorrencias>(await servico('chefe', `?marca=${dela}`));
    expect('semMudanca' in r).toBe(false);
    expect(r.marca).not.toBe(dela);
  });
  it('o dia inválido segue sendo 400, com ou sem marca', async () => {
    expect((await servico('desp', '?dia=lixo&marca=x')).status).toBe(400);
  });
  it('sem sessão, 401 (a marca não abre nada)', async () => {
    const r = await c.api.app.request('/api/ocorrencias/servico?marca=x');
    expect(r.status).toBe(401);
  });
});

describe('a Tabela, o Espelho e os Incêndios', () => {
  const rotas: [string, string][] = [['a Tabela', 'tabela'], ['o Espelho', 'espelho'], ['os Incêndios', 'incendios-florestais']];
  for (const [nome, rota] of rotas) {
    it(`${nome} traz a marca e responde sem mudança com ela`, async () => {
      const cheia = await json<TabelaDeOcorrencias | EspelhoDoMapa | IncendiosFlorestais>(await c.p.desp.pedir('GET', `/api/ocorrencias/${rota}?dia=${DIA}`));
      const marca = (cheia as { marca?: string }).marca;
      expect(marca).toBeTruthy();
      const sessao = (await noPedido(() => c.p.desp.pedir('GET', '/api/ocorrencias/nao-existe'))).medida;
      const sem = await noPedido(() => c.p.desp.pedir('GET', `/api/ocorrencias/${rota}?dia=${DIA}&marca=${marca}`));
      expect(await json(sem.resultado)).toEqual({ semMudanca: true, marca });
      expect(sem.medida.consultas).toBeLessThanOrEqual(sessao.consultas + 1);
      expect(sem.resultado.headers.get('etag')).toBeNull();
      // a marca de outro dia, ou errada, traz a resposta inteira
      const outro = await json<{ dia: string; marca: string }>(await c.p.desp.pedir('GET', `/api/ocorrencias/${rota}?dia=2027-03-09&marca=${marca}`));
      expect(outro.dia).toBe('2027-03-09');
      expect(outro.marca).not.toBe(marca);
      expect((await json<{ dia: string }>(await c.p.desp.pedir('GET', `/api/ocorrencias/${rota}?dia=${DIA}&marca=errada`))).dia).toBe(DIA);
    });
  }

  it('a Tabela com filtro também responde sem mudança, e a mudança no dia muda a marca dela', async () => {
    const consulta = `tabela?dia=${DIA}&estado=em_andamento`;
    const cheia = await json<TabelaDeOcorrencias & { marca: string }>(await c.p.desp.pedir('GET', `/api/ocorrencias/${consulta}`));
    expect(await json(await c.p.desp.pedir('GET', `/api/ocorrencias/${consulta}&marca=${cheia.marca}`))).toEqual({ semMudanca: true, marca: cheia.marca });
    const o = await nova();
    await json(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: agoraIso(), situacao: 'Começou a chover.' }));
    const nova1 = await json<TabelaDeOcorrencias & { marca: string }>(await c.p.desp.pedir('GET', `/api/ocorrencias/${consulta}&marca=${cheia.marca}`));
    expect(nova1.marca).not.toBe(cheia.marca);
    expect(nova1.ocorrencias.some((x) => x.id === o.id)).toBe(true);
  });

  it('a planilha ignora a marca', async () => {
    const marca = (await json<{ marca: string }>(await c.p.desp.pedir('GET', `/api/ocorrencias/espelho?dia=${DIA}`))).marca;
    for (const rota of ['espelho', 'incendios-florestais']) {
      const r = await c.p.desp.pedir('GET', `/api/ocorrencias/${rota}/exportar?dia=${DIA}&marca=${marca}`);
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toContain('spreadsheetml');
      expect(r.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('quem não tem caminho até as ocorrências segue recebendo 403, com a marca', async () => {
    const r = await c.p.nada.pedir('GET', `/api/ocorrencias/espelho?dia=${DIA}&marca=x`);
    expect(r.status).toBe(403);
  });
});
