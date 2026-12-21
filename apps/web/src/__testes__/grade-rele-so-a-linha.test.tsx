import { focusManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import type { BlocoDaGrade, EscalaDoMes, GradeDoMes, LinhaDaGrade, LinhasDaGrade } from 'contratos';
import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atualizarDepoisDaRemocao, desfazerResolucao, escalar, escalarNoLote, escalarResolvendoChoque, lancarSemEscala, removerAlocacao, trocar, voltarAoTurno, zerarEscala } from '@/api/escala-do-mes';
import { consultaGrade } from '@/api/grade';
import { chamadasA, simularApi, trava } from './apoio';

// 6.251: depois de lançar, a Grade que está na tela relê só a linha do militar (ou as duas da permuta) e não o mês inteiro. Dezembro de 2026, 1ª SB. Os testes usam as funções de gravação com a Grade
// aberta de verdade (um observador a mantém ativa, como a tela faz) e olham o que foi pedido à API e o que ficou no cache da Grade.
const MES = '2026-12';
const U = 'u-1sb';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00' });
const linha = (militarId: string, nome: string, dias: Record<string, BlocoDaGrade[]> = {}, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId, posto: 'SD', nomeGuerra: nome, matricula: `1${militarId.length}0001-1`, jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: U, unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const CABO = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')] });
const SOUSA = linha('m-SOUSA', 'SOUSA', { [dia(11)]: [bloco('a-2')] });
const LIMA = linha('m-LIMA', 'LIMA');
const gradeCom = (linhas: LinhaDaGrade[]): GradeDoMes => ({ mes: MES, dias: DIAS, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas }] });
const GRADE = gradeCom([CABO, SOUSA, LIMA]);
const relidas = (linhas: LinhaDaGrade[], chave = 'eq-alfa'): LinhasDaGrade => ({ grupos: [{ chave, linhas }] });
const ESCALA: EscalaDoMes = { escalaId: 'e-ord', unidadeId: U, nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false };
const ROTA_GRADE = `GET /api/unidades/${U}/grade/${MES}`;
const ROTA_LINHAS = `GET /api/unidades/${U}/grade/${MES}/linhas`;
const NOVA = { militarId: 'm-CABO', data: dia(12), turnoId: 't-a', guarnicaoId: 'g-abt', funcaoId: 'f-chefe' };

const chaveDaGrade = consultaGrade(U, MES).queryKey;
const noCache = (qc: QueryClient) => qc.getQueryData<GradeDoMes>(chaveDaGrade)!;
const linhaNoCache = (qc: QueryClient, id: string) => noCache(qc).grupos.flatMap((g) => g.linhas).find((l) => l.militarId === id)!;
/** As chamadas à rota das linhas, com os militares que pediram. */
const militaresPedidos = (f: ReturnType<typeof simularApi>) =>
  f.mock.calls
    .map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost'))
    .filter((u) => u.pathname === `/api/unidades/${U}/grade/${MES}/linhas`)
    .map((u) => u.searchParams.get('militares')!.split(',').sort());

