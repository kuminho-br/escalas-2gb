import type { GradeDoMes, MilitarExterno } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, entrarComo, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.33, Task 1: o militar externo, de outra unidade, que o gestor traz para a escala da unidade dele. Dados fictícios (D7).
let api: ApiDeTeste;
let outraSecao: string;
let seq = 0;
const hoje = hojeRecife();
const FRASE = 'Trazer e tirar militar de outra unidade é de quem escala nesta unidade.';

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
});
afterAll(async () => {
  await api.fechar();
});

/** Um militar fictício lotado na unidade dada (a 2ª SB por padrão), sem e-mail. */
async function militarDe(unidadeId = outraSecao) {
  seq++;
  return criarMilitar(api, { matricula: `100${String(700 + seq).padStart(3, '0')}-${seq % 10}`, email: null, unidadeId });
}
const trazer = (militarId: string, quem: 'escalante' | 'gestorGb' | 'admin' | 'semPapel' = 'gestorGb', unidadeId = api.ids.secao) =>
  api.pedir(quem, 'POST', `/api/unidades/${unidadeId}/externos`, { militarId });
const externos = async (unidadeId = api.ids.secao, quem: 'escalante' | 'gestorGb' | 'admin' = 'escalante'): Promise<MilitarExterno[]> =>
  (await api.pedir(quem, 'GET', `/api/unidades/${unidadeId}/externos`)).json();

