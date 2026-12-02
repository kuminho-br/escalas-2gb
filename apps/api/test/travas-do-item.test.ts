import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.98.6, Tarefa 3: a trava de um item só (serviço, guarnição ou escala), marcada na unidade dona. Cenário fictício (D7): 2º GB > 1ª SB.
let api: ApiDeTeste;
let auxiliarGb: Pessoa;
let servicoGb: string;
let servicoSb: string;
const atual = hojeRecife().slice(0, 7);
const erro = async (r: Response) => ((await r.json()) as { erro?: string }).erro;
const criar = async (caminho: string, corpo: unknown, quem: 'admin' | 'gestorGb' = 'admin') => {
  const r = await api.pedir(quem, 'POST', caminho, corpo);
  expect(r.status, caminho).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const servico = (unidade: string, nome: string) => criar(`/api/unidades/${unidade}/servicos`, { nome, tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
const travar = (unidade: string, assunto: string, itemId: string) => api.pedir('gestorGb', 'POST', `/api/unidades/${unidade}/travas`, { assunto, itemId });
const tirar = (unidade: string, assunto: string, itemId: string) => api.pedir('gestorGb', 'DELETE', `/api/unidades/${unidade}/travas/${assunto}?item=${itemId}`);
const ativas = async (itemId: string) => (await api.banco.query<{ marcada_por: string }>('select marcada_por from trava where item_id = $1 and retirada_em is null', [itemId])).rows;

beforeAll(async () => {
  api = await montarApi();
  auxiliarGb = await entrarComo(api, { matricula: '100820-1', nome: 'AUXGB', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
  servicoGb = await servico(api.ids.gb, 'Praia IT');
  servicoSb = await servico(api.ids.secao, 'Praia da SB IT');
});
afterAll(async () => {
  await api.fechar();
});

describe('6.98.6: a trava do item', () => {
  it('o gestor do GB trava e tira a trava do serviço do GB; a ficha da dona diz como está', async () => {
    const ficha = async () => (await (await api.pedir('gestorGb', 'GET', `/api/servicos/${servicoGb}`)).json()) as { trava?: Record<string, unknown> };
    expect((await ficha()).trava).toMatchObject({ travaPropria: false, temaTravado: false, podeTravar: true });
    expect((await travar(api.ids.gb, 'servicos', servicoGb)).status).toBe(201);
    expect((await ficha()).trava).toMatchObject({ travaPropria: true });
    expect((await tirar(api.ids.gb, 'servicos', servicoGb)).status).toBe(200);
    expect(await ativas(servicoGb)).toEqual([]);
  });

  it('o auxiliar não trava', async () => {
    const r = await auxiliarGb.pedir('POST', `/api/unidades/${api.ids.gb}/travas`, { assunto: 'servicos', itemId: servicoGb });
    expect([r.status, await erro(r)]).toEqual([403, 'Só o gestor trava a configuração.']);
    const d = await auxiliarGb.pedir('DELETE', `/api/unidades/${api.ids.gb}/travas/servicos?item=${servicoGb}`);
    expect([d.status, await erro(d)]).toEqual([403, 'Só o gestor trava a configuração.']);
  });

  it('as recusas: assunto sem item, item de outra unidade, repetida e sem trava', async () => {
    const feriado = await travar(api.ids.gb, 'feriados', servicoGb);
    expect([feriado.status, await erro(feriado)]).toEqual([400, 'Só serviços, guarnições e escalas se travam item a item.']);
    for (const alheio of [servicoSb, '00000000-0000-0000-0000-000000000000']) {
      const r = await travar(api.ids.gb, 'servicos', alheio);
      expect([r.status, await erro(r)]).toEqual([400, 'Este cadastro não é desta unidade.']);
    }
    // o item de um cadastro com o assunto de outro também não é desta unidade
    expect((await travar(api.ids.gb, 'guarnicoes', servicoGb)).status).toBe(400);
    const semTrava = await tirar(api.ids.gb, 'servicos', servicoGb);
    expect([semTrava.status, await erro(semTrava)]).toEqual([404, 'Este item não está travado.']);
    expect((await travar(api.ids.gb, 'servicos', servicoGb)).status).toBe(201);
    const repetida = await travar(api.ids.gb, 'servicos', servicoGb);
    expect([repetida.status, await erro(repetida)]).toEqual([409, 'Este item já está travado.']);
    expect((await tirar(api.ids.gb, 'servicos', servicoGb)).status).toBe(200);
  });

  it('com o tema travado, o item novo da dona nasce travado por quem travou o tema, e nenhum item sai ou entra sozinho', async () => {
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto: 'servicos' })).status).toBe(201);
    const novo = await servico(api.ids.gb, 'Nasce IT');
    expect(await ativas(novo)).toEqual([{ marcada_por: api.usuarios.gestorGb }]);
    const trava = await travar(api.ids.gb, 'servicos', servicoGb);
    expect([trava.status, await erro(trava)]).toEqual([409, 'O tema inteiro já está travado nesta unidade.']);
    const solta = await tirar(api.ids.gb, 'servicos', novo);
    expect([solta.status, await erro(solta)]).toEqual([409, 'Com o tema travado, nenhum item fica de fora. Tire a trava do tema primeiro.']);
    const lista = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/travas`)).json()) as { assunto: string; travaPropria: boolean }[];
    expect(lista.filter((t) => t.travaPropria).map((t) => t.assunto)).toEqual(['servicos']);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.gb}/travas/servicos`)).status).toBe(200);
    expect(await ativas(novo)).toHaveLength(1);
    const lista2 = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/travas`)).json()) as { travaPropria: boolean }[];
    expect(lista2.some((t) => t.travaPropria)).toBe(false);
  });

  it('a guarnição e a escala criadas com o tema travado também nascem travadas', async () => {
    for (const assunto of ['guarnicoes', 'escalas']) expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto })).status).toBe(201);
    const g = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'Nasce G IT', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [] } });
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Nasce E IT' });
    for (const id of [g, e]) expect(await ativas(id)).toHaveLength(1);
    // a trava do tema de cima não faz o item de baixo nascer travado
    const daSb = await servico(api.ids.secao, `Livre IT ${somarMeses(atual, 1)}`);
    expect(await ativas(daSb)).toEqual([]);
    await api.banco.query('delete from trava');
    await inserir(api.banco, 'trava', { assunto: 'servicos', unidade_id: api.ids.gb, item_id: servicoGb, marcada_por: api.usuarios.gestorGb });
    expect(await ativas(servicoGb)).toHaveLength(1);
  });
});
