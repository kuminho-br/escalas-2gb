import type { Hono } from 'hono';
import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { criarRegistrosAlheios, rotasDaVarredura } from './registros-alheios.ts';

// Entrega 6.12, Task 8: as leituras das telas de escala aceitam a visão (a camada "Escala em montagem"), e só elas. Dados fictícios (D7).
let api: ApiDeTeste;
let hono: Hono;
let da: string;
let divOp: string;
let sb1: string; // dentro da DivOp
let outra: string; // dentro da DA, com um registro de cada tipo
let ids: Record<string, string>;
let oficial: Pessoa;
// o militar comum: sem nível de acesso nenhum (o `semPapel` do `montarApi` ganha um nível na seção alheia dos registros de teste)
let comum: Pessoa;
const hoje = hojeRecife();
const mes = hoje.slice(0, 7);
const dia1 = `${mes}-01`;
const proximo = somarMeses(mes, 1);
const quadro: Record<string, string> = {};

/** Os GET das cinco telas (Grade geral, Escala do mês, Efetivo por dia, Cotas e Voluntariado): saem de `apps/web/src/api/` (grade, escala-do-mes, efetivo-do-dia, cotas e voluntariado) e do que as telas pedem só para ler. */
const LEITURAS = [
  '/api/unidades/:u/grade/:mes',
  '/api/unidades/:u/grade/:mes/militares/:militarId/dias/:data',
  // 6.95: a busca de quem não está no mês, com a mesma permissão da Grade
  '/api/unidades/:u/grade/:mes/busca',
  // 6.251: depois de lançar, a Grade relê só as linhas de quem mudou: a mesma permissão da Grade
  '/api/unidades/:u/grade/:mes/linhas',
  '/api/unidades/:u/escalas',
  '/api/escalas/:id/mes/:mes',
  '/api/unidades/:u/cotas',
  // 6.296: quem está escalado no serviço da cota num dia (a tela diz antes de marcar "sem cota"): lê quem lê a tela Cotas, como a lista acima
  '/api/cotas/:id/escalados',
  '/api/unidades/:u/efetivo-do-dia/:data',
  '/api/unidades/:u/voluntariado/:mes',
  // 6.319: a Visão do mês e os livres de uma faixa leem quem lê a lista do Voluntariado
  '/api/unidades/:u/voluntariado/:mes/visao',
  '/api/unidades/:u/voluntariado/:mes/visao/livres',
  '/api/militares/:id/voluntariado/:mes',
  '/api/militares/:id/voluntariado/:mes/registro',
  '/api/escalas/:id/mes/:mes/registro',
  // 6.139: o Painel do mês, que lê quem lê a Grade
  '/api/unidades/:u/painel-do-mes/:mes',
  // 6.264.2: o histórico das exportações para o ESE é de quem lê a escala; a conferência e o script gravado são de quem a altera
  '/api/escalas/:id/mes/:mes/ese/exportacoes',
  // 6.273: o resumo da confirmação da remessa é de quem lê a escala (a remessa em si, o SEI e o desfazer são escrita)
  '/api/escalas/:id/mes/:mes/remessa',
];
/** Leituras que são POST: a exportação das cotas (6.179) e a planilha das alocações da Grade (6.275) não gravam nada e abrem para quem lê a tela; a varredura "quem só vê não grava" não as conta como escrita. */
const LEITURAS_POR_POST = ['/api/unidades/:u/cotas/exportar', '/api/unidades/:u/grade/:mes/exportar'];
/** Os mesmos GET, com os endereços de verdade da seção alheia. */
const enderecos = () => [
  `/api/unidades/${outra}/grade/${mes}`,
  `/api/unidades/${outra}/grade/${mes}/militares/${ids.militares}/dias/${mes}-05`,
  `/api/unidades/${outra}/grade/${mes}/busca?texto=ALHEIO`,
  `/api/unidades/${outra}/grade/${mes}/linhas?militares=${ids.militares}`,
  `/api/unidades/${outra}/escalas`,
  `/api/escalas/${ids.escalas}/mes/${mes}`,
  `/api/unidades/${outra}/cotas?mes=${proximo}`,
  `/api/unidades/${outra}/efetivo-do-dia/${mes}-05`,
  `/api/unidades/${outra}/voluntariado/${mes}`,
  `/api/unidades/${outra}/voluntariado/${mes}/visao`,
  `/api/unidades/${outra}/voluntariado/${mes}/visao/livres?data=${mes}-05&inicio=08:00&fim=20:00`,
  `/api/militares/${ids.militares}/voluntariado/${mes}`,
  `/api/militares/${ids.militares}/voluntariado/${mes}/registro`,
  `/api/escalas/${ids.escalas}/mes/${mes}/registro`,
  `/api/unidades/${outra}/painel-do-mes/${mes}`,
  `/api/escalas/${ids.escalas}/mes/${mes}/ese/exportacoes`,
];
const ler = (quem: Pessoa | 'admin' | 'gestorGb' | 'escalante' | 'semPapel', caminho: string) =>
  typeof quem === 'string' ? api.pedir(quem, 'GET', caminho) : quem.pedir('GET', caminho);
