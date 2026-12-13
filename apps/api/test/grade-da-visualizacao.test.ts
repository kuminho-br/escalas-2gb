import { somarMeses, type BlocoDaGrade, type GradeDoMes, type LinhaDaGrade, type PainelDoDiaVisto } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { entrarComo, montarApi, URL_BASE, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.159: a Grade geral só leitura na Visualização. Cenário fictício (D7): na 1ª SB, a escala Ordinário publicada, a JES em prévia e a Rascunho (sem linha de estado). ROCHA tem um serviço em
// cada uma (dias 3, 4 e 5); SOUSA tem, no dia 14, o Ordinário de dia e a JES de noite; LIMA está de férias de 10 a 12; ANTIGO foi lotado na 1ª SB no mês passado e agora é da 2ª SB, com
// serviço nas três escalas de lá (dias 6, 7 e 8): ele não está na Grade da 1ª SB no mês, e só aparece pela busca, com os serviços de lá. Duas contas sem nível de acesso: uma lotada na 1ª SB e uma lotada na 2ª SB, irmã dela.
let api: ApiDeTeste;
let outraSecao: string;
let ordinario: string;
let jes: string;
let rascunho: string;
let daA: Pessoa;
let daB: Pessoa;
const militar: Record<string, string> = {};
const servico: Record<string, { id: string; turnoA: string; turnoB: string }> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const anterior = atual;
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const secao = () => api.ids.secao;

let seq = 0;
async function criarMilitar(nome: string, desde = `${atual}-01`, ate: string | null = null, unidade?: string) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(6500 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade ?? secao(), jornada: 'pronto', desde, ate, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
async function conta(matricula: string, nome: string, lotacao: string): Promise<Pessoa> {
  const p = await entrarComo(api, { matricula, nome });
  await api.banco.query('update militar set de_teste = true where id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: lotacao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return p;
}
const alocar = (nome: string, escala: string, s: string, data: string, turno: 'turnoA' | 'turnoB' = 'turnoA', unidade?: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, ...(unidade ? { unidade_id: unidade } : {}), servico_id: servico[s]!.id, turno_id: servico[s]![turno], data, origem: 'manual' });
const grade = async (quem: Pessoa, unidade = secao()): Promise<GradeDoMes> => (await quem.pedir('GET', `/api/visualizacao/unidades/${unidade}/grade/${mes}`)).json();
const linhaDe = (g: GradeDoMes, nome: string): LinhaDaGrade => g.grupos.flatMap((x) => x.linhas).find((l) => l.militarId === militar[nome])!;
const diasDe = (l: LinhaDaGrade) => Object.fromEntries(Object.entries(l.dias).map(([d, bs]) => [d, bs.map((b) => ({ servico: b.servico.nome, previa: b.previa ?? false }))]));
const painel = async (quem: Pessoa, nome: string, data: string): Promise<PainelDoDiaVisto> => (await quem.pedir('GET', `/api/visualizacao/unidades/${secao()}/grade/${mes}/militares/${militar[nome]}/dias/${data}`)).json();

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  for (const [nome, tipo, cor, unidade] of [['Pronto', 'ordinario', '#2F8F5B', secao()], ['JES', 'pjes', '#6E56A8', secao()], ['Pronto B', 'ordinario', '#3C5F9C', outraSecao], ['JES B', 'pjes', '#8C4A7A', outraSecao]] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome: nome.replace(' B', ''), tipo, cor });
    servico[nome] = { id, turnoA: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }), turnoB: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '20:00', fim: '08:00' }) };
  }
  const escala = async (nome: string, s: string, unidade = secao()) => {
    const id = await inserir(api.banco, 'escala', { unidade_id: unidade, nome, titulo: nome, militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: id, servico_id: servico[s]!.id, ordem: 1 }, 'escala_id');
    return id;
  };
  ordinario = await escala('Ordinário', 'Pronto');
  jes = await escala('Escala JES', 'JES');
  rascunho = await escala('Rascunho', 'Pronto');
  await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'publicada', false), ($3, $2::date, 'previa', false)", [ordinario, `${mes}-01`, jes]);
  // as escalas da 2ª SB
  const ordinarioB = await escala('Ordinário da 2ª SB', 'Pronto B', outraSecao);
  const jesB = await escala('JES da 2ª SB', 'JES B', outraSecao);
  const rascunhoB = await escala('Rascunho da 2ª SB', 'Pronto B', outraSecao);
  await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'publicada', false), ($3, $2::date, 'previa', false)", [ordinarioB, `${mes}-01`, jesB]);
  for (const n of ['ROCHA', 'SOUSA', 'LIMA']) await criarMilitar(n);
  // o ANTIGO foi da 1ª SB até o fim do mês passado e agora é da 2ª SB: não está na Grade da 1ª SB no mês, e a busca o acha
  const fimDoAnterior = `${anterior}-${String(new Date(Date.UTC(Number(anterior.slice(0, 4)), Number(anterior.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`;
  await criarMilitar('ANTIGO', `${anterior}-01`, fimDoAnterior);
  await inserir(api.banco, 'rastreio', { militar_id: militar.ANTIGO, unidade_id: outraSecao, jornada: 'pronto', desde: `${mes}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  await alocar('ROCHA', ordinario, 'Pronto', dia(3));
  await alocar('ROCHA', jes, 'JES', dia(4));
  await alocar('ROCHA', rascunho, 'Pronto', dia(5));
  await alocar('SOUSA', ordinario, 'Pronto', dia(14));
  await alocar('SOUSA', jes, 'JES', dia(14), 'turnoB');
  await alocar('ANTIGO', ordinarioB, 'Pronto B', dia(6), 'turnoA', outraSecao);
  await alocar('ANTIGO', jesB, 'JES B', dia(7), 'turnoA', outraSecao);
  await alocar('ANTIGO', rascunhoB, 'Pronto B', dia(8), 'turnoA', outraSecao);
  // dois militares da 2ª SB escalados na 1ª SB, sem vínculo com ela: o FORA só no rascunho (dia 9) e o FORAP só na JES em prévia (dia 9). Estão na Grade da Confecção só por essas escalas
  await criarMilitar('FORA', `${atual}-01`, null, outraSecao);
  await criarMilitar('FORAP', `${atual}-01`, null, outraSecao);
  await alocar('FORA', rascunho, 'Pronto', dia(9));
  await alocar('FORAP', jes, 'JES', dia(9));
  const ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.LIMA, tipo_afastamento_id: ferias, inicio: dia(10), fim: dia(12) });
  daA = await conta('100971-1', 'DAPRIMEIRA', secao());
  daB = await conta('100972-2', 'DASEGUNDA', outraSecao);
});
afterAll(async () => {
  await api.fechar();
});

describe('a Grade da Visualização mostra só o que a conta vê', () => {
  it('a conta da unidade vê a publicada e a prévia (marcada); o rascunho nunca (Review Focus 1 e 2)', async () => {
    expect(diasDe(linhaDe(await grade(daA), 'ROCHA'))).toEqual({ [dia(3)]: [{ servico: 'Pronto', previa: false }], [dia(4)]: [{ servico: 'JES', previa: true }] });
  });

  it('a conta da unidade irmã vê só a publicada (Review Focus 1)', async () => {
    expect(diasDe(linhaDe(await grade(daB), 'ROCHA'))).toEqual({ [dia(3)]: [{ servico: 'Pronto', previa: false }] });
  });

  it('quem tem nível de acesso na unidade também não vê o rascunho aqui (Review Focus 2)', async () => {
    const g = (await (await api.pedir('escalante', 'GET', `/api/visualizacao/unidades/${secao()}/grade/${mes}`)).json()) as GradeDoMes;
    expect(Object.keys(linhaDe(g, 'ROCHA').dias)).not.toContain(dia(5));
  });

  it('quem só tem serviço escondido continua na Grade, com a linha vazia (Review Focus 3)', async () => {
    expect(linhaDe(await grade(daB), 'SOUSA')).toBeDefined();
    expect(Object.keys(linhaDe(await grade(daB), 'LIMA').dias)).toEqual([]);
  });

  it('o afastamento chega só como "Afastado": o tipo cadastrado não está em lugar nenhum da resposta (Review Focus 4)', async () => {
    const g = await grade(daA);
    expect(linhaDe(g, 'LIMA').afastamentos.map((a) => a.tipo)).toEqual(['Afastado']);
    expect(JSON.stringify(g)).not.toContain('Férias');
  });

  it('sem o que é da Confecção: sem saldo, sem choque, sem permuta, sem voluntariado nem a conta de PJES e diárias', async () => {
    const linhas = (await grade(daA)).grupos.flatMap((x) => x.linhas);
    expect(linhas.length).toBeGreaterThan(0);
    for (const l of linhas) {
      expect(l).not.toHaveProperty('saldos');
      expect(l).toMatchObject({ choques: [], paresDeChoque: [], horasPedidas: 0, horasTiradas: 0, pjes: 0, diarias: 0 });
      for (const b of Object.values(l.dias).flat() as BlocoDaGrade[]) expect(b.permuta).toBeNull();
    }
  });
});

describe('quem está na Grade só por ter sido escalado aqui (revisão final, achado 1)', () => {
  it('o escalado só no rascunho não aparece para ninguém, nem para quem tem nível de acesso', async () => {
    const escalante = (await (await api.pedir('escalante', 'GET', `/api/visualizacao/unidades/${secao()}/grade/${mes}`)).json()) as GradeDoMes;
    for (const g of [await grade(daA), await grade(daB), escalante]) expect(linhaDe(g, 'FORA')).toBeUndefined();
  });

  it('o escalado só na prévia aparece para a unidade, com a prévia marcada, e não para a irmã; grupo vazio não fica', async () => {
    expect(diasDe(linhaDe(await grade(daA), 'FORAP'))).toEqual({ [dia(9)]: [{ servico: 'JES', previa: true }] });
    const b = await grade(daB);
    expect(linhaDe(b, 'FORAP')).toBeUndefined();
    expect(b.grupos.every((g) => g.linhas.length > 0)).toBe(true);
    expect(JSON.stringify(b)).not.toContain('soPorEscala');
  });

  it('o painel não diz que ele foi escalado aqui: 404 para quem não vê nenhum desses serviços', async () => {
    expect((await daA.pedir('GET', `/api/visualizacao/unidades/${secao()}/grade/${mes}/militares/${militar.FORA}/dias/${dia(9)}`)).status).toBe(404);
    expect((await daB.pedir('GET', `/api/visualizacao/unidades/${secao()}/grade/${mes}/militares/${militar.FORAP}/dias/${dia(9)}`)).status).toBe(404);
    expect((await painel(daA, 'FORAP', dia(9))).servicos.map((s) => [s.servico.nome, s.previa])).toEqual([['JES', true]]);
  });
});

describe('a busca da Grade da Visualização', () => {
  const busca = async (quem: Pessoa): Promise<LinhaDaGrade[]> => (await quem.pedir('GET', `/api/visualizacao/unidades/${secao()}/grade/${mes}/busca?texto=ANTIGO`)).json();
  it('segue as mesmas regras, com os serviços de outra unidade: a prévia da 2ª SB só para quem é de lá, e o rascunho para ninguém', async () => {
    const a = (await busca(daA)).find((l) => l.militarId === militar.ANTIGO)!;
    expect(diasDe(a)).toEqual({ [dia(6)]: [{ servico: 'Pronto', previa: false }] });
    expect(a).toMatchObject({ choques: [], horasPedidas: 0 });
    const b = (await busca(daB)).find((l) => l.militarId === militar.ANTIGO)!;
    expect(diasDe(b)).toEqual({ [dia(6)]: [{ servico: 'Pronto', previa: false }], [dia(7)]: [{ servico: 'JES', previa: true }] });
  });

  it('a prévia de outra unidade não vem como "em rascunho" (revisão final, achado 2)', async () => {
    const b = (await busca(daB)).find((l) => l.militarId === militar.ANTIGO)!;
    const blocos = Object.values(b.dias).flat() as BlocoDaGrade[];
    expect(blocos.some((x) => x.deOutraUnidade)).toBe(true);
    expect(blocos.filter((x) => x.deOutraUnidade?.emRascunho)).toEqual([]);
  });
});

describe('o painel do dia da Visualização', () => {
  it('a conta da irmã, num dia com a publicada e a prévia, vê um serviço só; a da unidade vê os dois, a prévia marcada', async () => {
    const b = await painel(daB, 'SOUSA', dia(14));
    expect(b.servicos.map((s) => [s.escala, s.servico.nome, s.letra, s.previa])).toEqual([['Ordinário', 'Pronto', 'A', false]]);
    const a = await painel(daA, 'SOUSA', dia(14));
    expect(a.servicos.map((s) => [s.escala, s.servico.nome, s.letra, s.previa])).toEqual([['Ordinário', 'Pronto', 'A', false], ['Escala JES', 'JES', 'B', true]]);
    expect(a.militar).toMatchObject({ posto: 'SD', nomeGuerra: 'SOUSA', jornada: 'pronto' });
    expect(a).not.toHaveProperty('opcoes');
    expect(a.militar).not.toHaveProperty('voluntarioPjes');
  });

  it('o afastado vem com "afastado", sem o tipo (Review Focus 4); o rascunho não entra', async () => {
    const p = await painel(daA, 'LIMA', dia(11));
    expect(p.afastado).toBe(true);
    expect(JSON.stringify(p)).not.toContain('Férias');
    expect((await painel(daA, 'ROCHA', dia(5))).servicos).toEqual([]);
  });
});

describe('as rotas (Review Focus 5)', () => {
  it('a unidade que não existe ou o id inválido: 404 com a mensagem; o mês inválido: 400; sem sessão: 401', async () => {
    for (const u of ['00000000-0000-4000-8000-000000000000', 'nao-e-id']) {
      const r = await daA.pedir('GET', `/api/visualizacao/unidades/${u}/grade/${mes}`);
      expect(r.status).toBe(404);
      expect(((await r.json()) as { erro: string }).erro).toBe('Unidade não encontrada.');
      expect((await daA.pedir('GET', `/api/visualizacao/unidades/${u}/grade/${mes}/busca?texto=ANTIGO`)).status).toBe(404);
      expect((await daA.pedir('GET', `/api/visualizacao/unidades/${u}/grade/${mes}/militares/${militar.ROCHA}/dias/${dia(3)}`)).status).toBe(404);
    }
    expect((await daA.pedir('GET', `/api/visualizacao/unidades/${secao()}/grade/2026-13`)).status).toBe(400);
    expect((await api.app.request(`${URL_BASE}/api/visualizacao/unidades/${secao()}/grade/${mes}`, { headers: { Origin: URL_BASE } })).status).toBe(401);
  });
});