let aberturas: (() => void)[] = [];
let desmontar: (() => void)[] = [];
/** A Grade aberta na tela: a consulta lida e com quem a olhe (o observador), como o `useQuery` da tela. */
async function abrirAGrade(rotas: Parameters<typeof simularApi>[0], deBaixo: 'unidade' | 'equipe' | null = null) {
  // o próprio objeto vai para a simulação: o teste troca a resposta de uma rota no meio (a simulação a lê a cada chamada)
  rotas[ROTA_GRADE] ??= { status: 200, corpo: GRADE };
  const f = simularApi(rotas);
  // o padrão do site (6.213): voltar à aba não busca nada; quem quiser (a Grade, 6.254) liga na própria consulta
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  qc.mount();
  desmontar.push(() => qc.unmount());
  const observador = new QueryObserver(qc, consultaGrade(U, MES, deBaixo));
  aberturas.push(observador.subscribe(() => {}));
  await waitFor(() => expect(qc.getQueryData(consultaGrade(U, MES, deBaixo).queryKey)).toBeDefined());
  return { f, qc };
}
afterEach(() => {
  for (const fechar of aberturas) fechar();
  aberturas = [];
  for (const d of desmontar) d();
  desmontar = [];
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('depois de lançar, a Grade relê só a linha do militar (6.251)', () => {
  it('escalar à mão pede só a linha do militar e troca ela no lugar; a Grade inteira não é lida de novo', async () => {
    const nova = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')] });
    const { f, qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([nova]) } });
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12)]));
    expect(militaresPedidos(f)).toEqual([['m-CABO']]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
    // as outras linhas ficam como estavam (o mesmo objeto, sem trocar)
    expect(linhaNoCache(qc, 'm-SOUSA')).toBe(noCache(qc).grupos[0]!.linhas[1]);
    expect(linhaNoCache(qc, 'm-SOUSA')).toEqual(SOUSA);
    expect(noCache(qc).dias).toHaveLength(31);
  });

  it('lançar um serviço sem escala (o Saldo) pede só a linha dele; recusado, lê a Grade inteira', async () => {
    const nova = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-8')] });
    const { f, qc } = await abrirAGrade({ [`POST /api/unidades/${U}/alocacoes-sem-escala`]: { status: 201, corpo: { alocacaoId: 'a-8' } }, [ROTA_LINHAS]: { status: 200, corpo: relidas([nova]) } });
    await lancarSemEscala(qc, U, { militarId: 'm-CABO', data: dia(12), turnoId: 't-saldo' });
    await waitFor(() => expect(linhaNoCache(qc, 'm-CABO').dias[dia(12)]).toBeDefined());
    expect(militaresPedidos(f)).toEqual([['m-CABO']]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);

    const recusa = await abrirAGrade({ [`POST /api/unidades/${U}/alocacoes-sem-escala`]: { status: 409, corpo: { erro: 'Sem cota.' } } });
    await expect(lancarSemEscala(recusa.qc, U, { militarId: 'm-CABO', data: dia(12), turnoId: 't-saldo' })).rejects.toThrow('Sem cota.');
    await waitFor(() => expect(chamadasA(recusa.f, ROTA_GRADE)).toBe(2));
    expect(militaresPedidos(recusa.f)).toEqual([]);
  });

  it('remover pede só a linha de quem tinha a alocação (achado pela Grade que a tela guarda)', async () => {
    const nova = linha('m-SOUSA', 'SOUSA');
    const { f, qc } = await abrirAGrade({ 'DELETE /api/alocacoes/a-2': { status: 200, corpo: { ...ESCALA, remocaoId: 'r-1' } }, [ROTA_LINHAS]: { status: 200, corpo: relidas([nova]) } });
    const { remocaoId } = await removerAlocacao(qc, 'a-2');
    expect(remocaoId).toBe('r-1');
    await waitFor(() => expect(linhaNoCache(qc, 'm-SOUSA').dias).toEqual({}));
    expect(militaresPedidos(f)).toEqual([['m-SOUSA']]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('remover uma alocação que a tela não conhece (nenhuma Grade a tem) lê a Grade inteira', async () => {
    const { f, qc } = await abrirAGrade({ 'DELETE /api/alocacoes/a-desconhecida': { status: 200, corpo: { ...ESCALA, remocaoId: 'r-1' } } });
    await removerAlocacao(qc, 'a-desconhecida');
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    expect(militaresPedidos(f)).toEqual([]);
  });

  it('"tirar de lá e escalar aqui" (resolverChoque): a linha do militar é a única relida', async () => {
    const nova = linha('m-CABO', 'CABO', { [dia(12)]: [bloco('a-9')] });
    const { f, qc } = await abrirAGrade({
      'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: { ...ESCALA, desfazer: { alocacaoId: 'a-9', remocaoId: 'r-3', movida: null } } },
      [ROTA_LINHAS]: { status: 200, corpo: relidas([nova]) },
    });
    await escalarResolvendoChoque(qc, 'e-ord', U, { ...NOVA, resolverChoque: { alocacaoId: 'a-1' } });
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(12)]));
    expect(militaresPedidos(f)).toEqual([['m-CABO']]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('a troca por um militar livre relê as duas linhas: a de quem sai e a de quem entra', async () => {
    const f1 = linha('m-CABO', 'CABO');
    const l2 = linha('m-LIMA', 'LIMA', { [dia(10)]: [bloco('a-1')] });
    const { f, qc } = await abrirAGrade({ 'POST /api/alocacoes/a-1/trocar': { status: 200, corpo: { escalas: [{ escalaId: 'e-ord', mes: MES }] } }, [ROTA_LINHAS]: { status: 200, corpo: relidas([f1, l2]) } });
    await trocar(qc, 'a-1', { militarId: 'm-LIMA', turnoId: 't-a' });
    await waitFor(() => expect(linhaNoCache(qc, 'm-LIMA').dias[dia(10)]).toBeDefined());
    expect(linhaNoCache(qc, 'm-CABO').dias).toEqual({});
    expect(militaresPedidos(f)).toEqual([['m-CABO', 'm-LIMA']]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('a permuta (troca com quem já está escalado): as duas linhas mudam juntas, numa releitura só', async () => {
    const cabo = linha('m-CABO', 'CABO', { [dia(11)]: [bloco('a-2')] });
    const sousa = linha('m-SOUSA', 'SOUSA', { [dia(10)]: [bloco('a-1')] });
    const { f, qc } = await abrirAGrade({ 'POST /api/alocacoes/a-1/trocar': { status: 200, corpo: { escalas: [{ escalaId: 'e-ord', mes: MES }] } }, [ROTA_LINHAS]: { status: 200, corpo: relidas([cabo, sousa]) } });
    await trocar(qc, 'a-1', { comAlocacaoId: 'a-2' });
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(11)]));
    expect(Object.keys(linhaNoCache(qc, 'm-SOUSA').dias)).toEqual([dia(10)]);
    expect(militaresPedidos(f)).toEqual([['m-CABO', 'm-SOUSA']]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('a troca com uma alocação que a tela não conhece lê a Grade inteira', async () => {
    const { f, qc } = await abrirAGrade({ 'POST /api/alocacoes/a-1/trocar': { status: 200, corpo: { escalas: [] } } });
    await trocar(qc, 'a-1', { comAlocacaoId: 'a-desconhecida' });
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    expect(militaresPedidos(f)).toEqual([]);
  });

  it('uma troca recusada lê a Grade inteira (outra pessoa pode ter mexido)', async () => {
    const { f, qc } = await abrirAGrade({ 'POST /api/alocacoes/a-1/trocar': { status: 409, corpo: { erro: 'A escala mudou.' } } });
    await expect(trocar(qc, 'a-1', { militarId: 'm-LIMA', turnoId: 't-a' })).rejects.toThrow('A escala mudou.');
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    expect(militaresPedidos(f)).toEqual([]);
  });
});

describe('quando a Grade inteira continua sendo lida (6.251)', () => {
  it('uma linha que entra na Grade (o primeiro serviço de um externo) lê a Grade inteira', async () => {
    const externo = linha('m-EXT', 'EXT', { [dia(12)]: [bloco('a-9')] }, { externo: true });
    const { f, qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([externo], 'outras') } });
    await escalar(qc, 'e-ord', U, { ...NOVA, militarId: 'm-EXT' });
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    expect(militaresPedidos(f)).toEqual([['m-EXT']]);
  });

  it('uma linha que some (o último serviço removido de um externo) lê a Grade inteira', async () => {
    const externo = linha('m-EXT', 'EXT', { [dia(12)]: [bloco('a-9')] }, { externo: true });
    const { f, qc } = await abrirAGrade({ [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [...GRADE.grupos, { chave: 'outras', nome: 'Externos', linhas: [externo] }] } }, 'DELETE /api/alocacoes/a-9': { status: 200, corpo: { ...ESCALA, remocaoId: 'r-9' } }, [ROTA_LINHAS]: { status: 200, corpo: { grupos: [] } } });
    await removerAlocacao(qc, 'a-9');
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
  });

  it('uma linha que mudou de grupo lê a Grade inteira', async () => {
    const { f, qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([linha('m-CABO', 'CABO')], 'adm') } });
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
  });

  it('se a rota das linhas falha, lê a Grade inteira', async () => {
    const { f, qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 500, corpo: { erro: 'Falhou.' } } });
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
  });

  it('o Zerar e o afastamento que tira serviços leem a Grade inteira', async () => {
    const { f, qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/mes/2026-12/zerar': { status: 200, corpo: { escala: ESCALA, sairam: 3 } } });
    await zerarEscala(qc, 'e-ord', U, MES);
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    atualizarDepoisDaRemocao(qc);
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(3));
    expect(militaresPedidos(f)).toEqual([]);
  });

  // 6.279: o lote lê só a linha de quem foi mexido, e o mapa do lote fica como está
  it('o lote (escalar e remover no lote) relê só a linha do militar, sem a Grade inteira e sem invalidar o mapa do lote', async () => {
    const { f, qc } = await abrirAGrade({
      'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: { ...ESCALA, alocacaoId: 'a-9', movida: false } },
      'DELETE /api/alocacoes/a-1': { status: 200, corpo: { ...ESCALA, remocaoId: 'r-1' } },
      [ROTA_LINHAS]: { status: 200, corpo: relidas([CABO]) },
    });
    const chaveDoMapa = ['lote', 'e-ord', U, MES, 't-a', ''];
    qc.setQueryData(chaveDoMapa, { turnoId: 't-a' });
    await escalarNoLote(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(militaresPedidos(f)).toEqual([['m-CABO']]));
    await removerAlocacao(qc, 'a-1', { doLote: { militarId: 'm-CABO' } });
    await waitFor(() => expect(militaresPedidos(f)).toEqual([['m-CABO'], ['m-CABO']]));
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
    expect(qc.getQueryState(chaveDoMapa)!.isInvalidated).toBe(false);
  });

  it('uma gravação de fora do lote continua invalidando o mapa do lote', async () => {
    const { qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([CABO]) } });
    const chaveDoMapa = ['lote', 'e-ord', U, MES, 't-a', ''];
    qc.setQueryData(chaveDoMapa, { turnoId: 't-a' });
    await escalar(qc, 'e-ord', U, NOVA);
    expect(qc.getQueryState(chaveDoMapa)!.isInvalidated).toBe(true);
  });

  it('as gravações sem um militar certo (voltar ao turno, desfazer a resolução) leem a Grade inteira', async () => {
    const { f, qc } = await abrirAGrade({ 'POST /api/alocacoes/a-1/voltar-ao-turno': { status: 200, corpo: ESCALA }, 'POST /api/resolucoes/desfazer': { status: 200, corpo: ESCALA } });
    await voltarAoTurno(qc, 'a-1', { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' });
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    await desfazerResolucao(qc, { alocacaoId: 'a-9', remocaoId: null, justificativa: 'teste' } as never);
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(3));
    expect(militaresPedidos(f)).toEqual([]);
  });
});

