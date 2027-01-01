import type { CandidatosDaEnquete, EnqueteNaLista } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.123, Task 4: a edição geral da enquete (PUT /enquetes/:id), só do administrador: sem voto muda tudo; com algum voto, só o título e o prazo; terminada só se exclui. Cenário fictício (apoio-enquete).
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
let relogio = new Date('2027-03-12T12:00:00-03:00');
const DENTRO = new Date('2027-03-12T12:00:00-03:00');
const SO_TITULO_E_PRAZO = 'Já há votos: só o título e o prazo mudam.';

const corpo = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Destaques editados',
  unidadeId: cenario.ids.GB,
  abreEm: '2027-03-11T08:00:00-03:00',
  fechaEm: '2027-03-19T18:00:00-03:00',
  oficiaisVotam: false,
  categorias: [
    { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
    { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
  ],
  ...extra,
});
const editar = (id: string, dados: unknown, quem: 'admin' | 'gestorGb' | 'escalante' = 'admin') => api.pedir(quem, 'PUT', `/api/enquetes/${id}`, dados);
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];
const linha = async (id: string) => (await api.banco.query('select titulo, unidade_id, abre_em, fecha_em, oficiais_votam from enquete where id = $1', [id])).rows[0]!;
const categorias = async (id: string) => (await api.banco.query('select id, nome, ordem, jornada, arte from enquete_categoria where enquete_id = $1 order by ordem', [id])).rows;
async function comVoto(titulo: string) {
  const e = await novaEnqueteDeTeste(api, cenario, titulo, { abre: '2027-03-10T08:00:00-03:00', fecha: '2027-03-18T18:00:00-03:00' });
  const r = await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: e.op, votadoId: cenario.militares.CBBETA }, { categoriaId: e.adm, votadoId: cenario.militares.SGTGAMA }] });
  expect(r.status, await r.clone().text()).toBe(201);
  return e;
}

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  await pessoaDaEnquete(api, cenario, 'SDALFA', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoaDaEnquete(api, cenario, 'CBBETA', { posto: 'CB', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoaDaEnquete(api, cenario, 'SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('sem voto, o administrador edita tudo', () => {
  it('muda o título, a unidade, as duas categorias (nome, jornada e arte), o prazo e `oficiaisVotam`, e devolve a linha da lista', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Original', { abre: '2027-03-10T08:00:00-03:00', fecha: '2027-03-17T18:00:00-03:00' });
    const antes = await categorias(e.id);
    const r = await editar(e.id, corpo({
      unidadeId: cenario.ids.SB1,
      oficiaisVotam: true,
      categorias: [
        { nome: 'Primeira nova', jornada: 'adm', arte: 'administrativo' },
        { nome: 'Segunda nova', jornada: 'pronto', arte: 'operacional' },
      ],
    }));
    expect(r.status, await r.clone().text()).toBe(200);
    const lista = (await r.json()) as EnqueteNaLista;
    expect(lista).toMatchObject({ id: e.id, titulo: 'Destaques editados', unidadeSigla: 'SB1', abreEm: '2027-03-11T11:00:00.000Z', fechaEm: '2027-03-19T21:00:00.000Z', oficiaisVotam: true, votaram: 0 });
    expect(await linha(e.id)).toMatchObject({ titulo: 'Destaques editados', unidade_id: cenario.ids.SB1, oficiais_votam: true });
    const depois = await categorias(e.id);
    // as categorias são trocadas no lugar: os ids e a ordem continuam
    expect(depois.map((x) => x.id)).toEqual(antes.map((x) => x.id));
    expect(depois.map((x) => [x.nome, x.ordem, x.jornada, x.arte])).toEqual([['Primeira nova', 1, 'adm', 'administrativo'], ['Segunda nova', 2, 'pronto', 'operacional']]);
  });

  it('Review Focus 7: editar as categorias de uma enquete sem voto e depois votar: o voto usa as categorias novas, e os ids são os mesmos', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Categorias que mudam', { abre: '2027-03-10T09:00:00-03:00', fecha: '2027-03-18T09:00:00-03:00' });
    const ids = (await categorias(e.id)).map((x) => x.id);
    // a primeira categoria passa a ser do ADM (candidatos: o SGTGAMA); a segunda, do Pronto
    expect((await editar(e.id, corpo({ titulo: 'Categorias que mudam', categorias: [{ nome: 'Só o ADM', jornada: 'adm', arte: 'administrativo' }, { nome: 'Só o Pronto', jornada: 'pronto', arte: 'operacional' }] }))).status).toBe(200);
    expect((await categorias(e.id)).map((x) => x.id)).toEqual(ids);
    const lista = (await (await cenario.gente.SDALFA!.pedir('GET', `/api/enquetes/${e.id}/candidatos`)).json()) as CandidatosDaEnquete;
    expect(lista.map((x) => [x.categoriaId, x.candidatos.map((p) => p.nomeGuerra)])).toEqual([[ids[0], ['SGTGAMA']], [ids[1], ['CBBETA']]]);
    const voto = await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: ids[0], votadoId: cenario.militares.SGTGAMA }, { categoriaId: ids[1], votadoId: cenario.militares.CBBETA }] });
    expect(voto.status, await voto.clone().text()).toBe(201);
    // um voto na categoria nova com o candidato da jornada antiga é recusado
    const errado = await cenario.gente.CBBETA!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: ids[0], votadoId: cenario.militares.SDALFA }, { categoriaId: ids[1], votadoId: cenario.militares.SDALFA }] });
    expect(errado.status).toBe(400);
  });
});

