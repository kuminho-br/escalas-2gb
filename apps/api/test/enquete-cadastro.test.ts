import type { EnqueteNaLista } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.122: o cadastro da enquete, só do administrador. Cenário fictício (apoio-enquete). O relógio é injetado.
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
const relogio = new Date('2027-03-01T12:00:00-03:00');
const SO_ADMIN = 'Só o administrador cadastra enquetes.';

const nova = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Destaques do 2º GB',
  unidadeId: cenario.ids.GB,
  abreEm: '2027-03-10T08:00:00-03:00',
  fechaEm: '2027-03-17T18:00:00-03:00',
  oficiaisVotam: false,
  categorias: [
    { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
    { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
  ],
  ...extra,
});
const lista = async (): Promise<EnqueteNaLista[]> => (await api.pedir('admin', 'GET', '/api/enquetes')).json();
let criada = '';

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  await pessoaDaEnquete(api, cenario, 'SDALFA', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('o cadastro', () => {
  it('só o administrador cadastra', async () => {
    for (const quem of ['escalante', 'gestorGb', 'semPapel'] as const) {
      for (const [metodo, caminho, corpo] of [['GET', '/api/enquetes', undefined], ['POST', '/api/enquetes', nova()], ['PUT', `/api/enquetes/${cenario.ids.GB}`, nova()], ['DELETE', `/api/enquetes/${cenario.ids.GB}`, undefined]] as const) {
        const r = await api.pedir(quem, metodo, caminho, corpo);
        expect([r.status, await r.json()], `${quem} ${metodo}`).toEqual([403, { erro: SO_ADMIN }]);
      }
    }
  });

  it('cria a enquete com as duas categorias', async () => {
    const r = await api.pedir('admin', 'POST', '/api/enquetes', nova());
    expect(r.status).toBe(201);
    criada = ((await r.json()) as { id: string }).id;
    const categorias = (await api.banco.query('select nome, ordem, jornada, arte from enquete_categoria where enquete_id = $1 order by ordem', [criada])).rows;
    expect(categorias).toEqual([{ nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' }, { nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' }]);
    expect(await lista()).toEqual([
      {
        id: criada,
        titulo: 'Destaques do 2º GB',
        unidadeId: cenario.ids.GB,
        unidadeSigla: 'GB',
        abreEm: '2027-03-10T11:00:00.000Z',
        fechaEm: '2027-03-17T21:00:00.000Z',
        deTeste: false,
        oficiaisVotam: false,
        // a edição (6.123) abre o formulário já preenchido com a unidade e as duas categorias da lista
        categorias: categorias.map((k, i) => ({ ...k, id: expect.any(String), ordem: i + 1 })),
        votaram: 0,
        total: 1,
      },
    ]);
    // a auditoria diz quem cadastrou
    const quem = (await api.banco.query<{ usuario_id: string }>("select usuario_id from auditoria where tabela = 'enquete' and registro_id = $1", [criada])).rows;
    expect(quem).toEqual([{ usuario_id: api.usuarios.admin }]);
  });

  it('o encerramento antes da abertura é recusado', async () => {
    const r = await api.pedir('admin', 'POST', '/api/enquetes', nova({ fechaEm: '2027-03-09T18:00:00-03:00' }));
    expect([r.status, ((await r.json()) as { campos: Record<string, string> }).campos]).toEqual([400, { fechaEm: 'O encerramento precisa ser depois da abertura.' }]);
  });

  it('a unidade precisa existir', async () => {
    const r = await api.pedir('admin', 'POST', '/api/enquetes', nova({ unidadeId: '0f8b1c1e-6c1a-4a7e-9d2b-1a2b3c4d5e6f' }));
    expect([r.status, await r.json()]).toEqual([404, { erro: 'Unidade não encontrada.' }]);
  });

  // mudar o prazo, e o resto da edição, é a edição geral (PUT /enquetes/:id, 6.123): enquete-editar.test.ts
});
