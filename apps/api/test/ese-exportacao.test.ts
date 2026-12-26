import type { ConferenciaDoEse, ExportacaoDoEse, ItemDoEse, ItemDoHistoricoDoEse, LinhaDoEse } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import type { Banco } from '../src/banco/banco.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.264.2: a exportação da escala para o ESE: a conferência, a diferença contra a última exportação e o histórico. Cenário fictício (D7): CBMPE › 2º GB › 1ª SB; militares de teste (`de_teste`).
let api: ApiDeTeste;
let sd: string;
let funcaoMotorista: string;
let funcaoCombatente: string;
let funcaoChefe: string;
let servicoPronto: string;
let turnoPronto: string;
let guarnicao: string;
let ome: ItemDoEse;
let pontoBase: ItemDoEse;
let consultasFeitas: string[] = [];
let leitor: Pessoa;
const mes = somarDias(hojeRecife(), 40).slice(0, 7);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
/** um dia só: de = até */
const um = (n: number) => ({ de: dia(n), ate: dia(n) });
const de_ate = (a: number, b: number) => ({ de: dia(a), ate: dia(b) });
let matriculaSeguinte = 107300;
const raiz = () => `/api/escalas`;

const itens = async (): Promise<ItemDoEse[]> => (await api.pedir('admin', 'GET', '/api/ese/itens')).json();
const item = async (tipo: string, nome: string, pai?: string) => (await itens()).find((i) => i.tipo === tipo && i.nome === nome && (pai === undefined || i.paiId === pai))!;
const funcaoDoEse = async (nome: string) => {
  const grupo = await item('grupo', 'INCÊNDIO');
  const lanc = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', grupo.id);
  return item('funcao', nome, lanc.id);
};
const marcar = (caminho: string, corpo: unknown) => api.pedir('admin', 'PUT', caminho, corpo);

async function novoMilitar(nome: string): Promise<{ id: string; matricula: string }> {
  const n = ++matriculaSeguinte;
  const matricula = `${n}-${n % 10}`;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: `${mes}-01` });
  return { id, matricula };
}

/** Uma escala nova da seção com o serviço, em prévia (ou rascunho), e as alocações pedidas. */
async function novaEscala(nome: string, estado: 'previa' | 'rascunho' = 'previa'): Promise<string> {
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome });
  expect(r.status).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [id, servicoPronto]);
  if (estado === 'previa') expect((await api.pedir('escalante', 'POST', `/api/escalas/${id}/mes/${mes}/previa`)).status).toBe(200);
  return id;
}
async function alocar(escala: string, militar: { id: string }, d: number, extra: Record<string, unknown> = {}): Promise<string> {
  return inserir(api.banco, 'alocacao', { militar_id: militar.id, escala_id: escala, unidade_id: api.ids.secao, servico_id: servicoPronto, turno_id: turnoPronto, data: dia(d), guarnicao_id: guarnicao, funcao_id: funcaoMotorista, origem: 'manual', ...extra });
}
type Recorte = { de: string; ate: string } | null;
/** `recorte`: "Alguns dias" (6.302: de... até); sem ele, o mês inteiro. */
const conferencia = async (escala: string, tipo: string, quem: 'escalante' | 'admin' | 'semPapel' = 'escalante', recorte: Recorte = null) =>
  api.pedir(quem, 'GET', `${raiz()}/${escala}/mes/${mes}/ese/conferencia?tipo=${tipo}${recorte ? `&de=${recorte.de}&ate=${recorte.ate}` : ''}`);
const exportar = (escala: string, tipo: string, quem: 'escalante' | 'admin' | 'semPapel' = 'escalante', recorte: Recorte = null) =>
  api.pedir(quem, 'POST', `${raiz()}/${escala}/mes/${mes}/ese/exportacoes`, { tipo, de: recorte?.de ?? null, ate: recorte?.ate ?? null });
const historico = async (escala: string): Promise<ItemDoHistoricoDoEse[]> => (await api.pedir('escalante', 'GET', `${raiz()}/${escala}/mes/${mes}/ese/exportacoes`)).json();
const chave = (l: LinhaDoEse) => `${l.matricula} ${l.funcao}`;

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => {
    // conta as consultas de cada pedido: a leitura das alocações não pode ser uma por alocação (o tráfego do banco importa)
    const contando: Banco = { ...banco, query: ((sql: string, params?: unknown[]) => { consultasFeitas.push(sql); return banco.query(sql, params); }) as Banco['query'], transacao: (fn) => banco.transacao((tx) => fn({ ...tx, query: ((sql: string, params?: unknown[]) => { consultasFeitas.push(sql); return tx.query(sql, params); }) as typeof tx.query })) };
    return criarApp({ banco: contando, auth, limiteDeBuscas: Infinity });
  });
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  funcaoMotorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Motorista' });
  funcaoCombatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  funcaoChefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  servicoPronto = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto de teste', tipo: 'ordinario', cor: '#2F8F5B' });
  turnoPronto = await inserir(api.banco, 'turno', { servico_id: servicoPronto, letra: 'A', inicio: '08:00', fim: '20:00' });
  const composicao = [funcaoMotorista, funcaoCombatente, funcaoChefe].map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 3, cnhExigida: null }));
  guarnicao = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'Auto Bomba teste', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } })).json()) as { id: string }).id;

  // as equivalências: tudo marcado, menos o que cada teste tira de propósito
  ome = await item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS');
  pontoBase = await item('ponto_base', '1ªSB / CARUARU');
  expect((await marcar(`/api/unidades/${api.ids.gb}/ese`, { omeId: ome.id })).status).toBe(200);
  expect((await marcar(`/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: pontoBase.id })).status).toBe(200);
  expect((await marcar(`/api/servicos/${servicoPronto}/ese`, { itemId: (await item('categoria', 'PRONTO')).id })).status).toBe(200);
  expect((await marcar(`/api/turnos/${turnoPronto}/ese`, { itemId: (await item('turno', '1º TURNO - 08:00 às 20:00')).id })).status).toBe(200);
  const ut = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', (await item('grupo', 'INCÊNDIO')).id);
  expect((await marcar(`/api/guarnicoes/${guarnicao}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: ut.id })).status).toBe(200);
  const marcas = [[funcaoMotorista, 'MOTORISTA'], [funcaoCombatente, 'COMBATENTE'], [funcaoChefe, 'CHEFE DE 1ª LINHA']] as const;
  const doEse = await Promise.all(marcas.map(async ([funcaoId, nome]) => ({ funcaoId, eseFuncaoId: (await funcaoDoEse(nome)).id })));
  expect((await marcar(`/api/guarnicoes/${guarnicao}/ese/normal/funcoes?unidade=${api.ids.secao}`, { itens: doEse.map((d) => ({ ...d, acumuladas: [] })) })).status).toBe(200);
  leitor = await entrarComo(api, { matricula: '107399-9', nome: 'LEITORESE' });
});
afterAll(async () => {
  await api.fechar();
});