const statusDasLeituras = async (quem: Parameters<typeof ler>[0]) => {
  const r: Record<string, number> = {};
  for (const e of enderecos()) r[e.replace(outra, 'OUTRA').replace(ids.escalas!, 'ESCALA').replace(ids.militares!, 'MILITAR')] = (await ler(quem, e)).status;
  return r;
};
// 6.186: o voluntariado de um militar e o registro dele são de toda conta com sessão (todos veem o de todos): essas duas leituras respondem 200 a qualquer um
const DE_TODA_CONTA = /^\/api\/militares\/[^/]+\/voluntariado\//;
const todas = (status: number) => Object.fromEntries(enderecos().map((e) => [e.replace(outra, 'OUTRA').replace(ids.escalas!, 'ESCALA').replace(ids.militares!, 'MILITAR'), DE_TODA_CONTA.test(e) ? 200 : status]));
const marca = (bloco: string, camada: string, valor: boolean) => api.banco.query('update visao_bloco set ve = $3 where bloco = $1 and camada = $2', [bloco, camada, valor]);

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => (hono = criarApp({ banco, auth })));
  ({ da, divOp } = await divisoesDoGb(api));
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  sb1 = api.ids.secao;
  await api.banco.query('update unidade set mae_id = $2 where id = $1', [sb1, divOp]);
  outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '2ª SB', nome: '2ª Seção de Bombeiros', mae_id: da, desde: '2026-11-01' });
  ids = await criarRegistrosAlheios(api, outra);
  // o que as telas não podem mostrar de quem só consulta: o motivo e o boletim do afastamento, o CPF, o nascimento e o endereço
  await api.banco.query("update afastamento set motivo = 'Tratamento de saúde', boletim = 'BG 99/2026' where id = $1", [ids.afastamentos]);
  await api.banco.query(
    `update militar set cpf = '52998224725', nascimento_dia = 15, nascimento_mes = 3, nascimento_ano = 1985,
            cep = '50000000', logradouro = 'Rua Fictícia', numero = '10', bairro = 'Centro', cidade = 'Recife', uf = 'PE',
            telefone = '(81) 99999-0001', email = 'alheio@bombeiros.pe.gov.br' where id = $1`,
    [ids.militares],
  );
  comum = await entrarComo(api, { matricula: '100854-4', nome: 'SCOMUM' });
  oficial = await entrarComo(api, { matricula: '100852-2', nome: 'SOFICIAL', posto: 'CAP' });
  await inserir(api.banco, 'rastreio', { militar_id: oficial.militarId, unidade_id: sb1, jornada: 'adm', desde: dia1, quadro_id: quadro.QOC });
});
afterAll(async () => {
  await api.fechar();
});

describe('as leituras das telas, para quem tem nível de acesso', () => {
  it('quem tem nível de acesso na unidade lê: o auxiliar da seção, o gestor do grupamento e o administrador; unidade que não existe é 404', async () => {
    for (const [quem, unidade] of [['escalante', sb1], ['gestorGb', outra], ['admin', outra]] as const) {
      expect((await ler(quem, `/api/unidades/${unidade}/grade/${mes}`)).status, quem).toBe(200);
      expect((await ler(quem, `/api/unidades/${unidade}/cotas?mes=${proximo}`)).status, quem).toBe(200);
    }
    // a unidade que não existe, ou um id que nem é uuid, segue 404, e não 403
    expect((await ler('gestorGb', `/api/unidades/00000000-0000-4000-8000-000000000000/grade/${mes}`)).status).toBe(404);
    expect((await ler('gestorGb', `/api/unidades/x/grade/${mes}`)).status).toBe(404);
  });
});

