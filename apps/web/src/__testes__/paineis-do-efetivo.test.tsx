import type { GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { describe, expect, it } from 'vitest';
import { APAGADA_MIN, arrumarPaineis, colunasDaGrade, larguraDaApagada, larguraDaPlacaDoDia, larguraQuePrecisa, PADS_DA_APAGADA, PADS_DA_PLACA, PLACA_MIN } from '@/lib/paineis-do-efetivo';

// 6.281 (item 242) e 6.287 (itens 245 e 247): a arrumação dos painéis do Efetivo do dia pela largura. Janela das 00h às 08h do dia seguinte (1920 min). Nomes fictícios.
// O medidor dos testes: 8 px por letra, em qualquer estilo.
const medir = (t: string) => t.length * 8;
/** O selo do serviço: o texto, o quadradinho (7), o espaço (4), o recuo dos dois lados (12) e a borda (2). */
const seloDe = (nome: string) => medir(nome) + 7 + 4 + 12 + 2;
const J = { inicio: 0, fim: 1920 };
const aloc = (extra: object = {}) => ({ alocacaoId: 'a', escalaId: 'e1', acumuloId: null, inicio: '00:00', fim: '00:00', acumulaCom: [], ...extra });
type Ocupante = NonNullable<TrechoNoEfetivo['ocupante']>;
const ocupado = (inicio: number, fim: number, alocacoes = [aloc()], extra: Partial<Ocupante> = {}): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId: `m-${inicio}`, posto: 'Sd', nomeGuerra: 'ALFA', matricula: '100001-1', servico: { id: 's', nome: 'Pronto', cor: '#456789' }, motorista: false, cnh: [], acumulo: false, alocacoes, ...extra },
});
const apagadoDeAmanha = (inicio: number, fim: number, extra: Partial<Ocupante> = {}) => ocupado(inicio, fim, [aloc({ vaiParaODia: '2026-12-20' })], extra);
const vaga = (inicio: number, fim: number, opcional?: 'vaga' | 'linha'): TrechoNoEfetivo => ({ inicio, fim, ocupante: null, opcoes: [], ...(opcional ? { opcional } : {}) });
const g = (trechos: TrechoNoEfetivo[], guarnicaoId = 'g'): GuarnicaoNoEfetivo => ({
  guarnicaoId, nome: guarnicaoId, viatura: null, ordem: 1, ativada: true, horarios: [], faltas: [], alocados: 0,
  funcoes: [{ funcaoId: 'f', funcao: 'Motorista', minimo: 1, cnhExigida: null, linhas: [trechos] }],
});
const ocupanteDe = (t: TrechoNoEfetivo) => t.ocupante!;

describe('colunasDaGrade', () => {
  it('quantas colunas de 420 px (com vão de 16) cabem; uma só na tela estreita ou sem espaço', () => {
    expect(colunasDaGrade(1408, false)).toBe(3);
    expect(colunasDaGrade(1888, false)).toBe(4);
    expect(colunasDaGrade(900, false)).toBe(2);
    expect(colunasDaGrade(600, true)).toBe(1);
    expect(colunasDaGrade(300, false)).toBe(1);
  });
});

describe('larguraDaPlacaDoDia (item 247)', () => {
  const souza = (extra: Partial<Ocupante> = {}) => ocupanteDe(ocupado(0, 480, [aloc()], { posto: '1º Sgt', nomeGuerra: 'SOUZA', matricula: '100002-2', servico: { id: 's', nome: 'Saldo', cor: '#456789' }, ...extra }));
  it('o maior entre o nome, a linha da patente com o selo e a matrícula, mais os recuos da placa', () => {
    expect(PADS_DA_PLACA).toBe(15 + 4 + 2 + 4);
    // a patente, o espaço de 6 e o selo do serviço dividem a primeira linha
    expect(larguraDaPlacaDoDia(souza(), medir)).toBe(Math.max(8 * 5, 8 * 6 + 6 + seloDe('Saldo'), 8 * 8) + PADS_DA_PLACA);
  });
  it('a etiqueta longa alarga a placa: nem o selo nem a patente quebram', () => {
    const longa = souza({ servico: { id: 's', nome: 'Incendio Florestal (Bioma)', cor: '#456789' } });
    expect(larguraDaPlacaDoDia(longa, medir)).toBe(8 * 6 + 6 + seloDe('Incendio Florestal (Bioma)') + PADS_DA_PLACA);
  });
  it('com permuta, conta também a linha de quem saiu: o selo "Saiu", o espaço de 8 e o nome riscado', () => {
    const saiu = 8 * 4 + 12 + 4 + 12;
    const comPermuta = souza({ permutaDe: { posto: 'Cb', nomeGuerra: 'LIMA' } });
    expect(larguraDaPlacaDoDia(comPermuta, medir)).toBe(Math.max(8 * 6 + 6 + seloDe('Saldo'), saiu + 8 + 8 * 'Cb LIMA'.length) + PADS_DA_PLACA);
    // a permuta com nome comprido de quem saiu é a linha que manda
    const comprido = souza({ permutaDe: { posto: '2º Sgt', nomeGuerra: 'JULIO CEZAR (JULIO)' } });
    expect(larguraDaPlacaDoDia(comprido, medir)).toBe(saiu + 8 + 8 * '2º Sgt JULIO CEZAR (JULIO)'.length + PADS_DA_PLACA);
  });
  it('nunca fica abaixo de 118, nem com nome curto', () => {
    const curta = ocupanteDe(ocupado(0, 480, [aloc()], { posto: 'S', nomeGuerra: 'A', matricula: '', servico: { id: 's', nome: 'P', cor: '#456789' } }));
    expect(larguraDaPlacaDoDia(curta, medir)).toBe(PLACA_MIN);
  });
});