describe('trazer o militar externo para a escala da unidade', () => {
  it('o gestor acima da unidade traz um militar de outra unidade: 201 com os dados dele; a lotação não muda; o auxiliar vê na lista', async () => {
    const id = await militarDe();
    const r = await trazer(id);
    expect(r.status).toBe(201);
    const criado: MilitarExterno = await r.json();
    expect(criado).toMatchObject({ militarId: id, posto: 'SD', lotacao: '2ª SB / 2º GB', desde: hoje, ate: null, vinculoId: expect.any(String), nomeGuerra: expect.any(String), matricula: expect.any(String) });
    expect((await externos()).map((e) => e.militarId)).toContain(id);
    // a lotação dele continua a da origem, e o vínculo guarda o dia em que valeu a partir de
    const lotacao = (await api.banco.query<{ unidade_id: string }>('select unidade_id from rastreio where militar_id = $1 and ate is null', [id])).rows;
    expect(lotacao).toEqual([{ unidade_id: outraSecao }]);
    const vinculo = (await api.banco.query<{ desde: string; ate: string | null }>("select to_char(desde, 'YYYY-MM-DD') as desde, ate from vinculo_externo where id = $1", [criado.vinculoId])).rows[0]!;
    expect(vinculo).toEqual({ desde: hoje, ate: null });
  });

  it('a lista traz os externos vigentes hoje, do posto mais alto para o mais baixo', async () => {
    const sd = await militarDe();
    const cb = await militarDe();
    await api.banco.query("update militar set posto_grad_id = (select id from posto_grad where sigla = 'CB') where id = $1", [cb]);
    await trazer(sd);
    await trazer(cb);
    const postos = (await externos()).map((x) => x.posto);
    expect(postos.indexOf('CB')).toBeLessThan(postos.lastIndexOf('SD'));
    expect((await externos()).every((x) => x.desde <= hoje)).toBe(true);
  });

  // 6.96: trazer e tirar são de quem escala na unidade (o nível de acesso de cadastro nela ou acima, ou a competência Escalas sobre ela), e não só do gestor
  it('o escalante da unidade traz o militar de outra unidade: 201, e ele aparece na lista', async () => {
    const id = await militarDe();
    const r = await trazer(id, 'escalante');
    expect(r.status).toBe(201);
    expect((await externos()).map((e) => e.militarId)).toContain(id);
  });

  it('o militar comum e o escalante de outra unidade recebem 403 com a frase nova, e nada é gravado', async () => {
    const id = await militarDe();
    for (const quem of ['semPapel', 'escalante'] as const) {
      // o escalante da 1ª SB não escala na 2ª SB: trazer para lá é recusado
      const r = await trazer(id, quem, quem === 'escalante' ? outraSecao : api.ids.secao);
      expect(r.status).toBe(403);
      expect((await r.json()).erro).toBe(FRASE);
    }
    expect((await externos()).map((e) => e.militarId)).not.toContain(id);
  });

  it('quem tem a competência Escalas sobre a unidade (e nível em outra) também traz', async () => {
    const outra = await entrarComo(api, { matricula: '100961-1', nome: 'ESCOUTRA', nivel: { papel: 'escalante', unidadeId: outraSecao } });
    const id = await militarDe();
    expect((await outra.pedir('POST', `/api/unidades/${api.ids.secao}/externos`, { militarId: id })).status).toBe(403);
    const k = await inserir(api.banco, 'competencia', { unidade_id: outraSecao, assunto: 'escalas', alcance_unidade_id: api.ids.secao, inclui_abaixo: false, desde: '2026-01-01' });
    try {
      expect((await outra.pedir('POST', `/api/unidades/${api.ids.secao}/externos`, { militarId: id })).status).toBe(201);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [k]);
    }
  });

  it('não traz quem está no alcance', async () => {
    const da = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DA' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const id = await militarDe(da);
    const k = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
    try {
      const r = await trazer(id);
      expect(r.status).toBe(409);
      expect((await r.json()).erro).toBe('Este militar já pode ser escalado aqui: ele está no alcance da competência de Escalas desta unidade.');
      expect((await externos()).map((e) => e.militarId)).not.toContain(id);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [k]);
    }
  });

  it('o administrador traz em qualquer unidade (um militar da 1ª SB para a 2ª SB)', async () => {
    const id = await militarDe(api.ids.secao);
    const r = await trazer(id, 'admin', outraSecao);
    expect(r.status).toBe(201);
    expect((await r.json()).lotacao).toBe('1ª SB / 2º GB');
  });

  it('Review Focus 5: quem já é da unidade, ou de uma unidade de baixo dela, é 400 "Este militar já é desta unidade."', async () => {
    const daUnidade = await militarDe(api.ids.secao);
    const a = await trazer(daUnidade);
    expect(a.status).toBe(400);
    expect((await a.json()).erro).toBe('Este militar já é desta unidade.');
    // o 2º GB recebe um militar lotado na 2ª SB, que é uma unidade de baixo dele
    const deBaixo = await militarDe(outraSecao);
    const b = await trazer(deBaixo, 'gestorGb', api.ids.gb);
    expect(b.status).toBe(400);
    expect((await b.json()).erro).toBe('Este militar já é desta unidade.');
  });

  it('Review Focus 4: com o vínculo aberto, trazer de novo é 409 "Já está na escala de 1ª SB." (nunca erro de banco)', async () => {
    const id = await militarDe();
    expect((await trazer(id)).status).toBe(201);
    const r = await trazer(id);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Já está na escala de 1ª SB.');
  });

  it('militar que não existe é 404; corpo sem o militar é 400; unidade que não existe é 404', async () => {
    expect((await trazer('00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/externos`, {})).status).toBe(400);
    expect((await trazer(await militarDe(), 'gestorGb', '00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });
});

describe('tirar o militar externo da escala', () => {
  it('o gestor tira: 204, ele some da lista, e trazer de novo depois abre um vínculo novo (o antigo fica com o fim)', async () => {
    const id = await militarDe();
    const primeiro: MilitarExterno = await (await trazer(id)).json();
    // o vínculo valeu desde alguns dias atrás: sair hoje fecha o vínculo no dia anterior
    await api.banco.query('update vinculo_externo set desde = $2::date where id = $1', [primeiro.vinculoId, somarDias(hoje, -5)]);
    const r = await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${primeiro.vinculoId}`);
    expect(r.status).toBe(204);
    expect((await externos()).map((e) => e.militarId)).not.toContain(id);
    const antigo = (await api.banco.query<{ ate: string }>("select to_char(ate, 'YYYY-MM-DD') as ate from vinculo_externo where id = $1", [primeiro.vinculoId])).rows[0]!;
    expect(antigo.ate).toBe(somarDias(hoje, -1));
    const novo = await trazer(id);
    expect(novo.status).toBe(201);
    const segundo: MilitarExterno = await novo.json();
    expect(segundo.vinculoId).not.toBe(primeiro.vinculoId);
    expect((await api.banco.query('select 1 from vinculo_externo where militar_id = $1', [id])).rows).toHaveLength(2);
  });

  it('trazido hoje e tirado hoje: nenhum dia chegou a valer, e trazer de novo no mesmo dia também é 201', async () => {
    const id = await militarDe();
    const v: MilitarExterno = await (await trazer(id)).json();
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${v.vinculoId}`)).status).toBe(204);
    expect((await externos()).map((e) => e.militarId)).not.toContain(id);
    expect((await trazer(id)).status).toBe(201);
  });

  it('o escalante tira: 204; o militar comum não tira: 403 com a frase nova e o vínculo continua; tirar de outra unidade ou o que não existe é 404', async () => {
    const id = await militarDe();
    const v: MilitarExterno = await (await trazer(id)).json();
    const r = await api.pedir('semPapel', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${v.vinculoId}`);
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe(FRASE);
    expect((await externos()).map((e) => e.militarId)).toContain(id);
    // o vínculo é da 1ª SB: pelo caminho da 2ª SB ele não existe
    expect((await api.pedir('admin', 'DELETE', `/api/unidades/${outraSecao}/externos/${v.vinculoId}`)).status).toBe(404);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.secao}/externos/00000000-0000-4000-8000-000000000000`)).status).toBe(404);
    expect((await api.pedir('escalante', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${v.vinculoId}`)).status).toBe(204);
    expect((await externos()).map((e) => e.militarId)).not.toContain(id);
  });

  it('tirar não apaga os lançamentos já feitos (a alocação do externo continua)', async () => {
    const id = await militarDe();
    const v: MilitarExterno = await (await trazer(id)).json();
    // a escala não existe neste cenário: a prova é que o DELETE do vínculo não mexe na tabela de alocações
    const antes = (await api.banco.query<{ n: string }>('select count(*) as n from alocacao')).rows[0]!.n;
    await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${v.vinculoId}`);
    expect((await api.banco.query<{ n: string }>('select count(*) as n from alocacao')).rows[0]!.n).toBe(antes);
  });
});

// 6.121 (item 105): o externo é dito pelo rótulo da lotação, que cresce para cima quando duas unidades saem iguais, na lista dos externos, na lista de Militares e na origem da linha da Grade
describe('o rótulo da lotação nos externos (6.121)', () => {
  it('duas unidades SPQ, uma no 2º GB e outra no 3º GB: o externo lotado numa delas aparece como "SPQ / 2º GB"', async () => {
    const mae = (await api.banco.query<{ mae_id: string; tipo: string }>('select mae_id, tipo from unidade where id = $1', [api.ids.gb])).rows[0]!;
    const gb3 = await inserir(api.banco, 'unidade', { tipo: mae.tipo, sigla: '3º GB', nome: '3º GB de teste', mae_id: mae.mae_id, desde: '2020-01-01' });
    const spq = async (u: string) => inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPQ', nome: 'SPQ de teste', mae_id: u, desde: '2020-01-01' });
    const doGb = await spq(api.ids.gb);
    await spq(gb3);
    const id = await militarDe(doGb);
    const v: MilitarExterno = await (await trazer(id)).json();
    expect(v.lotacao).toBe('SPQ / 2º GB');
    expect((await externos()).find((e) => e.militarId === id)?.lotacao).toBe('SPQ / 2º GB');
    const lista = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/militares`)).json()) as { id: string; externo?: { lotacao: string } }[];
    expect(lista.find((l) => l.id === id)?.externo).toEqual({ lotacao: 'SPQ / 2º GB' });
    const grade = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/grade/${hoje.slice(0, 7)}`)).json()) as GradeDoMes;
    expect(grade.grupos.flatMap((g) => g.linhas).find((l) => l.militarId === id)?.origem).toMatch(/^SPQ \/ 2º GB · /);
  });
});

