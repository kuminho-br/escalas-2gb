import { somarMeses } from 'contratos';
import type { AssuntoDaConfiguracao } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { criarRegistrosAlheios } from './registros-alheios.ts';

// 6.98.2, Tarefa 3: com o 2º GB travando um assunto, gravar nele na 1ª SB responde 409 "Travado por 2º GB."; no 2º GB, que travou, grava como sempre; o administrador nunca é travado.
// Os registros da 1ª SB vêm de `criarRegistrosAlheios` (um de cada tipo). O corpo vai vazio: a trava responde antes de se ler o corpo. Dados fictícios (D7).
let api: ApiDeTeste;
let ids: Record<string, string>;
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
type Rota = { metodo: string; caminho: (s: string) => string; corpo?: unknown };
const rotasDe = (): Record<AssuntoDaConfiguracao, Rota[]> => ({
  servicos: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/servicos` },
    { metodo: 'PATCH', caminho: () => `/api/servicos/${ids.servicos}` },
    { metodo: 'POST', caminho: () => `/api/servicos/${ids.servicos}/situacao` },
    { metodo: 'POST', caminho: () => `/api/servicos/${ids.servicos}/turnos` },
    { metodo: 'PATCH', caminho: () => `/api/turnos/${ids.turnos}` },
    { metodo: 'DELETE', caminho: () => `/api/turnos/${ids.turnos}` },
    // 6.264.1: as equivalências do ESE respeitam a mesma trava do cadastro
    { metodo: 'PUT', caminho: () => `/api/servicos/${ids.servicos}/ese` },
    { metodo: 'PUT', caminho: () => `/api/turnos/${ids.turnos}/ese` },
  ],
  guarnicoes: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/guarnicoes` },
    { metodo: 'PATCH', caminho: () => `/api/guarnicoes/${ids.guarnicoes}` },
    { metodo: 'POST', caminho: () => `/api/guarnicoes/${ids.guarnicoes}/situacao` },
    { metodo: 'PUT', caminho: () => `/api/guarnicoes/${ids.guarnicoes}/versoes/${mes}` },
  ],
  funcoes: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/funcoes` },
    { metodo: 'PATCH', caminho: () => `/api/funcoes/${ids.funcoes}` },
  ],
  equipes: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/equipes` },
    { metodo: 'PATCH', caminho: () => `/api/equipes/${ids.equipes}` },
    { metodo: 'DELETE', caminho: () => `/api/equipes/${ids.equipes}` },
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/equipes/${ids.equipes}/desligar` },
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/equipes/${ids.equipes}/religar` },
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/parametros`, corpo: { chave: 'CICLO_DO_PRONTO_EQUIPES', valor: '5', vigencia: mes } },
  ],
  regras: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/parametros`, corpo: { chave: 'CARGA_MENSAL_HORAS', valor: '150', vigencia: mes } },
    // 6.284: a função do adjunto de dia mora nas Configurações da escala, sob a trava de Regras (antes era do cronograma das Instruções)
    { metodo: 'PUT', caminho: (s) => `/api/unidades/${s}/funcao-do-adjunto`, corpo: { funcaoAdjuntoId: null } },
  ],
  ajuda: [
    { metodo: 'PUT', caminho: (s) => `/api/unidades/${s}/ajuda/grade` },
    { metodo: 'DELETE', caminho: (s) => `/api/unidades/${s}/ajuda/grade` },
  ],
  endereco: [
    { metodo: 'PUT', caminho: (s) => `/api/unidades/${s}/endereco` },
    { metodo: 'DELETE', caminho: (s) => `/api/unidades/${s}/endereco` },
  ],
  escalas: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/escalas` },
    { metodo: 'PATCH', caminho: () => `/api/escalas/${ids.escalas}` },
    { metodo: 'POST', caminho: () => `/api/escalas/${ids.escalas}/situacao` },
    { metodo: 'PUT', caminho: () => `/api/escalas/${ids.escalas}/servicos` },
    { metodo: 'PUT', caminho: () => `/api/escalas/${ids.escalas}/vinculos/${mes}` },
    // 6.268.1: o bloco "No ESE" da unidade na guarnição é uma marca da escala da unidade: a trava é a do assunto "escalas"
    { metodo: 'PUT', caminho: () => `/api/guarnicoes/${ids.guarnicoes}/ese/normal` },
    { metodo: 'PUT', caminho: () => `/api/guarnicoes/${ids.guarnicoes}/ese/acumulada/funcoes` },
  ],
  feriados: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/feriados` },
    { metodo: 'PATCH', caminho: () => `/api/feriados/${ids.feriados}` },
    { metodo: 'DELETE', caminho: () => `/api/feriados/${ids.feriados}` },
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/feriados/copiar-fixos` },
  ],
  cotas: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/cotas` },
    { metodo: 'PATCH', caminho: () => `/api/cotas/${ids.cotas}` },
    { metodo: 'PUT', caminho: () => `/api/cotas/${ids.cotas}/dias` },
    { metodo: 'DELETE', caminho: () => `/api/cotas/${ids.cotas}` },
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/cotas/copiar` },
  ],
  voluntariado: [
    { metodo: 'PATCH', caminho: () => `/api/escalas/${ids.escalas}/blocos-do-voluntariado` },
    { metodo: 'PATCH', caminho: (s) => `/api/unidades/${s}/escalas/${ids.escalas}/blocos-do-voluntariado` },
  ],
  cronograma: [
    { metodo: 'POST', caminho: (s) => `/api/unidades/${s}/instrucoes` },
    { metodo: 'PATCH', caminho: () => `/api/instrucoes/${ids.instrucoes}` },
    { metodo: 'DELETE', caminho: () => `/api/instrucoes/${ids.instrucoes}` },
    { metodo: 'POST', caminho: () => `/api/instrucoes/${ids.instrucoes}/materiais` },
    { metodo: 'DELETE', caminho: () => `/api/materiais/${ids.materiais}` },
  ],
});
const travar = async (assunto: string, unidade = api.ids.gb) => expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${unidade}/travas`, { assunto })).status).toBe(201);
const tirar = async (assunto: string, unidade = api.ids.gb) => expect((await api.pedir('admin', 'DELETE', `/api/unidades/${unidade}/travas/${assunto}`)).status).toBe(200);
const chamar = (quem: 'gestorGb' | 'admin', r: Rota, unidade: string) => api.pedir(quem, r.metodo, r.caminho(unidade), r.corpo ?? (r.metodo === 'GET' || r.metodo === 'DELETE' ? undefined : {}));
const travado = async (resp: Response) => ((await resp.clone().json().catch(() => ({}))) as { erro?: string }).erro ?? '';