describe('a privacidade de quem só consulta (a camada do oficial)', () => {
  it('os outros GET da unidade (Militares, ficha, Pecúlio, Configurações, Oficiais, importações) continuam 403 para o oficial, mesmo com a escala em montagem ligada', async () => {
    await marca('escala_em_montagem', 'oficial', true);
    try {
      const outros = [`/api/unidades/${outra}/militares?mes=${mes}`, `/api/militares/${ids.militares}`, `/api/unidades/${outra}/peculio?mes=${mes}`, `/api/unidades/${outra}/parametros`, `/api/unidades/${outra}/oficiais/${mes}`, `/api/unidades/${outra}/importacao/peculio/modelo`];
      for (const e of outros) expect((await ler(oficial, e)).status, e).toBe(403);
    } finally {
      await marca('escala_em_montagem', 'oficial', false);
    }
  });

  it('as telas lidas pelo oficial não trazem o motivo ou o boletim de um afastamento, CPF, nascimento, endereço, telefone ou e-mail', async () => {
    await marca('escala_em_montagem', 'oficial', true);
    try {
      const corpos: unknown[] = [];
      for (const e of enderecos()) {
        const r = await ler(oficial, e);
        expect(r.status, e).toBe(200);
        corpos.push(await r.json());
      }
      const texto = JSON.stringify(corpos);
      expect(texto).toContain('ALHEIO');
      expect(texto).not.toMatch(/Tratamento de saúde|BG 99\/2026|52998224725|Rua Fictícia|50000000|99999-0001|alheio@bombeiros/);
      const chaves = new Set<string>();
      const colher = (v: unknown) => {
        if (Array.isArray(v)) v.forEach(colher);
        else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { chaves.add(k); colher(x); }
      };
      colher(corpos);
      for (const proibida of ['cpf', 'nascimento', 'endereco', 'telefone', 'email', 'nascimentoDia', 'nascimentoMes']) expect(chaves.has(proibida), proibida).toBe(false);
    } finally {
      await marca('escala_em_montagem', 'oficial', false);
    }
  });
});

describe('a visão pela borda: o oficial e o militar comum', () => {
  it('com a borda inicial, o oficial e o militar comum recebem 403 nos mesmos GET', async () => {
    expect(await statusDasLeituras(oficial)).toEqual(todas(403));
    expect(await statusDasLeituras(comum)).toEqual(todas(403));
  });

  it('com "Escala em montagem" ligada para o oficial, o oficial lê em qualquer unidade e o militar comum continua sem; ligada para todos, o comum também lê', async () => {
    await marca('escala_em_montagem', 'oficial', true);
    try {
      expect(await statusDasLeituras(oficial)).toEqual(todas(200));
      expect(await statusDasLeituras(comum)).toEqual(todas(403));
      // a camada do oficial é pelo quadro de hoje: desmarcado o quadro, a leitura se vai na hora
      await api.banco.query("update quadro set oficial = false where sigla = 'QOC'");
      expect(await statusDasLeituras(oficial)).toEqual(todas(403));
      await api.banco.query("update quadro set oficial = true where sigla = 'QOC'");
      await marca('escala_em_montagem', 'todos', true);
      expect(await statusDasLeituras(comum)).toEqual(todas(200));
    } finally {
      await marca('escala_em_montagem', 'todos', false);
      await marca('escala_em_montagem', 'oficial', false);
      await api.banco.query("update quadro set oficial = true where sigla = 'QOC'");
    }
    expect(await statusDasLeituras(oficial)).toEqual(todas(403));
  });

  it('a exportação das cotas (POST de leitura, 6.179) abre para quem lê a tela Cotas e só para ele: 403 com a borda inicial, e com a camada ligada para todos o comum chega até a conferência das cotas (400)', async () => {
    const exportar = () => comum.pedir('POST', `/api/unidades/${outra}/cotas/exportar`, { mes, forma: 'servico', servicoIds: ['00000000-0000-4000-8000-000000000000'], colunas: ['SERVIÇO'] });
    expect((await exportar()).status).toBe(403);
    await marca('escala_em_montagem', 'todos', true);
    try {
      // lê a tela, então passa da permissão; o serviço pedido não é de cota, e a API diz isso
      expect((await exportar()).status).toBe(400);
    } finally {
      await marca('escala_em_montagem', 'todos', false);
    }
    expect((await exportar()).status).toBe(403);
  });

  // 6.202: as cotas das unidades de baixo pedem o nível na unidade de cima: a visão, que se dá unidade a unidade, não as abre, nem na tela nem na planilha
  it('as cotas das unidades de baixo não abrem pela visão, só pelo nível', async () => {
    const baixo = () => comum.pedir('GET', `/api/unidades/${da}/cotas/abaixo?mes=${proximo}`);
    const exportar = () => comum.pedir('POST', `/api/unidades/${da}/cotas/exportar`, { mes, forma: 'servico', servicoIds: [], abaixo: [{ unidadeId: outra, servicoIds: ['00000000-0000-4000-8000-000000000000'] }], colunas: ['SERVIÇO'] });
    await marca('escala_em_montagem', 'todos', true);
    try {
      expect((await baixo()).status).toBe(403);
      expect((await exportar()).status).toBe(403);
      // quem tem nível na unidade de cima lê (o gestor do grupamento, acima da DA)
      expect((await ler('gestorGb', `/api/unidades/${da}/cotas/abaixo?mes=${proximo}`)).status).toBe(200);
    } finally {
      await marca('escala_em_montagem', 'todos', false);
    }
  });

  it('quem só vê não grava: com a camada ligada para todos, todo pedido que não é leitura continua 403', async () => {
    await marca('escala_em_montagem', 'todos', true);
    try {
      const fora = rotasDaVarredura(hono, ids, outra).filter((r) => !(r.metodo === 'GET' && LEITURAS.includes(r.modelo)) && !(r.metodo === 'POST' && LEITURAS_POR_POST.includes(r.modelo)));
      const diferentes: string[] = [];
      for (const r of fora) {
        const resp = await comum.pedir(r.metodo, r.caminho, r.metodo === 'GET' || r.metodo === 'DELETE' ? undefined : {});
        if (resp.status !== 403) diferentes.push(`${r.metodo} ${r.caminho} → ${resp.status}`);
      }
      expect(diferentes).toEqual([]);
    } finally {
      await marca('escala_em_montagem', 'todos', false);
    }
  });
});