// 6.121: o período do vínculo ("desde" e "até") muda para qualquer dia, inclusive no passado (decisão do usuário, 5/12). O vínculo só muda a visibilidade: as alocações ficam.
describe('mudar o período do vínculo (6.121)', () => {
  const mudar = (vinculoId: string, corpo: unknown, quem: 'escalante' | 'gestorGb' | 'admin' | 'semPapel' = 'escalante', unidadeId = api.ids.secao) =>
    api.pedir(quem, 'PATCH', `/api/unidades/${unidadeId}/externos/${vinculoId}`, corpo);
  const trazido = async () => {
    const id = await militarDe();
    return (await (await trazer(id)).json()) as MilitarExterno;
  };
  const naLista = async (vinculoId: string) => (await externos()).find((e) => e.vinculoId === vinculoId);

  it('mudar o desde para um dia passado: 200, e o GET mostra o novo desde', async () => {
    const v = await trazido();
    const r = await mudar(v.vinculoId, { desde: somarDias(hoje, -20), ate: null });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ...v, desde: somarDias(hoje, -20), ate: null });
    expect((await naLista(v.vinculoId))?.desde).toBe(somarDias(hoje, -20));
  });

  it('mudar o desde para o futuro: o vínculo continua na lista', async () => {
    const v = await trazido();
    expect((await mudar(v.vinculoId, { desde: somarDias(hoje, 5), ate: somarDias(hoje, 40) })).status).toBe(200);
    expect(await naLista(v.vinculoId)).toMatchObject({ desde: somarDias(hoje, 5), ate: somarDias(hoje, 40) });
  });

  it('um período que já terminou sai da lista (fica no banco), e o até de hoje ainda aparece', async () => {
    const v = await trazido();
    expect((await mudar(v.vinculoId, { desde: somarDias(hoje, -30), ate: somarDias(hoje, -10) })).status).toBe(200);
    expect(await naLista(v.vinculoId)).toBeUndefined();
    const guardado = (await api.banco.query<{ ate: string }>("select to_char(ate, 'YYYY-MM-DD') as ate from vinculo_externo where id = $1", [v.vinculoId])).rows[0]!;
    expect(guardado.ate).toBe(somarDias(hoje, -10));
    // um vínculo antigo também pode ser mudado (qualquer vínculo da unidade)
    expect((await mudar(v.vinculoId, { desde: somarDias(hoje, -30), ate: hoje })).status).toBe(200);
    expect(await naLista(v.vinculoId)).toMatchObject({ ate: hoje });
  });

  it('o até antes do desde: 400 "O fim do período não pode ser antes do início."', async () => {
    const v = await trazido();
    const r = await mudar(v.vinculoId, { desde: hoje, ate: somarDias(hoje, -1) });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('O fim do período não pode ser antes do início.');
    expect(await naLista(v.vinculoId)).toMatchObject({ desde: hoje, ate: null });
  });

  it('data que não existe ou campo faltando: 400, nada muda', async () => {
    const v = await trazido();
    for (const corpo of [{ desde: '2026-02-30', ate: null }, { ate: null }, { desde: hoje }]) expect((await mudar(v.vinculoId, corpo)).status, JSON.stringify(corpo)).toBe(400);
    expect(await naLista(v.vinculoId)).toMatchObject({ desde: hoje, ate: null });
  });

  it('dois períodos sobrepostos do mesmo militar na unidade: 409 "Este militar já tem outro período na escala de {sigla} nessas datas."', async () => {
    const v = await trazido();
    await inserir(api.banco, 'vinculo_externo', { militar_id: v.militarId, unidade_id: api.ids.secao, desde: somarDias(hoje, -60), ate: somarDias(hoje, -30) });
    const r = await mudar(v.vinculoId, { desde: somarDias(hoje, -40), ate: null });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Este militar já tem outro período na escala de 1ª SB nessas datas.');
    expect(await naLista(v.vinculoId)).toMatchObject({ desde: hoje, ate: null });
  });

  it('as alocações não mudam', async () => {
    const v = await trazido();
    await mudar(v.vinculoId, { desde: somarDias(hoje, -10), ate: null });
    const servicoId = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'PRONTO 6121', tipo: 'ordinario', cor: '#7a3b0f', sem_escala: true });
    const turnoId = await inserir(api.banco, 'turno', { servico_id: servicoId, letra: 'A', inicio: '08:00', fim: '20:00' });
    const guardadas = async () => (await api.banco.query("select id, to_char(data, 'YYYY-MM-DD') as data, unidade_id from alocacao where militar_id = $1", [v.militarId])).rows;
    await inserir(api.banco, 'alocacao', { unidade_id: api.ids.secao, militar_id: v.militarId, servico_id: servicoId, turno_id: turnoId, data: somarDias(hoje, -5), origem: 'pre_escala' });
    const antes = await guardadas();
    expect(antes).toHaveLength(1);
    expect((await mudar(v.vinculoId, { desde: somarDias(hoje, 2), ate: null })).status).toBe(200);
    expect(await guardadas()).toEqual(antes);
  });

  it('quem não escala na unidade: 403 com a frase fixa', async () => {
    const v = await trazido();
    const r = await mudar(v.vinculoId, { desde: somarDias(hoje, -3), ate: null }, 'semPapel');
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe(FRASE);
    expect(await naLista(v.vinculoId)).toMatchObject({ desde: hoje });
  });

  it('vínculo de outra unidade: 404 "Vínculo não encontrado."', async () => {
    const v = await trazido();
    for (const [unidadeId, vinculoId] of [[outraSecao, v.vinculoId], [api.ids.secao, '00000000-0000-4000-8000-000000000000'], [api.ids.secao, 'x']] as const) {
      const r = await mudar(vinculoId, { desde: somarDias(hoje, -3), ate: null }, 'admin', unidadeId);
      expect(r.status).toBe(404);
      expect((await r.json()).erro).toBe('Vínculo não encontrado.');
    }
    expect(await naLista(v.vinculoId)).toMatchObject({ desde: hoje });
  });
});