describe('o rascunho não exporta', () => {
  it('a conferência e o POST dão 409 com a frase', async () => {
    const e = await novaEscala('Rascunho do ESE', 'rascunho');
    const c = await conferencia(e, 'completa');
    expect(c.status).toBe(409);
    expect((await c.json()).erro).toBe('Lance a prévia antes de exportar para o ESE.');
    const p = await exportar(e, 'completa');
    expect(p.status).toBe(409);
    expect((await p.json()).erro).toBe('Lance a prévia antes de exportar para o ESE.');
    expect(await historico(e)).toEqual([]);
  });
});

describe('a exportação completa', () => {
  it('uma linha por alocação, com a matrícula sem o hífen e os textos do catálogo', async () => {
    const e = await novaEscala('Completa do ESE');
    const a = await novoMilitar('ANA');
    const b = await novoMilitar('BIA');
    await alocar(e, a, 5);
    await alocar(e, b, 5, { funcao_id: funcaoCombatente });
    const c: ConferenciaDoEse = await (await conferencia(e, 'completa')).json();
    expect(c).toMatchObject({ tipo: 'completa', incluir: 2, blocos: 1, tirar: 0, deFora: [], faltando: [], anterior: null, avisoDaCompleta: null });
    const r = await exportar(e, 'completa');
    expect(r.status).toBe(201);
    const x: ExportacaoDoEse = await r.json();
    expect(x.incluir).toEqual([
      { dia: dia(5), ome: '2º GB - 2º GRUPAMENTO DE BOMBEIROS', pontoBase: '1ªSB / CARUARU', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'COMBATENTE', matricula: b.matricula.replace('-', '') },
      { dia: dia(5), ome: '2º GB - 2º GRUPAMENTO DE BOMBEIROS', pontoBase: '1ªSB / CARUARU', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: a.matricula.replace('-', '') },
    ]);
    expect(x.tirar).toEqual([]);
    expect(x.script).toContain('BLOCOS');
    expect(x.script).toContain(a.matricula.replace('-', ''));
    const h = await historico(e);
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ id: x.id, tipo: 'completa', estadoDaEscala: 'previa', incluir: 2, tirar: 0 });
    expect(h[0]!.por).toMatch(/ESCALANTE/);
  });

  it('a completa depois de outra avisa que o ESE já recebeu a escala, e deixa gerar', async () => {
    const e = await novaEscala('Completa duas vezes');
    await alocar(e, await novoMilitar('CLO'), 6);
    expect((await exportar(e, 'completa')).status).toBe(201);
    const c: ConferenciaDoEse = await (await conferencia(e, 'completa')).json();
    expect(c.avisoDaCompleta).toMatch(/O ESE já recebeu esta escala em \d\d\/\d\d\/\d{4}\. A completa lança tudo de novo e pode repetir militares no ESE: prefira Só a diferença\./);
    expect(c.anterior).toMatchObject({ tipo: 'completa' });
    expect((await exportar(e, 'completa')).status).toBe(201);
  });
});