describe('as Grades que a tela guarda (6.251)', () => {
  it('a Grade com as subordinadas aberta é relida no mesmo agrupamento; a outra, que só está guardada, fica marcada para ler inteira da próxima vez', async () => {
    const guardada = consultaGrade(U, MES, null);
    const { f, qc } = await abrirAGrade(
      { 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([CABO]) } },
      'unidade',
    );
    qc.setQueryData(guardada.queryKey, GRADE);
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(militaresPedidos(f)).toHaveLength(1));
    const chamada = new URL(String(f.mock.calls.find(([e]) => String(e).includes('/linhas'))![0]), 'http://localhost');
    expect(chamada.searchParams.get('abaixo')).toBe('1');
    expect(chamada.searchParams.get('agrupar')).toBe('unidade');
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
    expect(qc.getQueryState(guardada.queryKey)!.isInvalidated).toBe(true);
    expect(qc.getQueryState(consultaGrade(U, MES, 'unidade').queryKey)!.isInvalidated).toBe(false);
  });

  it('com a Grade só guardada (a tela está na Escala do mês ou no Efetivo por dia), nada é lido agora e ela fica marcada', async () => {
    const f = simularApi({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([CABO]) } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(chaveDaGrade, GRADE);
    await escalar(qc, 'e-ord', U, NOVA);
    expect(chamadasA(f, ROTA_GRADE)).toBe(0);
    expect(militaresPedidos(f)).toEqual([]);
    expect(qc.getQueryState(chaveDaGrade)!.isInvalidated).toBe(true);
  });

  it('o painel do dia, a busca e o painel do mês (sob a Grade) continuam sendo marcados para ler de novo', async () => {
    const { qc } = await abrirAGrade({ 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([CABO]) } });
    for (const chave of [['grade', 'dia', U, 'm-CABO', dia(10), null], ['grade', 'busca', U, MES, 'cabo'], ['grade', 'painel-do-mes', U, MES, false, 'previa']]) qc.setQueryData(chave, {});
    await escalar(qc, 'e-ord', U, NOVA);
    for (const chave of [['grade', 'dia', U, 'm-CABO', dia(10), null], ['grade', 'busca', U, MES, 'cabo'], ['grade', 'painel-do-mes', U, MES, false, 'previa']]) expect(qc.getQueryState(chave)!.isInvalidated, JSON.stringify(chave)).toBe(true);
  });
});