beforeAll(async () => {
  api = await montarApi();
  ids = await criarRegistrosAlheios(api, api.ids.secao);
});
afterAll(async () => {
  await api.fechar();
});

const ASSUNTOS = Object.keys(rotasDe()) as AssuntoDaConfiguracao[];

describe('as rotas que gravam um assunto recusam a trava de cima', () => {
  it.each(ASSUNTOS)('%s: com o 2º GB travando, cada rota responde 409 "Travado por 2º GB." na 1ª SB e grava como sempre no 2º GB', async (assunto) => {
    await travar(assunto);
    try {
      for (const r of rotasDe()[assunto]) {
        const embaixo = await chamar('gestorGb', r, api.ids.secao);
        expect([embaixo.status, await travado(embaixo)], `${r.metodo} ${r.caminho(api.ids.secao)}`).toEqual([409, 'Travado por 2º GB.']);
      }
      // a unidade que travou segue editando o que travou: as rotas de unidade (as de registro são da 1ª SB) não respondem a trava
      for (const r of rotasDe()[assunto].filter((x) => x.caminho('U').includes('/unidades/U'))) {
        expect(await travado(await chamar('gestorGb', r, api.ids.gb)), `${r.metodo} ${r.caminho(api.ids.gb)}`).not.toMatch(/Travado por/);
      }
    } finally {
      await tirar(assunto);
    }
  });

  it('o administrador grava mesmo travado', async () => {
    await travar('servicos');
    try {
      const r = await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/servicos`, { nome: 'Do administrador', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
      expect(r.status).toBe(201);
    } finally {
      await tirar('servicos');
    }
  });

  it('a trava de Regras não alcança o ciclo do Pronto, e a de Equipes não alcança as outras regras', async () => {
    const ciclo = rotasDe().equipes.find((r) => r.corpo)!;
    const regra = rotasDe().regras[0]!;
    await travar('regras');
    try {
      expect(await travado(await chamar('gestorGb', ciclo, api.ids.secao))).not.toMatch(/Travado por/);
      expect(await travado(await chamar('gestorGb', regra, api.ids.secao))).toBe('Travado por 2º GB.');
    } finally {
      await tirar('regras');
    }
    await travar('equipes');
    try {
      expect(await travado(await chamar('gestorGb', ciclo, api.ids.secao))).toBe('Travado por 2º GB.');
      expect(await travado(await chamar('gestorGb', regra, api.ids.secao))).not.toMatch(/Travado por/);
    } finally {
      await tirar('equipes');
    }
  });

  it('a trava não alcança o que é do mês: a Grade, a escala lançada e o voluntariado seguem', async () => {
    for (const a of ASSUNTOS) await travar(a);
    try {
      const doMes: [string, string, unknown][] = [
        ['POST', `/api/escalas/${ids.escalas}/alocacoes`, {}],
        ['POST', `/api/escalas/${ids.escalas}/mes/${mes}/pre-escala`, {}],
        ['PUT', `/api/escalas/${ids.escalas}/ordem/${mes}`, {}],
        ['PATCH', `/api/militares/${ids.militares}/voluntariado/${mes}`, {}],
      ];
      for (const [metodo, caminho, corpo] of doMes) expect(await travado(await api.pedir('gestorGb', metodo, caminho, corpo)), `${metodo} ${caminho}`).not.toMatch(/Travado por/);
    } finally {
      for (const a of ASSUNTOS) await tirar(a);
    }
  });

  // a importação por planilha grava os mesmos cadastros: a trava do assunto a recusa também (revisão final)
  it.each([
    ['servicos-escalas', 'servicos'], ['servicos-escalas', 'escalas'], ['guarnicoes', 'guarnicoes'], ['guarnicoes', 'funcoes'],
    ['configuracoes', 'regras'], ['feriados', 'feriados'], ['cotas', 'cotas'],
  ])('a importação %s é recusada com %s travado, e segue livre com outro assunto travado', async (cadastro, assunto) => {
    const importar = () => api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/importacao/${cadastro}`, {});
    await travar(assunto);
    try {
      const r = await importar();
      expect([r.status, await travado(r)]).toEqual([409, 'Travado por 2º GB.']);
    } finally {
      await tirar(assunto);
    }
    const livre = await importar();
    expect(await travado(livre)).not.toMatch(/Travado por/);
  });

  it('a importação do Pecúlio não tem trava de configuração', async () => {
    for (const a of ASSUNTOS) await travar(a);
    try {
      expect(await travado(await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/importacao/peculio`, {}))).not.toMatch(/Travado por/);
    } finally {
      for (const a of ASSUNTOS) await tirar(a);
    }
  });
});