describe('larguraDaApagada (item 245)', () => {
  const julio = (extra: Partial<Ocupante> = {}) => ocupanteDe(apagadoDeAmanha(1440, 1920, { nomeGuerra: 'JULIO CEZAR (JULIO)', ...extra }));
  it('com 2 linhas, a menor largura em que a quebra por palavras cabe em 2 linhas', () => {
    expect(PADS_DA_APAGADA).toBe(8 + 11);
    // "JULIO CEZAR" (40 + 8 + 40) numa linha e "(JULIO)" na outra; com 87 px, o 2º trecho passa de 2 linhas
    expect(larguraDaApagada(julio({ matricula: '1' }), 2, medir)).toBe(88 + PADS_DA_APAGADA);
  });
  it('com 3 linhas dá uma largura menor ou igual, e nunca abaixo de 80', () => {
    const com3 = larguraDaApagada(julio({ matricula: '1' }), 3, medir);
    expect(com3).toBeLessThanOrEqual(larguraDaApagada(julio({ matricula: '1' }), 2, medir));
    // cada palavra numa linha: a mais larga é "(JULIO)" (56); com os recuos, 75, e o piso é o de 80
    expect(com3).toBe(APAGADA_MIN);
    expect(larguraDaApagada(ocupanteDe(apagadoDeAmanha(1440, 1920, { nomeGuerra: 'LIMA', matricula: '1', posto: 'S' })), 2, medir)).toBe(APAGADA_MIN);
  });
  it('a patente e a matrícula também contam', () => {
    // a matrícula (8 × 8 = 64) é maior que o nome quebrado em 2 linhas (56 + 19 = 75 < 83)
    expect(larguraDaApagada(julio({ matricula: '100001-1' }), 3, medir)).toBe(64 + PADS_DA_APAGADA);
  });
  it('uma palavra só, mais larga que qualquer limite: vale a palavra (nenhuma letra some)', () => {
    const palavra = julio({ nomeGuerra: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', matricula: '1' });
    expect(larguraDaApagada(palavra, 2, medir)).toBe(8 * 26 + PADS_DA_APAGADA);
    expect(larguraDaApagada(palavra, 3, medir)).toBe(8 * 26 + PADS_DA_APAGADA);
  });
});

describe('larguraQuePrecisa', () => {
  it('a placa do dia pelo próprio texto, no trecho mais curto, em proporção à janela, mais o rótulo e a moldura', () => {
    // ocupado das 04h às 08h (1440 a 1680 = 240 min): SOUZA... a placa do fixture mede 120; 120 × 1920 / 240 = 960; + 108 + 30
    const doDia = ocupado(1440, 1680);
    const minima = larguraDaPlacaDoDia(ocupanteDe(doDia), medir);
    expect(minima).toBe(Math.max(8 * 4, 8 * 2 + 6 + seloDe('Pronto'), 8 * 8) + PADS_DA_PLACA);
    expect(larguraQuePrecisa(g([doDia]), J, false, medir)).toBe(Math.ceil((minima * 1920) / 240 + 138));
    // na tela estreita o rótulo vai em cima da barra: fora da conta
    expect(larguraQuePrecisa(g([doDia]), J, true, medir)).toBe(Math.ceil((minima * 1920) / 240 + 30));
  });
  it('a placa apagada pelo próprio texto e a vaga, 56 px', () => {
    const apagada = apagadoDeAmanha(1440, 1920);
    expect(larguraQuePrecisa(g([apagada]), J, false, medir)).toBe(Math.ceil((larguraDaApagada(ocupanteDe(apagada), 2, medir) * 1920) / 480 + 138));
    expect(larguraQuePrecisa(g([vaga(0, 480)]), J, false, medir)).toBe(Math.ceil((56 * 1920) / 480 + 138));
  });
  it('a linha fina da função sem limite não conta', () => {
    expect(larguraQuePrecisa(g([vaga(0, 60, 'linha')]), J, false, medir)).toBe(138);
  });
  it('vale o trecho mais estreito de toda a guarnição', () => {
    const curto = ocupado(1440, 1920);
    expect(larguraQuePrecisa(g([ocupado(0, 1440), curto]), J, false, medir)).toBe(Math.ceil((larguraDaPlacaDoDia(ocupanteDe(curto), medir) * 1920) / 480 + 138));
  });
  it('as apagadas do painel têm uma largura só: vale a maior delas', () => {
    const curta = apagadoDeAmanha(1440, 1920, { nomeGuerra: 'LIMA', matricula: '1' });
    const comprida = apagadoDeAmanha(1440, 1920, { nomeGuerra: 'JULIO CEZAR (JULIO)', matricula: '1' });
    const delaSo = larguraQuePrecisa(g([comprida]), J, false, medir);
    // o painel das duas (em linhas diferentes da mesma função) precisa o mesmo que o da comprida sozinha
    const duas = { ...g([curta]), funcoes: [{ ...g([curta]).funcoes[0]!, linhas: [[curta], [comprida]] }] };
    expect(larguraQuePrecisa(duas, J, false, medir)).toBe(delaSo);
  });
  it('a apagada tem 3 linhas de nome quando alguma placa do dia da mesma função tem permuta, e 2 quando nenhuma tem', () => {
    const apagada = apagadoDeAmanha(1440, 1920, { nomeGuerra: 'JULIO CEZAR (JULIO)', matricula: '1' });
    const comum = ocupado(0, 1440, [aloc()], { nomeGuerra: 'X', matricula: '1', posto: 'S', servico: { id: 's', nome: 'P', cor: '#456789' } });
    const comPermuta = ocupado(0, 1440, [aloc()], { nomeGuerra: 'X', matricula: '1', posto: 'S', servico: { id: 's', nome: 'P', cor: '#456789' }, permutaDe: { posto: 'S', nomeGuerra: 'Y' } });
    const sem = larguraQuePrecisa(g([comum, apagada]), J, false, medir);
    const com = larguraQuePrecisa(g([comPermuta, apagada]), J, false, medir);
    expect(sem).toBe(Math.ceil((larguraDaApagada(ocupanteDe(apagada), 2, medir) * 1920) / 480 + 138));
    // com a permuta, o nome pode usar 3 linhas, e a placa do dia (1440 min) é quem manda no painel
    expect(com).toBe(Math.max(Math.ceil((larguraDaApagada(ocupanteDe(apagada), 3, medir) * 1920) / 480 + 138), Math.ceil((larguraDaPlacaDoDia(ocupanteDe(comPermuta), medir) * 1920) / 1440 + 138)));
    expect(com).toBeLessThan(sem);
  });
  it('vale nas duas pontas: a de ontem usa as mesmas contas da de amanhã', () => {
    const deOntem = ocupado(0, 480, [aloc({ vemDoDia: '2026-12-18' })], { nomeGuerra: 'JULIO CEZAR (JULIO)', matricula: '1' });
    expect(larguraQuePrecisa(g([deOntem]), J, false, medir)).toBe(Math.ceil((larguraDaApagada(ocupanteDe(deOntem), 2, medir) * 1920) / 480 + 138));
  });
});

describe('arrumarPaineis', () => {
  const curto = g([ocupado(1440, 1680)], 'curto');
  const largo = g([ocupado(480, 1920)], 'largo');
  const precisaDoCurto = larguraQuePrecisa(curto, J, false, medir);
  it('o menor número de colunas em que cabe; rola só quando nem todas bastam', () => {
    const a = arrumarPaineis([largo, curto], J, 1408, false, medir)!;
    expect(a.colunas).toBe(3);
    expect(a.paineis.get('largo')).toMatchObject({ span: 1, rola: false });
    expect(a.paineis.get('curto')).toMatchObject({ span: 3, rola: false });
    const b = arrumarPaineis([curto], J, 900, false, medir)!;
    expect(b.paineis.get('curto')).toEqual({ span: 2, rola: true, precisa: precisaDoCurto });
  });
  it('a placa de 1 hora (08h a 08h) precisa de quase 3 mil px: ocupa tudo e rola, mesmo em 1888 px', () => {
    const umaHora = g([ocupado(0, 60)], 'um');
    const r = arrumarPaineis([umaHora], J, 1888, false, medir)!;
    expect(r.paineis.get('um')).toMatchObject({ span: 4, rola: true });
  });
  it('sem largura medida ou sem janela, não arruma', () => {
    expect(arrumarPaineis([], J, null, false, medir)).toBeNull();
    expect(arrumarPaineis([], null, 1408, false, medir)).toBeNull();
  });
});