describe('dois lançamentos seguidos (6.251)', () => {
  it('no mesmo militar: a primeira resposta, que chega depois, não sobrescreve a da segunda', async () => {
    const primeira = trava();
    const depoisDaPrimeira = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')] });
    const depoisDasDuas = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')], [dia(13)]: [bloco('a-10')] });
    const rotas: Parameters<typeof simularApi>[0] = { 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([depoisDaPrimeira]), espera: primeira.espera } };
    const { f, qc } = await abrirAGrade(rotas);
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(militaresPedidos(f)).toHaveLength(1));
    // a segunda resposta sai logo; a primeira continua presa
    rotas[ROTA_LINHAS] = { status: 200, corpo: relidas([depoisDasDuas]) };
    await escalar(qc, 'e-ord', U, { ...NOVA, data: dia(13) });
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12), dia(13)]));
    primeira.soltar();
    await new Promise((r) => setTimeout(r, 30));
    expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12), dia(13)]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('em militares diferentes: a releitura da segunda pede os dois, e a primeira, que chega depois, é descartada sem deixar a linha do primeiro velha', async () => {
    const primeira = trava();
    const cabo = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')] });
    const lima = linha('m-LIMA', 'LIMA', { [dia(14)]: [bloco('a-11')] });
    const rotas: Parameters<typeof simularApi>[0] = { 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([cabo]), espera: primeira.espera } };
    const { f, qc } = await abrirAGrade(rotas);
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(militaresPedidos(f)).toHaveLength(1));
    rotas[ROTA_LINHAS] = { status: 200, corpo: relidas([cabo, lima]) };
    await escalar(qc, 'e-ord', U, { ...NOVA, militarId: 'm-LIMA', data: dia(14) });
    await waitFor(() => expect(linhaNoCache(qc, 'm-LIMA').dias[dia(14)]).toBeDefined());
    primeira.soltar();
    await new Promise((r) => setTimeout(r, 30));
    expect(militaresPedidos(f)).toEqual([['m-CABO'], ['m-CABO', 'm-LIMA']]);
    expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12)]);
    expect(linhaNoCache(qc, 'm-LIMA').dias[dia(14)]).toBeDefined();
  });

  it('a primeira resposta, que chega antes da segunda, é descartada: vale a da segunda, que tem os dois lançamentos', async () => {
    const p1 = trava();
    const p2 = trava();
    const depoisDaPrimeira = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')] });
    const depoisDasDuas = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')], [dia(13)]: [bloco('a-10')] });
    const rotas: Parameters<typeof simularApi>[0] = { 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([depoisDaPrimeira]), espera: p1.espera } };
    const { f, qc } = await abrirAGrade(rotas);
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(militaresPedidos(f)).toHaveLength(1));
    rotas[ROTA_LINHAS] = { status: 200, corpo: relidas([depoisDasDuas]), espera: p2.espera };
    await escalar(qc, 'e-ord', U, { ...NOVA, data: dia(13) });
    await waitFor(() => expect(militaresPedidos(f)).toHaveLength(2));
    // a primeira sai antes: sem a geração ela seria posta, e a segunda, que vem depois, seria descartada com a linha sem o segundo lançamento
    p1.soltar();
    await new Promise((r) => setTimeout(r, 30));
    expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10)]);
    p2.soltar();
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12), dia(13)]));
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('uma leitura inteira que já estava a caminho não é cancelada: ela recomeça depois do lançamento e traz o que a Grade tem', async () => {
    const lenta = trava();
    const nova = gradeCom([linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')] }), SOUSA, LIMA]);
    const rotas: Parameters<typeof simularApi>[0] = { 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([CABO]) } };
    const { f, qc } = await abrirAGrade(rotas);
    // uma leitura inteira (de outra invalidação) está presa, a caminho
    rotas[ROTA_GRADE] = { status: 200, corpo: GRADE, espera: lenta.espera };
    void qc.invalidateQueries({ queryKey: chaveDaGrade, exact: true });
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    // o lançamento chega com a leitura a caminho: ela recomeça (agora com a Grade de depois do lançamento) e as linhas não são pedidas
    rotas[ROTA_GRADE] = { status: 200, corpo: nova };
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(3));
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12)]));
    lenta.soltar();
    await new Promise((r) => setTimeout(r, 30));
    expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12)]);
    expect(militaresPedidos(f)).toEqual([]);
    expect(qc.getQueryState(chaveDaGrade)!.isInvalidated).toBe(false);
  });
});