describe('com voto, só o título e o prazo mudam', () => {
  it('muda o título e o prazo (200), e o resto fica', async () => {
    const e = await comVoto('Com voto');
    const antes = await linha(e.id);
    const r = await editar(e.id, corpo({ titulo: 'Novo título', fechaEm: '2027-03-25T18:00:00-03:00', abreEm: '2027-03-09T08:00:00-03:00' }));
    expect(r.status, await r.clone().text()).toBe(200);
    expect(((await r.json()) as EnqueteNaLista)).toMatchObject({ titulo: 'Novo título', fechaEm: '2027-03-25T21:00:00.000Z', abreEm: '2027-03-09T11:00:00.000Z', votaram: 1 });
    expect(await linha(e.id)).toMatchObject({ unidade_id: antes.unidade_id, oficiais_votam: antes.oficiais_votam });
    expect((await categorias(e.id)).map((x) => x.nome)).toEqual(['Destaque operacional', 'Destaque administrativo']);
  });

  it('a unidade, uma categoria (nome, jornada ou arte) ou `oficiaisVotam` diferente dá 409, e nada muda (nem o título que veio junto)', async () => {
    const e = await comVoto('Com voto e recusas');
    const antes = await linha(e.id);
    const trocas: Record<string, unknown>[] = [
      { unidadeId: cenario.ids.SB1 },
      { oficiaisVotam: true },
      { categorias: [{ nome: 'Outro nome', jornada: 'pronto', arte: 'operacional' }, { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' }] },
      { categorias: [{ nome: 'Destaque operacional', jornada: 'adm', arte: 'operacional' }, { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' }] },
      { categorias: [{ nome: 'Destaque operacional', jornada: 'pronto', arte: 'administrativo' }, { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' }] },
    ];
    for (const troca of trocas) expect(await erro(await editar(e.id, corpo({ titulo: 'Não vale', ...troca }))), JSON.stringify(troca)).toEqual([409, SO_TITULO_E_PRAZO]);
    expect(await linha(e.id)).toEqual(antes);
  });
});

describe('quem edita e quando', () => {
  it('só o administrador: outro nível dá 403, e a enquete fica', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Só o admin', { abre: '2027-03-10T10:00:00-03:00', fecha: '2027-03-18T10:00:00-03:00' });
    for (const quem of ['gestorGb', 'escalante'] as const) expect((await editar(e.id, corpo(), quem)).status, quem).toBe(403);
    expect((await linha(e.id)).titulo).toBe('Só o admin');
  });

  it('a enquete que não existe (ou o endereço que não é um UUID) dá 404', async () => {
    expect((await editar('00000000-0000-0000-0000-000000000000', corpo())).status).toBe(404);
    expect((await editar('nao-e-uuid', corpo())).status).toBe(404);
  });

  it('a enquete terminada não se edita (409 "A votação já terminou."): só se exclui', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Terminada', { abre: '2027-03-10T11:00:00-03:00', fecha: '2027-03-17T11:00:00-03:00' });
    relogio = new Date('2027-03-18T12:00:00-03:00');
    try {
      expect(await erro(await editar(e.id, corpo()))).toEqual([409, 'A votação já terminou.']);
    } finally {
      relogio = DENTRO;
    }
    expect((await linha(e.id)).titulo).toBe('Terminada');
  });

  it('o PATCH do prazo não existe mais (404)', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Sem o PATCH', { abre: '2027-03-10T12:00:00-03:00', fecha: '2027-03-18T12:00:00-03:00' });
    const r = await api.pedir('admin', 'PATCH', `/api/enquetes/${e.id}/prazo`, { abreEm: '2027-03-10T12:00:00-03:00', fechaEm: '2027-03-19T12:00:00-03:00' });
    expect(r.status).toBe(404);
  });
});

describe('as regras do cadastro valem na edição', () => {
  it('o encerramento antes da abertura, o campo antigo `deTeste`, as categorias que não são duas e o título vazio são recusados (400)', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Regras', { abre: '2027-03-10T13:00:00-03:00', fecha: '2027-03-18T13:00:00-03:00' });
    expect((await editar(e.id, corpo({ fechaEm: '2027-03-10T07:00:00-03:00' }))).status).toBe(400);
    expect((await editar(e.id, { ...corpo(), deTeste: false })).status).toBe(400);
    expect((await editar(e.id, corpo({ categorias: [corpo().categorias[0]] }))).status).toBe(400);
    expect((await editar(e.id, corpo({ titulo: '  ' }))).status).toBe(400);
  });

  it('a unidade que não existe é 404 e a extinta é 400, só quando a unidade muda', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Unidades', { abre: '2027-03-10T14:00:00-03:00', fecha: '2027-03-18T14:00:00-03:00' });
    expect(await erro(await editar(e.id, corpo({ unidadeId: '00000000-0000-0000-0000-000000000000' })))).toEqual([404, 'Unidade não encontrada.']);
    await api.banco.query("update unidade set ate = '2020-12-31' where id = $1", [cenario.ids.FORA]);
    expect(await erro(await editar(e.id, corpo({ unidadeId: cenario.ids.FORA })))).toEqual([400, 'Esta unidade não existe mais.']);
    // a unidade da enquete que foi extinta depois não impede mudar o título (a unidade não muda)
    await api.banco.query("update unidade set ate = '2020-12-31' where id = $1", [cenario.ids.GB]);
    expect((await editar(e.id, corpo({ titulo: 'Título novo com a unidade extinta' }))).status).toBe(200);
    await api.banco.query('update unidade set ate = null where id = any($1::uuid[])', [[cenario.ids.FORA, cenario.ids.GB]]);
  });
});