describe('o que fica de fora, e por quê', () => {
  it('cada motivo é contado, o que falta marcar aparece com o caminho, e a função "só no Editar" não é cobrada', async () => {
    const e = await novaEscala('Motivos do ESE');
    const semCat = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sem categoria', tipo: 'ordinario', cor: '#2F8F5B' });
    const turnoSemCat = await inserir(api.banco, 'turno', { servico_id: semCat, letra: 'A', inicio: '08:00', fim: '20:00' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 2)', [e, semCat]);
    const semTurno = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sem turno do ESE', tipo: 'ordinario', cor: '#2F8F5B' });
    const turnoSemEse = await inserir(api.banco, 'turno', { servico_id: semTurno, letra: 'A', inicio: '08:00', fim: '20:00' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 3)', [e, semTurno]);
    await marcar(`/api/servicos/${semTurno}/ese`, { itemId: (await item('categoria', 'SALDO')).id });
    const semLanc = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'Sem lançamento', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcaoMotorista, minimo: 1, maximo: 1, cnhExigida: null }] } })).json()) as { id: string }).id;

    const semMarca = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'Sem função marcada', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcaoMotorista, minimo: 1, maximo: 1, cnhExigida: null }] } })).json()) as { id: string }).id;
    await marcar(`/api/guarnicoes/${semMarca}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: (await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', (await item('grupo', 'INCÊNDIO')).id)).id });
    const m = await Promise.all(['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'].map((n) => novoMilitar(n)));
    await alocar(e, m[0]!, 7); // vai
    await alocar(e, m[1]!, 7, { servico_id: semCat, turno_id: turnoSemCat, guarnicao_id: null, funcao_id: null }); // categoria
    await alocar(e, m[2]!, 7, { servico_id: semTurno, turno_id: turnoSemEse, guarnicao_id: null, funcao_id: null }); // turno
    await alocar(e, m[3]!, 8, { guarnicao_id: null, funcao_id: null }); // sem guarnição
    await alocar(e, m[4]!, 8, { guarnicao_id: semLanc, funcao_id: funcaoMotorista }); // guarnição sem lançamento
    await alocar(e, m[5]!, 9, { guarnicao_id: semMarca, funcao_id: funcaoMotorista }); // função sem marca na guarnição
    const soEditar = await alocar(e, m[6]!, 9, { funcao_id: funcaoChefe }); // função só no Editar
    // o acúmulo da primeira alocação (6.268.2: o acúmulo não fica mais de fora; o militar vai na vaga principal, e a combinação sem marca vai para "Falta marcar")
    const primeira = (await api.banco.query<{ id: string }>('select id from alocacao where escala_id = $1 and militar_id = $2', [e, m[0]!.id])).rows[0]!.id;
    await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [primeira, guarnicao, funcaoChefe]);
    expect(soEditar).toBeTruthy();

    const c: ConferenciaDoEse = await (await conferencia(e, 'completa')).json();
    expect(c.incluir).toBe(1);
    const fora = Object.fromEntries(c.deFora.map((f) => [f.motivo, f.quantidade]));
    expect(fora).toEqual({ categoria: 1, turno: 1, sem_guarnicao: 1, guarnicao: 1, funcao: 1, so_no_editar: 1 });
    expect(c.faltando.some((f) => f.cadastro === 'combinacao' && f.texto === 'Auto Bomba teste: a combinação Motorista + Chefe no bloco Normal (vai como Motorista enquanto não marcar).')).toBe(true);
    const nomes = c.faltando.map((f) => `${f.cadastro}|${f.campo}|${f.onde}`);
    expect(nomes).toContain(`servico|Categoria (ESE)|/servicos/${semCat}`);
    expect(nomes).toContain(`turno|Turno (ESE)|/servicos/${semTurno}`);
    expect(nomes).toContain(`guarnicao|Lançamento (No ESE)|/guarnicoes/${semLanc}`);
    expect(c.faltando.some((f) => f.cadastro === 'funcao' && f.onde === `/guarnicoes/${semMarca}`)).toBe(true);
    // a função "só no Editar" fica de fora de propósito: não aparece como falta
    expect(c.faltando.some((f) => f.nome.includes('Chefe'))).toBe(false);
  });

  it('sem Ponto-base na unidade, nada vai e a conferência diz onde marcar', async () => {
    const e = await novaEscala('Sem ponto-base');
    await alocar(e, await novoMilitar('PB1'), 10);
    await marcar(`/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: null });
    try {
      const c: ConferenciaDoEse = await (await conferencia(e, 'completa')).json();
      expect(c.incluir).toBe(0);
      expect(c.deFora).toEqual([{ motivo: 'ponto_base', quantidade: 1 }]);
      expect(c.faltando).toContainEqual({ cadastro: 'unidade', id: api.ids.secao, nome: '1ª SB', campo: 'Ponto-base (ESE)', onde: '/estrutura' });
      const r = await exportar(e, 'completa');
      expect(r.status).toBe(409);
      expect((await r.json()).erro).toBe('Nenhuma linha da escala vai ao ESE. Veja o que falta marcar.');
      expect(await historico(e)).toEqual([]);
    } finally {
      await marcar(`/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: pontoBase.id });
    }
  });

  it('a OME vem da unidade de cima mais próxima que tiver uma; a da própria seção vale mais que a do 2º GB; sem nenhuma, a alocação fica de fora', async () => {
    const e = await novaEscala('OME de cima');
    await alocar(e, await novoMilitar('OM1'), 11);
    const doGb: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    expect(doGb.incluir[0]!.ome).toBe('2º GB - 2º GRUPAMENTO DE BOMBEIROS');
    // a OME também na própria seção: vale a dela
    const outraOme = await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'ome', nome: 'OME DA SEÇÃO' });
    const idOutra = ((await outraOme.json()) as ItemDoEse).id;
    await marcar(`/api/unidades/${api.ids.secao}/ese`, { omeId: idOutra });
    const dela: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    expect(dela.incluir[0]!.ome).toBe('OME DA SEÇÃO');
    // sem nenhuma, nada vai e a conferência pede a OME da unidade
    await marcar(`/api/unidades/${api.ids.secao}/ese`, { omeId: null });
    await marcar(`/api/unidades/${api.ids.gb}/ese`, { omeId: null });
    try {
      const c: ConferenciaDoEse = await (await conferencia(e, 'completa')).json();
      expect(c.incluir).toBe(0);
      expect(c.deFora).toEqual([{ motivo: 'ome', quantidade: 1 }]);
      expect(c.faltando).toContainEqual(expect.objectContaining({ cadastro: 'unidade', campo: 'OME (ESE)' }));
    } finally {
      await marcar(`/api/unidades/${api.ids.gb}/ese`, { omeId: ome.id });
    }
  });
});

describe('a diferença', () => {
  it('tire um militar e escale outro: 1 a incluir e 1 a tirar; sem mudar nada, 409 "Nada mudou"', async () => {
    const e = await novaEscala('Diferença do ESE');
    const a = await novoMilitar('DA');
    const b = await novoMilitar('DB');
    const c = await novoMilitar('DC');
    await alocar(e, a, 12);
    await alocar(e, b, 12, { funcao_id: funcaoCombatente });
    expect((await exportar(e, 'completa')).status).toBe(201);
    await api.banco.query('delete from alocacao where escala_id = $1 and militar_id = $2', [e, a.id]);
    await alocar(e, c, 12);
    const conf: ConferenciaDoEse = await (await conferencia(e, 'diferenca')).json();
    expect(conf).toMatchObject({ tipo: 'diferenca', incluir: 1, tirar: 1 });
    const r: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json();
    expect(r.incluir.map(chave)).toEqual([`${c.matricula.replace('-', '')} MOTORISTA`]);
    expect(r.tirar.map(chave)).toEqual([`${a.matricula.replace('-', '')} MOTORISTA`]);
    // o script só leva as linhas a incluir; as a tirar são do escalante
    expect(r.script).toContain(c.matricula.replace('-', ''));
    expect(r.script).not.toContain(a.matricula.replace('-', ''));
    const de = await exportar(e, 'diferenca');
    expect(de.status).toBe(409);
    expect((await de.json()).erro).toBe('Nada mudou desde a última exportação.');
    expect(await historico(e)).toHaveLength(2);
  });

  it('a cadeia: completa → diferença → diferença compara com o esperado depois das duas; a nova completa recomeça do zero', async () => {
    const e = await novaEscala('Cadeia do ESE');
    const [a, b, c, d] = await Promise.all(['CA', 'CB', 'CC', 'CD'].map((n) => novoMilitar(n)));
    await alocar(e, a!, 13);
    await alocar(e, b!, 13, { funcao_id: funcaoCombatente });
    expect((await exportar(e, 'completa')).status).toBe(201); // ESE: a, b
    await alocar(e, c!, 13, { funcao_id: funcaoChefe, servico_id: servicoPronto });
    // o chefe é "só no Editar": não vai. Escala outro na função de combatente
    await api.banco.query('delete from alocacao where escala_id = $1 and militar_id = $2', [e, c!.id]);
    await alocar(e, c!, 14);
    expect((await exportar(e, 'diferenca')).status).toBe(201); // ESE: a, b, c
    await api.banco.query('delete from alocacao where escala_id = $1 and militar_id = $2', [e, a!.id]);
    const terceira: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json(); // sai a
    expect(terceira.incluir).toEqual([]);
    expect(terceira.tirar.map((l) => l.matricula)).toEqual([a!.matricula.replace('-', '')]);
    // a nova completa traz tudo o que a escala tem agora (b, c), e a diferença seguinte parte dela
    await alocar(e, d!, 15);
    const completa: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    expect(completa.incluir.map((l) => l.matricula).sort()).toEqual([b!, c!, d!].map((m) => m.matricula.replace('-', '')).sort());
    expect((await exportar(e, 'diferenca')).status).toBe(409);
    await api.banco.query('delete from alocacao where escala_id = $1 and militar_id = $2', [e, d!.id]);
    const ultima: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json();
    expect(ultima.tirar.map((l) => l.matricula)).toEqual([d!.matricula.replace('-', '')]);
    expect((await historico(e)).map((h) => h.tipo)).toEqual(['diferenca', 'completa', 'diferenca', 'diferenca', 'completa']);
  });

  it('a linha gravada guarda o texto do catálogo: renomear o item depois não muda a linha antiga; a próxima diferença tira o nome velho e inclui o novo', async () => {
    const e = await novaEscala('Renomeia o catálogo');
    const a = await novoMilitar('RA');
    await alocar(e, a, 16);
    const primeira: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    const motorista = await funcaoDoEse('MOTORISTA');
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${motorista.id}`, { nome: 'MOTORISTA RENOMEADO' })).status).toBe(200);
    try {
      const antiga: ExportacaoDoEse = await (await api.pedir('escalante', 'GET', `/api/ese/exportacoes/${primeira.id}`)).json();
      expect(antiga.incluir[0]!.funcao).toBe('MOTORISTA');
      const r: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json();
      expect(r.incluir.map((l) => l.funcao)).toEqual(['MOTORISTA RENOMEADO']);
      expect(r.tirar.map((l) => l.funcao)).toEqual(['MOTORISTA']);
    } finally {
      await api.pedir('admin', 'PATCH', `/api/ese/itens/${motorista.id}`, { nome: 'MOTORISTA' });
    }
  });

  it('duas exportações ao mesmo tempo não gravam duas diferenças sobre a mesma base: a segunda vê a primeira', async () => {
    const e = await novaEscala('Duas ao mesmo tempo');
    await alocar(e, await novoMilitar('PA'), 17);
    expect((await exportar(e, 'completa')).status).toBe(201);
    await alocar(e, await novoMilitar('PB'), 17, { funcao_id: funcaoCombatente });
    const [x, y] = await Promise.all([exportar(e, 'diferenca'), exportar(e, 'diferenca')]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
    expect((await historico(e))).toHaveLength(2);
  });
});