describe('a Grade relê ao voltar à aba, depois de 1 minuto (6.254)', () => {
  const T0 = new Date('2026-12-17T15:00:00Z');
  const passar = (segundos: number) => vi.setSystemTime(new Date(Date.now() + segundos * 1000));
  /** Sai da aba e volta (o evento de foco da janela, que o TanStack ouve). */
  const sairEVoltar = () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  };
  beforeEach(() => {
    // só a data é falsa: a validade da Grade (60 s) anda sem esperar
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
  });
  const esperar = () => new Promise((r) => setTimeout(r, 40));

  it('trocar de aba e voltar em 10 s não pede nada', async () => {
    const { f } = await abrirAGrade({});
    passar(10);
    sairEVoltar();
    await esperar();
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('voltar depois de 2 minutos lê a Grade inteira, uma vez, e a tela fica com o que veio', async () => {
    const outra = gradeCom([linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(15)]: [bloco('a-7')] }), SOUSA, LIMA]);
    const rotas: Parameters<typeof simularApi>[0] = {};
    const { f, qc } = await abrirAGrade(rotas);
    passar(120);
    rotas[ROTA_GRADE] = { status: 200, corpo: outra };
    sairEVoltar();
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(15)]));
    // a leitura nova vale mais 60 s: voltar de novo logo em seguida não pede outra
    sairEVoltar();
    await esperar();
    expect(chamadasA(f, ROTA_GRADE)).toBe(2);
    expect(militaresPedidos(f)).toEqual([]);
  });

  it('a Grade só guardada (ninguém a olha) não é lida ao voltar à aba', async () => {
    const f = simularApi({ [ROTA_GRADE]: { status: 200, corpo: GRADE } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
    qc.mount();
    desmontar.push(() => qc.unmount());
    qc.setQueryData(chaveDaGrade, GRADE);
    passar(300);
    sairEVoltar();
    await esperar();
    expect(chamadasA(f, ROTA_GRADE)).toBe(0);
  });

  it('o que não é a Grade do mês (o painel do dia, a busca) não relê ao voltar à aba', async () => {
    const { f, qc } = await abrirAGrade({ [`GET /api/unidades/${U}/grade/${MES}/militares/m-CABO/dias/${dia(10)}`]: { status: 200, corpo: {} } });
    const dados = new QueryObserver(qc, { queryKey: ['grade', 'dia', U, 'm-CABO', dia(10), null], queryFn: () => fetch(`/api/unidades/${U}/grade/${MES}/militares/m-CABO/dias/${dia(10)}`).then((r) => r.json()) });
    aberturas.push(dados.subscribe(() => {}));
    await waitFor(() => expect(qc.getQueryState(['grade', 'dia', U, 'm-CABO', dia(10), null])?.status).toBe('success'));
    const antes = f.mock.calls.length;
    passar(300);
    sairEVoltar();
    await esperar();
    // só a Grade do mês foi pedida de novo
    const novas = f.mock.calls.slice(antes).map(([e]) => new URL(String(e), 'http://localhost').pathname);
    expect(novas).toEqual([`/api/unidades/${U}/grade/${MES}`]);
  });

  it('um lançamento em curso quando a pessoa volta: a leitura inteira, mais nova, vale mais que as linhas que chegam depois', async () => {
    const presa = trava();
    const velha = linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')] });
    const nova = gradeCom([linha('m-CABO', 'CABO', { [dia(10)]: [bloco('a-1')], [dia(12)]: [bloco('a-9')], [dia(13)]: [bloco('a-10')] }), SOUSA, LIMA]);
    const rotas: Parameters<typeof simularApi>[0] = { 'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: { status: 200, corpo: relidas([velha]), espera: presa.espera } };
    const { f, qc } = await abrirAGrade(rotas);
    await escalar(qc, 'e-ord', U, NOVA);
    await waitFor(() => expect(militaresPedidos(f)).toHaveLength(1));
    // a pessoa volta à aba com as linhas ainda a caminho: a Grade inteira vem, já com os dois lançamentos
    passar(120);
    rotas[ROTA_GRADE] = { status: 200, corpo: nova };
    sairEVoltar();
    await waitFor(() => expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12), dia(13)]));
    presa.soltar();
    await esperar();
    expect(Object.keys(linhaNoCache(qc, 'm-CABO').dias)).toEqual([dia(10), dia(12), dia(13)]);
    expect(chamadasA(f, ROTA_GRADE)).toBe(2);
  });
});
