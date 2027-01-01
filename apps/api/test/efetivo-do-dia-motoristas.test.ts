import { TITULO_MOTORISTAS } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { documentoDaArvore, documentoDoDia, blocoDosMotoristas } from '../src/documentos/efetivo-do-dia.ts';
import type { TextoNaFolha } from '../src/documentos/folha.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.266: a lista "Motoristas do dia" no fim do PDF do efetivo do dia. Cenário fictício: a DivOp (cima) com a "SB Alfa" (dois motoristas e um combatente) e a "SB Bravo" (um motorista, que também está
// na SB Alfa em outro turno) e a "SB Charlie" (só combatentes).
fixarHoje('2026-12-17');
const MES = '2026-12';
const DIA = `${MES}-20`;
let api: ApiDeTeste;
let divOp: string;
let sd: string;
const unidade: Record<string, string> = {};
const militar: Record<string, string> = {};
let seq = 0;

async function criarMilitar(nome: string, u: string, motorista: boolean) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `${String(121000 + seq)}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, de_teste: true, motorista, cnh: motorista ? ['D'] : [] });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: u, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
/** Uma unidade com um cartão por turno (A e B); `quem` diz quem ocupa a função em cada turno. */
async function criarUnidade(sigla: string, quem: { A?: string; B?: string }, estado: 'publicada' | 'previa' = 'publicada') {
  unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: divOp, desde: '2026-01-01' });
  const u = unidade[sigla]!;
  const funcao = await inserir(api.banco, 'funcao', { unidade_id: u, nome: 'Motorista' });
  const servico = await inserir(api.banco, 'servico', { unidade_id: u, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const turnos = { A: await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' }), B: await inserir(api.banco, 'turno', { servico_id: servico, letra: 'B', inicio: '20:00', fim: '08:00' }) };
  const escala = await inserir(api.banco, 'escala', { unidade_id: u, nome: `Ordinário ${sigla}`, titulo: `Ordinário ${sigla}`, militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');
  await api.banco.query('insert into escala_estado (escala_id, mes, estado) values ($1, $2::date, $3)', [escala, `${MES}-01`, estado]);
  const guarnicao = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: u, nome: `ABT ${sigla}` });
  const versao = await inserir(api.banco, 'modelo_guarnicao_versao', { modelo_id: guarnicao, vigencia_desde: `${MES}-01`, ativa: true, prioridade: 1 });
  await inserir(api.banco, 'composicao', { modelo_versao_id: versao, funcao_id: funcao, minimo: 1, maximo: 1 });
  for (const [letra, nome] of Object.entries(quem) as ['A' | 'B', string][]) {
    await inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico, turno_id: turnos[letra], data: DIA, modelo_id: guarnicao, funcao_id: funcao, origem: 'manual' });
  }
}
const textos = (registro: TextoNaFolha[]) => registro.map((t) => t.texto);

beforeAll(async () => {
  api = await montarApi();
  divOp = (await divisoesDoGb(api)).divOp;
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [nome, u, m] of [['ALVARO', divOp, true], ['BRITO', divOp, true], ['CARLOS', divOp, false], ['DUDA', divOp, false], ['ELIAS', divOp, true]] as const) await criarMilitar(nome, u, m);
  await criarUnidade('SB Alfa', { A: 'ALVARO', B: 'CARLOS' });
  await criarUnidade('SB Bravo', { A: 'BRITO', B: 'ALVARO' });
  await criarUnidade('SB Charlie', { A: 'DUDA' });
  await criarUnidade('SB Delta', { A: 'ELIAS' }, 'previa');
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('o PDF de uma unidade (6.266)', () => {
  it('com motorista no dia, "Motoristas do dia" vem no fim, com o motorista e a SB; o que não é do quadro fica de fora', async () => {
    const registro: TextoNaFolha[] = [];
    const d = await documentoDoDia(api.banco, api.usuarios.admin, unidade['SB Alfa']!, DIA, new Date(), undefined, { registro });
    expect(d).not.toBe('vazio');
    const t = textos(registro);
    expect(t.filter((x) => x === TITULO_MOTORISTAS)).toHaveLength(1);
    // a lista vem depois do último turno do documento
    expect(t.indexOf(TITULO_MOTORISTAS)).toBeGreaterThan(t.lastIndexOf('Turno B'));
    // 6.278: e numa folha nova, depois da folha do último turno
    const paginaDe = (texto: string) => registro.find((x) => x.texto === texto)!.pagina;
    expect(paginaDe(TITULO_MOTORISTAS)).toBeGreaterThan(paginaDe('Turno B'));
    expect(t.some((x) => x.includes('SD ALVARO'))).toBe(true);
    expect(t.filter((x) => x === '1ª SB' || x === 'SB Alfa').length).toBeGreaterThan(0);
    // o combatente (fora do quadro) está no cartão do turno B, mas não na lista
    const depois = t.slice(t.indexOf(TITULO_MOTORISTAS));
    expect(depois.some((x) => x.includes('CARLOS'))).toBe(false);
    expect(depois).toContain('D');
  });

  it('sem motorista no dia, o documento não leva o título nem o quadro vazio', async () => {
    const registro: TextoNaFolha[] = [];
    const d = await documentoDoDia(api.banco, api.usuarios.admin, unidade['SB Charlie']!, DIA, new Date(), undefined, { registro });
    expect(d).not.toBe('vazio');
    expect(textos(registro)).not.toContain(TITULO_MOTORISTAS);
  });

  it('blocoDosMotoristas sem linhas não devolve bloco', () => {
    expect(blocoDosMotoristas([])).toBeNull();
  });
});

describe('o PDF de várias unidades (6.266)', () => {
  it('a lista sai uma vez só, no fim, com as linhas das duas unidades, cada uma com a sua SB; o mesmo militar em duas unidades são duas linhas', async () => {
    const registro: TextoNaFolha[] = [];
    const d = await documentoDaArvore(api.banco, api.usuarios.admin, divOp, [unidade['SB Alfa']!, unidade['SB Bravo']!, unidade['SB Charlie']!], DIA, new Date(), { registro });
    expect(d).not.toBe('vazio');
    const t = textos(registro);
    expect(t.filter((x) => x === TITULO_MOTORISTAS)).toHaveLength(1);
    expect(t.filter((x) => x.startsWith(`${TITULO_MOTORISTAS} · `))).toHaveLength(1);
    const depois = t.slice(t.indexOf(TITULO_MOTORISTAS));
    expect(depois.filter((x) => x.includes('SD ALVARO'))).toHaveLength(2);
    expect(depois.filter((x) => x.includes('SD BRITO'))).toHaveLength(1);
    expect(depois.some((x) => x.includes('DUDA') || x.includes('CARLOS'))).toBe(false);
    expect(depois).toContain('SB Alfa');
    expect(depois).toContain('SB Bravo');
    // o título da folha diz de que unidade é a lista
    expect(t.some((x) => x.startsWith(`${TITULO_MOTORISTAS} · `))).toBe(true);
  });

  it('a folha dos motoristas leva a marca de prévia quando alguma unidade do PDF é prévia, mesmo que a primeira seja publicada', async () => {
    const carimbos = async (unidades: string[]) => {
      const registro: TextoNaFolha[] = [];
      await documentoDaArvore(api.banco, api.usuarios.admin, divOp, unidades, DIA, new Date(), { registro });
      return textos(registro).filter((x) => x === 'Prévia').length;
    };
    // a publicada primeiro e a prévia depois levam os mesmos carimbos que a prévia sozinha: as páginas dela e a folha dos motoristas
    expect(await carimbos([unidade['SB Alfa']!, unidade['SB Delta']!])).toBe(await carimbos([unidade['SB Delta']!]));
    expect(await carimbos([unidade['SB Alfa']!])).toBe(0);
  });

  it('só unidades sem motorista: nenhuma folha a mais', async () => {
    const registro: TextoNaFolha[] = [];
    const d = await documentoDaArvore(api.banco, api.usuarios.admin, divOp, [unidade['SB Charlie']!], DIA, new Date(), { registro });
    expect(d).not.toBe('vazio');
    expect(textos(registro).some((x) => x.startsWith(TITULO_MOTORISTAS))).toBe(false);
  });
});