describe('o histórico e o script gravado', () => {
  it('o script copiado de novo traz os mesmos blocos na mesma ordem (o número do bloco serve para retomar)', async () => {
    const e = await novaEscala('Mesma ordem');
    const ms = await Promise.all(['OA', 'OB', 'OC', 'OD'].map((n) => novoMilitar(n)));
    await alocar(e, ms[0]!, 24, { funcao_id: funcaoCombatente });
    await alocar(e, ms[1]!, 22);
    await alocar(e, ms[2]!, 23);
    await alocar(e, ms[3]!, 22, { funcao_id: funcaoCombatente });
    const x: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    const de: ExportacaoDoEse = await (await api.pedir('escalante', 'GET', `/api/ese/exportacoes/${x.id}`)).json();
    expect(de.incluir).toEqual(x.incluir);
    const blocos = (script: string) => JSON.parse(/var BLOCOS = (.*);/.exec(script)![1]!).map((b: { dia: string; militares: unknown[] }) => `${b.dia}:${b.militares.length}`);
    expect(blocos(de.script)).toEqual(blocos(x.script));
    expect(blocos(x.script)).toEqual([`${dia(22)}:2`, `${dia(23)}:1`, `${dia(24)}:1`]);
  });

  it('a exportação gravada devolve as mesmas linhas, o dia e o script; não há mais modo ensaio, e um ?ensaio= antigo é ignorado', async () => {
    const e = await novaEscala('Script gravado');
    await alocar(e, await novoMilitar('SG'), 18);
    const x: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    expect(x).toMatchObject({ recorte: null });
    expect(x).not.toHaveProperty('gravada');
    expect(x.script).not.toMatch(/ENSAIO|GRAVAR/);
    const de: ExportacaoDoEse = await (await api.pedir('escalante', 'GET', `/api/ese/exportacoes/${x.id}`)).json();
    expect(de.incluir).toEqual(x.incluir);
    expect(de.recorte).toBeNull();
    const comAntigo: ExportacaoDoEse = await (await api.pedir('escalante', 'GET', `/api/ese/exportacoes/${x.id}?ensaio=nao`)).json();
    expect(comAntigo.script).toBe(de.script);
    expect((await api.pedir('escalante', 'GET', '/api/ese/exportacoes/00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await api.pedir('escalante', 'GET', '/api/ese/exportacoes/x')).status).toBe(404);
  });
});

describe('quem pode', () => {
  it('quem não tem nível de acesso recebe 403; o escalante de outra seção também', async () => {
    const e = await novaEscala('Permissões do ESE');
    await alocar(e, await novoMilitar('PE'), 19);
    expect((await conferencia(e, 'completa', 'semPapel')).status).toBe(403);
    expect((await exportar(e, 'completa', 'semPapel')).status).toBe(403);
    const x: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    // um escalante de outra seção da mesma escala não alcança a unidade
    const outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: 'Nona seção de teste', mae_id: api.ids.gb, desde: '2020-01-01' });
    const alheio = await entrarComo(api, { matricula: '107398-8', nome: 'ALHEIOESE', nivel: { papel: 'escalante', unidadeId: outra } });
    expect((await alheio.pedir('GET', `${raiz()}/${e}/mes/${mes}/ese/conferencia?tipo=completa`)).status).toBe(403);
    expect((await alheio.pedir('POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa', de: null, ate: null })).status).toBe(403);
    expect((await alheio.pedir('GET', `/api/ese/exportacoes/${x.id}`)).status).toBe(403);
  });

  it('quem só consulta a escala vê o histórico e recebe 403 na conferência, no POST e no script gravado', async () => {
    const e = await novaEscala('Só consulta');
    await alocar(e, await novoMilitar('SC'), 20);
    const x: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    expect((await leitor.pedir('GET', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`)).status).toBe(403);
    await api.banco.query("update visao_bloco set ve = true where bloco = 'escala_em_montagem' and camada = 'todos'");
    try {
      const h = await leitor.pedir('GET', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`);
      expect(h.status).toBe(200);
      expect(((await h.json()) as ItemDoHistoricoDoEse[]).map((i) => i.id)).toEqual([x.id]);
      expect((await leitor.pedir('GET', `${raiz()}/${e}/mes/${mes}/ese/conferencia?tipo=completa`)).status).toBe(403);
      expect((await leitor.pedir('POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa', de: null, ate: null })).status).toBe(403);
      expect((await leitor.pedir('GET', `/api/ese/exportacoes/${x.id}`)).status).toBe(403);
    } finally {
      await api.banco.query("update visao_bloco set ve = false where bloco = 'escala_em_montagem' and camada = 'todos'");
    }
  });

  it('o corpo do POST é conferido: tipo que não existe é 400, e uma aba antiga que ainda manda `ensaio` é recusada (6.292)', async () => {
    const e = await novaEscala('Corpo do ESE');
    expect((await api.pedir('escalante', 'POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'outra', de: null, ate: null })).status).toBe(400);
    expect((await api.pedir('escalante', 'POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa' })).status).toBe(400);
    // com o dia certo e o `ensaio` que a aba antiga manda, o corpo é recusado só por esse campo a mais (`strict`)
    expect((await api.pedir('escalante', 'POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa', de: null, ate: null, ensaio: false })).status).toBe(400);
    expect((await conferencia(e, 'outra')).status).toBe(400);
  });
});

describe('o tráfego do banco', () => {
  it('a conferência de um mês com mais de mil alocações é uma leitura só (sem consulta por alocação) e leva menos de 1 s', async () => {
    const e = await novaEscala('Mês cheio');
    await api.banco.query(
      `insert into militar (matricula, posto_grad_id, nome_guerra, de_teste)
       select lpad((300000 + i)::text, 6, '0') || '-' || (i % 10), $1::uuid, 'CHEIO' || i, true from generate_series(1, 50) i`,
      [sd],
    );
    await api.banco.query(
      `insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, guarnicao_id, funcao_id, origem)
       select m.id, $1::uuid, $2::uuid, $3::uuid, $4::uuid, ($5 || '-' || lpad(d::text, 2, '0'))::date, $6::uuid, $7::uuid, 'manual'
         from militar m cross join generate_series(1, 22) d where m.nome_guerra like 'CHEIO%'`,
      [e, api.ids.secao, servicoPronto, turnoPronto, mes, guarnicao, funcaoMotorista],
    );
    consultasFeitas = [];
    const t0 = Date.now();
    const r = await conferencia(e, 'completa');
    const ms = Date.now() - t0;
    expect(r.status).toBe(200);
    const c: ConferenciaDoEse = await r.json();
    expect(c.incluir).toBe(1100);
    expect(c.blocos).toBe(22);
    expect(ms).toBeLessThan(1000);
    // a leitura das alocações é uma só, qualquer que seja o número delas
    expect(consultasFeitas.filter((s) => /from alocacao a\b/.test(s) && /join militar/.test(s))).toHaveLength(1);
    expect(consultasFeitas.length).toBeLessThan(25);
    // a gravação das 1100 linhas também não é uma por linha
    consultasFeitas = [];
    expect((await exportar(e, 'completa')).status).toBe(201);
    expect(consultasFeitas.filter((s) => /insert into ese_exportacao_linha/.test(s))).toHaveLength(1);
  });
});

// 6.292: o recorte "Um dia só": a exportação, a conferência e o histórico guardam o dia (nulo = o mês inteiro), e a diferença de cada dia é contra a última exportação que o cobriu
describe('a exportação de um dia só (6.292, hoje de = até)', () => {
  const MSG_FORA = 'Escolha um dia do mês da escala.';
  const comDoisDias = async (nome: string) => {
    const e = await novaEscala(nome);
    await alocar(e, await novoMilitar(`${nome.slice(0, 2).toUpperCase()}A`), 5);
    await alocar(e, await novoMilitar(`${nome.slice(0, 2).toUpperCase()}B`), 6);
    return e;
  };

  it('o POST com dia grava a exportação só daquele dia; o histórico e a linha gravada dizem o dia', async () => {
    const e = await comDoisDias('Dia só');
    const r = await exportar(e, 'completa', 'escalante', um(5));
    expect(r.status).toBe(201);
    const x: ExportacaoDoEse = await r.json();
    expect(x).toMatchObject({ tipo: 'completa', recorte: um(5) });
    expect(x.incluir.map((l) => l.dia)).toEqual([dia(5)]);
    const h = await historico(e);
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ id: x.id, tipo: 'completa', recorte: um(5), incluir: 1 });
    expect((await api.banco.query<{ dia: string; ate: string }>("select to_char(dia, 'YYYY-MM-DD') as dia, to_char(ate, 'YYYY-MM-DD') as ate from ese_exportacao where id = $1", [x.id])).rows[0]).toEqual({ dia: dia(5), ate: dia(5) });
    // o script gravado volta com o mesmo recorte
    const de: ExportacaoDoEse = await (await api.pedir('escalante', 'GET', `/api/ese/exportacoes/${x.id}`)).json();
    expect(de).toMatchObject({ recorte: um(5) });
    expect(de.incluir).toEqual(x.incluir);
  });

  it('a exportação do mês inteiro guarda dia nulo', async () => {
    const e = await comDoisDias('Mes inteiro');
    const x: ExportacaoDoEse = await (await exportar(e, 'completa')).json();
    expect(x.recorte).toBeNull();
    expect((await historico(e))[0]).toMatchObject({ recorte: null, incluir: 2 });
  });

  it('lançar o dia 05 e depois a diferença do mês não repete o dia 05', async () => {
    const e = await comDoisDias('Depois do dia');
    expect((await exportar(e, 'completa', 'escalante', um(5))).status).toBe(201);
    const c: ConferenciaDoEse = await (await conferencia(e, 'diferenca')).json();
    expect(c).toMatchObject({ incluir: 1, tirar: 0, recorte: null });
    const r: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json();
    expect(r.incluir.map((l) => l.dia)).toEqual([dia(6)]);
    expect(r.tirar).toEqual([]);
  });

  it('a completa de um dia não zera os outros dias na próxima diferença do mês', async () => {
    const e = await comDoisDias('Completa dia');
    expect((await exportar(e, 'completa')).status).toBe(201); // o mês inteiro: dias 5 e 6
    expect((await exportar(e, 'completa', 'escalante', um(5))).status).toBe(201); // só o dia 5, de novo
    const nada = await exportar(e, 'diferenca');
    expect(nada.status).toBe(409);
    expect((await nada.json()).erro).toBe('Nada mudou desde a última exportação.');
    // e a diferença do dia 6 também não encontra o que lançar
    expect((await exportar(e, 'diferenca', 'escalante', um(6))).status).toBe(409);
  });

  it('a diferença de um dia compara só aquele dia: o que mudou nele sai, o resto do mês fica como estava', async () => {
    const e = await comDoisDias('Dif dia');
    expect((await exportar(e, 'completa')).status).toBe(201);
    const novo = await novoMilitar('DIFN');
    await alocar(e, novo, 5);
    await alocar(e, await novoMilitar('DIFM'), 6);
    const c: ConferenciaDoEse = await (await conferencia(e, 'diferenca', 'escalante', um(5))).json();
    expect(c).toMatchObject({ recorte: um(5), incluir: 1, tirar: 0 });
    const r: ExportacaoDoEse = await (await exportar(e, 'diferenca', 'escalante', um(5))).json();
    expect(r.incluir.map((l) => `${l.dia} ${l.matricula}`)).toEqual([`${dia(5)} ${novo.matricula.replace('-', '')}`]);
    // o dia 6, que ficou de fora, ainda tem a sua mudança para a diferença do mês
    const mesInteiro: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json();
    expect(mesInteiro.incluir.map((l) => l.dia)).toEqual([dia(6)]);
  });

  it('a conferência com de e até iguais conta só o dia, e o aviso da completa fala do dia', async () => {
    const e = await comDoisDias('Conf dia');
    const c: ConferenciaDoEse = await (await conferencia(e, 'completa', 'escalante', um(6))).json();
    expect(c).toMatchObject({ tipo: 'completa', recorte: um(6), incluir: 1, blocos: 1, anterior: null, avisoDaCompleta: null });
    expect((await exportar(e, 'completa', 'escalante', um(6))).status).toBe(201);
    const depois: ConferenciaDoEse = await (await conferencia(e, 'completa', 'escalante', um(6))).json();
    expect(depois.anterior).toMatchObject({ tipo: 'completa', recorte: um(6) });
    expect(depois.avisoDaCompleta).toMatch(new RegExp(`^O dia 06/${mes.slice(5)} já foi exportado em \\d\\d/\\d\\d/\\d{4}: a completa lança o dia todo de novo`));
    // o dia 5 nunca foi exportado: sem aviso
    expect(((await (await conferencia(e, 'completa', 'escalante', um(5))).json()) as ConferenciaDoEse).avisoDaCompleta).toBeNull();
  });

  it('o dia fora do mês da escala recusa com 400 e a frase, na conferência e no POST, sem gravar', async () => {
    const e = await comDoisDias('Fora do mes');
    const foraDoMes = `${somarDias(`${mes}-01`, 40).slice(0, 8)}05`;
    const c = await conferencia(e, 'completa', 'escalante', { de: foraDoMes, ate: foraDoMes });
    expect(c.status).toBe(400);
    expect((await c.json()).erro).toBe(MSG_FORA);
    const p = await exportar(e, 'completa', 'escalante', { de: foraDoMes, ate: foraDoMes });
    expect(p.status).toBe(400);
    expect((await p.json()).erro).toBe(MSG_FORA);
    expect(await historico(e)).toEqual([]);
    // uma data que nem existe também é recusada
    expect((await conferencia(e, 'completa', 'escalante', { de: `${mes}-45`, ate: `${mes}-45` })).status).toBe(400);
  });

  it('um dia sem nenhuma linha recusa com 409 e a frase de sempre, sem gravar', async () => {
    const e = await comDoisDias('Dia vazio');
    const r = await exportar(e, 'completa', 'escalante', um(20));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Nenhuma linha da escala vai ao ESE. Veja o que falta marcar.');
    expect(await historico(e)).toEqual([]);
  });

  it('uma aba antiga que ainda manda `ensaio` é recusada com 400, e nada é gravado', async () => {
    const e = await comDoisDias('Aba antiga');
    const r = await api.pedir('escalante', 'POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa', ensaio: false });
    expect(r.status).toBe(400);
    // nem sem o campo novo
    expect((await api.pedir('escalante', 'POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa' })).status).toBe(400);
    expect(await historico(e)).toEqual([]);
  });
});