describe('/api/eu: as unidades só para consulta', () => {
  const eu = async (quem: Parameters<typeof ler>[0]) => (await (await ler(quem, '/api/eu')).json()) as { unidades: { sigla: string; id: string; nivel: number; tipo: string; caminho: string[] }[]; unidadesSoConsulta: { sigla: string; id: string; nivel: number; tipo: string; caminho: string[] }[] };
  const siglas = (l: { sigla: string }[]) => l.map((u) => u.sigla);

  it('o gestor do grupamento e o administrador têm a lista vazia (tudo já está nas unidades deles)', async () => {
    expect((await eu('gestorGb')).unidadesSoConsulta).toEqual([]);
    expect((await eu('admin')).unidadesSoConsulta).toEqual([]);
  });

  it('o auxiliar de uma seção e o militar comum, com a borda inicial: lista vazia', async () => {
    expect((await eu('escalante')).unidadesSoConsulta).toEqual([]);
    expect((await eu(comum)).unidadesSoConsulta).toEqual([]);
    expect((await eu(oficial)).unidadesSoConsulta).toEqual([]);
  });

  it('o oficial, com a marca ligada, tem a corporação inteira para consulta, na ordem da árvore; as unidades extintas não entram', async () => {
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção', mae_id: api.ids.gb, desde: '2020-01-01', ate: '2020-12-31' });
    await marca('escala_em_montagem', 'oficial', true);
    try {
      const r = await eu(oficial);
      const vigentes = (await api.banco.query<{ n: number }>('select count(*)::int as n from unidade where ate is null or ate >= $1::date', [hoje])).rows[0]!.n;
      expect(r.unidadesSoConsulta).toHaveLength(vigentes);
      expect(r.unidadesSoConsulta[0]).toMatchObject({ sigla: 'CBMPE', nivel: 0 });
      expect(r.unidadesSoConsulta.map((u) => u.id)).not.toContain(extinta);
      // o pai antes dos filhos
      const posicao = (s: string) => siglas(r.unidadesSoConsulta).indexOf(s);
      expect(posicao('DivOp')).toBeLessThan(posicao('1ª SB'));
    } finally {
      await marca('escala_em_montagem', 'oficial', false);
    }
  });
});