describe('o militar externo na Consulta e na lista de Militares (6.33, Task 3)', () => {
  const fichaDaConsulta = async (id: string, quem: 'escalante' | 'gestorGb' | 'admin', unidadeId?: string) =>
    (await api.pedir(quem, 'GET', `/api/consulta/militares/${id}${unidadeId ? `?unidade=${unidadeId}` : ''}`)).json();
  const lista = async (quem: 'escalante' | 'gestorGb' = 'escalante') => (await api.pedir(quem, 'GET', `/api/unidades/${api.ids.secao}/militares`)).json();

  it('na ficha da Consulta, o gestor da unidade de trabalho vê `externo` (sem vínculo: pode trazer; com vínculo aberto: pode tirar)', async () => {
    const id = await militarDe();
    const antes = await fichaDaConsulta(id, 'gestorGb', api.ids.secao);
    expect(antes.externo).toEqual({ unidadeSigla: '1ª SB', vinculoId: null });
    const v: MilitarExterno = await (await trazer(id)).json();
    const depois = await fichaDaConsulta(id, 'gestorGb', api.ids.secao);
    expect(depois.externo).toEqual({ unidadeSigla: '1ª SB', vinculoId: v.vinculoId });
  });

  it('o escalante da unidade também vê `externo` na ficha da Consulta (6.96); quem é da própria unidade (ou de baixo) e a ficha pedida sem a unidade de trabalho não recebem', async () => {
    const deFora = await militarDe();
    expect((await fichaDaConsulta(deFora, 'escalante', api.ids.secao)).externo).toEqual({ unidadeSigla: '1ª SB', vinculoId: null });
    expect((await fichaDaConsulta(deFora, 'gestorGb')).externo).toBeUndefined();
    const daUnidade = await militarDe(api.ids.secao);
    expect((await fichaDaConsulta(daUnidade, 'gestorGb', api.ids.secao)).externo).toBeUndefined();
    // o 2º GB recebe o militar da 2ª SB (uma unidade de baixo dele): nada a trazer
    expect((await fichaDaConsulta(deFora, 'gestorGb', api.ids.gb)).externo).toBeUndefined();
  });

  it('a lista de Militares da unidade traz os externos vigentes: equipe Externa do cadastro, a lotação de origem e nenhuma pendência de cadastro; tirar os faz sumir', async () => {
    const id = await militarDe();
    const v: MilitarExterno = await (await trazer(id)).json();
    const linha = (await lista()).find((l: { id: string }) => l.id === id);
    expect(linha).toMatchObject({ id, equipe: 'Externa', externo: { lotacao: '2ª SB / 2º GB' }, pendencias: [] });
    // quem é da unidade não tem a chave
    expect((await lista()).filter((l: { externo?: unknown }) => l.externo === undefined).length).toBeGreaterThan(0);
    await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${v.vinculoId}`);
    expect((await lista()).some((l: { id: string }) => l.id === id)).toBe(false);
  });
});

describe('a busca da Consulta diz quem já é da unidade de trabalho (6.36)', () => {
  const buscar = async (texto: string, unidadeDeTrabalho?: string) =>
    (await (await api.pedir('gestorGb', 'GET', `/api/consulta/militares?texto=${encodeURIComponent(texto)}${unidadeDeTrabalho ? `&unidadeDeTrabalho=${unidadeDeTrabalho}` : ''}`)).json()) as { militares: { id: string; daUnidade?: boolean }[] };

  it('com a unidade de trabalho, cada linha traz `daUnidade` (lotado nela ou numa de baixo); sem ela, a chave nem existe', async () => {
    const deFora = await militarDe();
    const daUnidade = await militarDe(api.ids.secao);
    const nome = async (id: string) => (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [id])).rows[0]!.matricula;
    const comUnidade = await buscar(await nome(deFora), api.ids.secao);
    expect(comUnidade.militares.find((m) => m.id === deFora)!.daUnidade).toBe(false);
    expect((await buscar(await nome(daUnidade), api.ids.secao)).militares.find((m) => m.id === daUnidade)!.daUnidade).toBe(true);
    // o 2º GB tem a 2ª SB embaixo dele
    expect((await buscar(await nome(deFora), api.ids.gb)).militares.find((m) => m.id === deFora)!.daUnidade).toBe(true);
    expect('daUnidade' in (await buscar(await nome(deFora))).militares.find((m) => m.id === deFora)!).toBe(false);
  });

  it('unidade de trabalho que não existe é 404', async () => {
    const r = await api.pedir('gestorGb', 'GET', '/api/consulta/militares?texto=abc&unidadeDeTrabalho=00000000-0000-4000-8000-000000000000');
    expect(r.status).toBe(404);
  });
});

// 6.103: quem está no alcance da competência Escalas da unidade já pode ser escalado lá: "De outras unidades" e a ficha da Consulta não oferecem trazer
describe('a Consulta e o alcance (6.103)', () => {
  let da: string;
  let competencia: string;
  let doAlcance: string;
  let deFora: string;
  const matriculaDe = async (id: string) => (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [id])).rows[0]!.matricula;
  const naBusca = async (id: string, unidadeDeTrabalho?: string) => {
    const r = await api.pedir('gestorGb', 'GET', `/api/consulta/militares?texto=${await matriculaDe(id)}${unidadeDeTrabalho ? `&unidadeDeTrabalho=${unidadeDeTrabalho}` : ''}`);
    return ((await r.json()) as { militares: { id: string; daUnidade?: boolean; noAlcance?: boolean }[] }).militares.find((m) => m.id === id)!;
  };

  beforeAll(async () => {
    da = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DA' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
    doAlcance = await militarDe(da);
    deFora = await militarDe();
  });
  afterAll(async () => {
    await api.banco.query('delete from competencia where id = $1', [competencia]);
  });

  it('na busca com a unidade de trabalho, quem está no alcance vem marcado; sem a unidade, a chave nem existe', async () => {
    expect(await naBusca(doAlcance, api.ids.secao)).toMatchObject({ daUnidade: false, noAlcance: true });
    expect(await naBusca(deFora, api.ids.secao)).toMatchObject({ daUnidade: false, noAlcance: false });
    expect('noAlcance' in (await naBusca(doAlcance))).toBe(false);
  });

  it('a ficha de quem está no alcance, pedida com a unidade de trabalho, não oferece trazer; a de quem está fora continua oferecendo', async () => {
    const ficha = async (id: string) => (await api.pedir('gestorGb', 'GET', `/api/consulta/militares/${id}?unidade=${api.ids.secao}`)).json();
    expect((await ficha(doAlcance)).externo).toBeUndefined();
    expect((await ficha(deFora)).externo).toEqual({ unidadeSigla: '1ª SB', vinculoId: null });
  });
});