// 6.302: "Alguns dias" (de... até): a exportação guarda o primeiro e o último dia; a diferença de cada dia é contra a última exportação que o cobriu
describe('a exportação de alguns dias (6.302)', () => {
  const MSG_FORA = 'Escolha um dia do mês da escala.';
  const MSG_ORDEM = 'O último dia vem antes do primeiro.';
  const comDias = async (nome: string, dias: number[]) => {
    const e = await novaEscala(nome);
    for (const d of dias) await alocar(e, await novoMilitar(`${nome.slice(0, 2).toUpperCase()}${d}`), d);
    return e;
  };
  const diasDe = (linhas: LinhaDoEse[]) => linhas.map((l) => l.dia);

  it('a conferência de 05 a 12 conta só as alocações desses dias', async () => {
    const e = await comDias('Conf int', [4, 5, 9, 12, 13]);
    const c: ConferenciaDoEse = await (await conferencia(e, 'completa', 'escalante', de_ate(5, 12))).json();
    expect(c).toMatchObject({ tipo: 'completa', recorte: de_ate(5, 12), incluir: 3, anterior: null, avisoDaCompleta: null });
  });

  it('o POST grava dia = 05 e ate = 12, e o histórico e a exportação gravada devolvem o recorte', async () => {
    const e = await comDias('Post int', [4, 5, 9, 12, 13]);
    const r = await exportar(e, 'completa', 'escalante', de_ate(5, 12));
    expect(r.status).toBe(201);
    const x: ExportacaoDoEse = await r.json();
    expect(x.recorte).toEqual(de_ate(5, 12));
    expect(diasDe(x.incluir)).toEqual([dia(5), dia(9), dia(12)]);
    expect((await api.banco.query<{ dia: string; ate: string }>("select to_char(dia, 'YYYY-MM-DD') as dia, to_char(ate, 'YYYY-MM-DD') as ate from ese_exportacao where id = $1", [x.id])).rows[0]).toEqual({ dia: dia(5), ate: dia(12) });
    expect((await historico(e))[0]).toMatchObject({ id: x.id, recorte: de_ate(5, 12), incluir: 3 });
    expect(((await (await api.pedir('escalante', 'GET', `/api/ese/exportacoes/${x.id}`)).json()) as ExportacaoDoEse).recorte).toEqual(de_ate(5, 12));
    expect(x.script).toContain(`Lança: de 05/${mes.slice(5)}/${mes.slice(0, 4)} a 12/${mes.slice(5)}/${mes.slice(0, 4)}.`);
  });

  it('só um dos dois campos, dia fora do mês ou "até" antes de "de" dão 400 com a frase certa, no GET e no POST, sem gravar', async () => {
    const e = await comDias('Erros int', [5, 9]);
    const foraDoMes = `${somarDias(`${mes}-01`, 40).slice(0, 8)}05`;
    const url = (q: string) => `${raiz()}/${e}/mes/${mes}/ese/conferencia?tipo=completa${q}`;
    const post = (corpo: object) => api.pedir('escalante', 'POST', `${raiz()}/${e}/mes/${mes}/ese/exportacoes`, { tipo: 'completa', ...corpo });
    const casos: [string, object, string][] = [
      [`&de=${dia(5)}`, { de: dia(5), ate: null }, MSG_FORA],
      [`&ate=${dia(5)}`, { de: null, ate: dia(5) }, MSG_FORA],
      [`&de=${foraDoMes}&ate=${dia(9)}`, { de: foraDoMes, ate: dia(9) }, MSG_FORA],
      [`&de=${dia(5)}&ate=${foraDoMes}`, { de: dia(5), ate: foraDoMes }, MSG_FORA],
      [`&de=${dia(9)}&ate=${dia(5)}`, { de: dia(9), ate: dia(5) }, MSG_ORDEM],
    ];
    for (const [q, corpo, frase] of casos) {
      const g = await api.pedir('escalante', 'GET', url(q));
      expect([q, g.status, (await g.json()).erro]).toEqual([q, 400, frase]);
      const p = await post(corpo);
      expect([q, p.status, (await p.json()).erro]).toEqual([q, 400, frase]);
    }
    expect(await historico(e)).toEqual([]);
  });

  it('a "Só a diferença" do mês, depois de uma completa de 05 a 12, não inclui de novo as linhas desses dias', async () => {
    const e = await comDias('Dif apos', [5, 9, 12, 14]);
    expect((await exportar(e, 'completa', 'escalante', de_ate(5, 12))).status).toBe(201);
    const r: ExportacaoDoEse = await (await exportar(e, 'diferenca')).json();
    expect(diasDe(r.incluir)).toEqual([dia(14)]);
    expect(r.tirar).toEqual([]);
  });

  it('a diferença de um intervalo compara só os dias dele, e o resto do mês espera a sua vez', async () => {
    const e = await comDias('Dif int', [5, 9, 14]);
    expect((await exportar(e, 'completa')).status).toBe(201);
    await alocar(e, await novoMilitar('DIFA'), 9);
    await alocar(e, await novoMilitar('DIFB'), 14);
    const r: ExportacaoDoEse = await (await exportar(e, 'diferenca', 'escalante', de_ate(5, 12))).json();
    expect(diasDe(r.incluir)).toEqual([dia(9)]);
    expect(diasDe(((await (await exportar(e, 'diferenca')).json()) as ExportacaoDoEse).incluir)).toEqual([dia(14)]);
  });

  it('intervalos que se cruzam: a completa de 05 a 12 depois da diferença de 10 a 15 recomeça só 05 a 12; os dias 13 a 15 ficam como estavam', async () => {
    const e = await comDias('Cruza', [5, 11, 14]);
    expect((await exportar(e, 'diferenca', 'escalante', de_ate(10, 15))).status).toBe(201); // lança 11 e 14
    expect((await exportar(e, 'completa', 'escalante', de_ate(5, 12))).status).toBe(201); // lança 05 e 11 de novo
    // o dia 14 ainda vale como lançado: nada mudou no mês
    const nada = await exportar(e, 'diferenca');
    expect(nada.status).toBe(409);
    expect((await nada.json()).erro).toBe('Nada mudou desde a última exportação.');
    const c: ConferenciaDoEse = await (await conferencia(e, 'diferenca', 'escalante', de_ate(13, 15))).json();
    expect(c).toMatchObject({ incluir: 0, tirar: 0 });
  });

  it('já exportado com cruzamento parcial: o aviso da completa vale quando algum dia do intervalo foi coberto', async () => {
    const e = await comDias('Aviso int', [5, 9, 12, 20]);
    expect((await exportar(e, 'completa', 'escalante', de_ate(9, 15))).status).toBe(201);
    const parcial: ConferenciaDoEse = await (await conferencia(e, 'completa', 'escalante', de_ate(5, 9))).json();
    expect(parcial.anterior).toMatchObject({ tipo: 'completa', recorte: de_ate(9, 15) });
    expect(parcial.avisoDaCompleta).toMatch(new RegExp(`^Os dias de 05/${mes.slice(5)} a 09/${mes.slice(5)} já foram exportados em \\d\\d/\\d\\d/\\d{4}: a completa lança esses dias de novo e pode repetir militares no ESE\\. Prefira Só a diferença\\.$`));
    const fora: ConferenciaDoEse = await (await conferencia(e, 'completa', 'escalante', de_ate(16, 25))).json();
    expect(fora).toMatchObject({ anterior: null, avisoDaCompleta: null });
    // o mês inteiro também cruza com o intervalo exportado
    expect(((await (await conferencia(e, 'completa')).json()) as ConferenciaDoEse).anterior).toMatchObject({ recorte: de_ate(9, 15) });
  });

  it('de = até: o aviso fala "O dia 05/..", como no dia só', async () => {
    const e = await comDias('Aviso um', [5]);
    expect((await exportar(e, 'completa', 'escalante', de_ate(5, 5))).status).toBe(201);
    const c: ConferenciaDoEse = await (await conferencia(e, 'completa', 'escalante', de_ate(5, 5))).json();
    expect(c.avisoDaCompleta).toMatch(new RegExp(`^O dia 05/${mes.slice(5)} já foi exportado em `));
  });

  it('a conferência do mês inteiro devolve recorte nulo', async () => {
    const e = await comDias('Mes nulo', [5]);
    expect(((await (await conferencia(e, 'completa')).json()) as ConferenciaDoEse).recorte).toBeNull();
  });
});

