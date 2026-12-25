import { quemTiraPeloNome, type Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.265: o serviço novo, sem a marca "Quem tira" na criação, a ganha pelo nome do fixo (a criação pela API e a importação); a marca que vier explícita vale. Cenário fictício (D7).
let api: ApiDeTeste;
const secao = () => `/api/unidades/${api.ids.secao}`;
const marca = async (nome: string) => (await api.banco.query<{ quem_tira: string }>('select quem_tira from servico where unidade_id = $1 and nome = $2', [api.ids.secao, nome])).rows[0]!.quem_tira;

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('a marca de partida pelo nome', () => {
  it('quemTiraPeloNome: Pronto é do Pronto; Saldo e Expediente, do Adm; os demais, das duas (sem diferenciar caixa nem espaços)', () => {
    expect(quemTiraPeloNome('Pronto')).toBe('pronto');
    expect(quemTiraPeloNome('  PRONTO ')).toBe('pronto');
    expect(quemTiraPeloNome('saldo')).toBe('adm');
    expect(quemTiraPeloNome('Expediente')).toBe('adm');
    expect(quemTiraPeloNome('JES')).toBe('ambas');
    expect(quemTiraPeloNome('Pronto Reforçado')).toBe('ambas');
  });
});

describe('a criação pela API', () => {
  const criar = async (nome: string, extra: Record<string, unknown> = {}, tipo = 'ordinario') => {
    const r = await api.pedir('admin', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });
    expect(r.status).toBe(201);
    return (await r.json()) as Servico;
  };

  it('sem a marca, o Pronto nasce "do Pronto", o Saldo e o Expediente "do Adm", e os demais "das duas"', async () => {
    expect((await criar('Pronto')).quemTira).toBe('pronto');
    expect((await criar('Saldo')).quemTira).toBe('adm');
    expect((await criar('Expediente')).quemTira).toBe('adm');
    expect((await criar('JES', {}, 'pjes')).quemTira).toBe('ambas');
    expect((await criar('Plantão fictício')).quemTira).toBe('ambas');
  });

  it('a marca explícita vale, mesmo com nome de fixo', async () => {
    // o nome é único na linha (6.306): o Pronto da 1ª SB (criado acima) fecha o do GB; a explícita vai para uma seção irmã
    const terceira = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '3ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const outra = await api.pedir('admin', 'POST', `/api/unidades/${terceira}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', quemTira: 'ambas' });
    expect(outra.status).toBe(201);
    expect(((await outra.json()) as Servico).quemTira).toBe('ambas');
  });
});

describe('a importação da planilha', () => {
  const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
  const CAB_E = ['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS'];
  const CAB_V = ['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO'];

  it('os serviços novos da planilha nascem com a marca pelo nome do fixo', async () => {
    const outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const arquivo = await planilha({
      TURNOS: [CAB_T, ['Pronto', 'A', '08:00', '20:00', 12, 'Ordinário', ''], ['Saldo', 'A', '08:00', '20:00', 12, 'Ordinário', ''], ['Expediente', 'Único', '08:00', '16:00', 8, 'Ordinário', ''], ['Reforço fictício', 'A', '08:00', '20:00', 12, 'Ordinário', '']],
      ESCALAS: [CAB_E],
      'GUARNIÇÕES POR ESCALA': [CAB_V],
    });
    const r = await api.pedir('admin', 'POST', `/api/unidades/${outraSecao}/importacao/servicos-escalas?confirmar=1`, formulario(arquivo));
    expect(r.status).toBe(200);
    const doBanco = async (nome: string) => (await api.banco.query<{ quem_tira: string }>('select quem_tira from servico where unidade_id = $1 and nome = $2', [outraSecao, nome])).rows[0]!.quem_tira;
    expect(await doBanco('Pronto')).toBe('pronto');
    expect(await doBanco('Saldo')).toBe('adm');
    expect(await doBanco('Expediente')).toBe('adm');
    expect(await doBanco('Reforço fictício')).toBe('ambas');
    expect(await marca('Pronto')).toBe('pronto');
  });
});