describe('o bloco do ESE de cada unidade (6.268.1)', () => {
  it('exportacaoUsaOBlocoDaUnidade: o 2º GB marca X e a 1ª SB marca Y: a exportação da 1ª SB sai com Y; sem a marca da 1ª SB, sai com X', async () => {
    // a guarnição é do 2º GB (herdada pela 1ª SB), com a função Motorista, que também é do 2º GB
    const composicao = [{ funcaoId: funcaoMotorista, minimo: 1, maximo: 3, cnhExigida: null }];
    const g = ((await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT do 2º GB 268', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } })).json()) as { id: string }).id;
    const incendio = await item('grupo', 'INCÊNDIO');
    const salvamento = await item('grupo', 'SALVAMENTO');
    const x = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', incendio.id);
    const y = await item('lancamento', 'UNIDADE TÁTICA DE SALVAMENTO', salvamento.id);
    const motoristaDeY = await item('funcao', 'MOTORISTA', y.id);
    const motoristaDeX = await item('funcao', 'MOTORISTA', x.id);
    const marcaBloco = async (unidade: string, lancamentoId: string, eseFuncaoId: string) => {
      expect((await marcar(`/api/guarnicoes/${g}/ese/normal?unidade=${unidade}`, { lancamentoId })).status).toBe(200);
      expect((await marcar(`/api/guarnicoes/${g}/ese/normal/funcoes?unidade=${unidade}`, { itens: [{ funcaoId: funcaoMotorista, acumuladas: [], eseFuncaoId }] })).status).toBe(200);
    };
    await marcaBloco(api.ids.gb, x.id, motoristaDeX.id);
    const e = await novaEscala('Bloco da unidade');
    const a = await novoMilitar('BLOCO');
    await alocar(e, a, 12, { guarnicao_id: g, funcao_id: funcaoMotorista });
    // sem marca da 1ª SB: sai com X, como a guarnição do 2º GB manda
    const daSecao = async () => ((await (await exportar(e, 'completa')).json()) as ExportacaoDoEse).incluir[0]!;
    expect(await daSecao()).toMatchObject({ grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', funcao: 'MOTORISTA' });
    // a 1ª SB marca Y: sai com Y
    await marcaBloco(api.ids.secao, y.id, motoristaDeY.id);
    expect(await daSecao()).toMatchObject({ grupo: 'SALVAMENTO', lancamento: 'UNIDADE TÁTICA DE SALVAMENTO', funcao: 'MOTORISTA' });
    // a conferência não pede nada: a 1ª SB não marcou nada que falte
    expect(((await (await conferencia(e, 'completa')).json()) as ConferenciaDoEse).faltando).toEqual([]);
    // a 1ª SB volta a seguir a de cima: sai com X de novo
    expect((await marcar(`/api/guarnicoes/${g}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: null })).status).toBe(200);
    expect(await daSecao()).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE INCÊNDIO' });
  });

  it('a marca guardada da unidade (de outro lançamento) conta como "falta marcar" na conferência', async () => {
    const e = await novaEscala('Marca guardada');
    const a = await novoMilitar('GUARDADA');
    const incendio = await item('grupo', 'INCÊNDIO');
    const aph = await item('lancamento', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', (await item('grupo', 'ATENDIMENTO PRÉ-HOSPITALAR')).id);
    const x = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', incendio.id);
    expect(x.id).toBeTruthy();
    const g = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'Troca de lançamento 268', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcaoMotorista, minimo: 1, maximo: 3, cnhExigida: null }] } })).json()) as { id: string }).id;
    await marcar(`/api/guarnicoes/${g}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: x.id });
    await marcar(`/api/guarnicoes/${g}/ese/normal/funcoes?unidade=${api.ids.secao}`, { itens: [{ funcaoId: funcaoMotorista, acumuladas: [], eseFuncaoId: (await funcaoDoEse('MOTORISTA')).id }] });
    // o lançamento troca: a função de X fica guardada e deixa de valer
    await marcar(`/api/guarnicoes/${g}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: aph.id });
    await alocar(e, a, 13, { guarnicao_id: g, funcao_id: funcaoMotorista });
    const c: ConferenciaDoEse = await (await conferencia(e, 'completa')).json();
    expect(c.incluir).toBe(0);
    expect(c.faltando.map((f) => [f.cadastro, f.campo])).toEqual([['funcao', 'Função (No ESE)']]);
  });
});
