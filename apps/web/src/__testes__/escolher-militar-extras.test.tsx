import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { nomeDoMes } from 'contratos';
import { dicaDosExtras, extrasDaEscolha, falaDosExtras, maximosDosExtras } from '@/lib/extras-do-mes';
import { mesAtual } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.282 (item 240) e 6.286: o "Escolher militar" mostra, no lugar do "Escolher", a barra da Grade com quantos PJES ou quantas diárias o militar já tirou no mês, conforme o serviço da escolha (e não a vaga). Dados fictícios:
// uma escala de um dia, uma vaga de Combatente na ABT.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['JES'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES,
  dias: [{
    data: `${MES}-02`, diaDaSemana: 3, feriado: null, obrigatoriasVazias: 1, metasAbaixo: [],
    faixas: [{
      inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-jes', servicoId: 's2', servico: 'JES', cor: '#6E56A8', letra: 'A' }],
      guarnicoes: [{ guarnicaoId: 'g-abt', nome: 'ABT', viatura: null, prioridade: 1, completa: false, faltam: ['Falta 1 Combatente'], funcoes: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [] }] }],
      semPosto: [], removidos: [],
    }],
  }],
  resumo: { preenchidas: 0, obrigatorias: 1, obrigatoriasVazias: 1 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};
const servicos = [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES' }];
const pessoa = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto', servicos, ...extra });
const choque = { tipo: 'expediente', data: `${MES}-02`, podeResolver: false };
const emChoque = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ ...pessoa(id, nome, n, extra), servicos: [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES', choque }] });
const acumulando = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ alocacaoId: `a-${id}`, militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, vaga: 'Chefe de ABT', ...extra });


const JES = { servicoId: 's2', turnoId: 't-jes', nome: 'JES', tipoExtra: 'pjes' };
const PRONTO = { servicoId: 's1', turnoId: 't-pronto', nome: 'Pronto' };
const BIOMA = { servicoId: 's3', turnoId: 't-bioma', nome: 'Bioma', tipoExtra: 'diaria' };
const pjes = (quantidade: number) => ({ extrasDoMes: { pjes: quantidade }, servicos: [JES] });
const diaria = (quantidade: number) => ({ extrasDoMes: { diaria: quantidade }, servicos: [BIOMA] });
const emChoquePjes = (id: string, nome: string, n: number, quantidade: number) => ({ ...pessoa(id, nome, n), extrasDoMes: { pjes: quantidade }, servicos: [{ ...JES, choque }] });
const acumulandoPjes = (id: string, nome: string, n: number, quantidade: number) => ({ ...acumulando(id, nome, n), extrasDoMes: { pjes: quantidade }, tipoExtra: 'pjes' });
const DE_PJES = {
  aptos: [pessoa('costa', 'COSTA', 2, pjes(0)), pessoa('lima', 'LIMA', 3, pjes(1)), pessoa('souza', 'SOUZA', 4, pjes(3))],
  acumular: [acumulandoPjes('acum0', 'ACUMZERO', 5, 1), acumulandoPjes('acum2', 'ACUMDOIS', 6, 2)],
  emChoque: [emChoquePjes('choq0', 'CHOQZERO', 7, 0), emChoquePjes('choq3', 'CHOQTRES', 8, 2)],
  fora: [],
};
const DE_DIARIA = { ...DE_PJES, aptos: [pessoa('costa', 'COSTA', 2, diaria(1)), pessoa('lima', 'LIMA', 3, diaria(2))], acumular: [], emChoque: [] };
const SEM_EXTRAS = { aptos: [pessoa('zulu', 'ZULU', 2), pessoa('dantas', 'DANTAS', 3)], acumular: [], emChoque: [], fora: [] };

async function abrirVaga(candidatos: object, extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: candidatos },
    'POST /api/escalas/e1/alocacoes': { status: 201, corpo: { escalaId: 'e1', mes: MES } },
    ...extra,
  });
  abrir('/escala-do-mes');
  await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
  return { f, dialogo: await screen.findByRole('dialog', { name: 'Escolher militar' }) };
}
const aba = (dialogo: HTMLElement, titulo: string) => {
  fireEvent.mouseDown(within(dialogo).getByRole('tab', { name: new RegExp(`^${titulo} \\(\\d+\\)$`) }), { button: 0 });
  return within(within(dialogo).getByRole('tabpanel'));
};
const largura = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-barra]')!.style.width;
const mes = nomeDoMes(MES);

describe('a barra de PJES ou de diárias no lugar do "Escolher" (6.282)', () => {
  it('numa escolha de PJES a linha mostra a barra com o número e não mostra "Escolher"; a largura é pelo maior', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).queryByText('Escolher')).toBeNull();
    const larguras = Object.fromEntries(['COSTA', 'LIMA', 'SOUZA'].map((n) => [n, largura(within(dialogo).getByRole('button', { name: new RegExp(n) }))]));
    // o maior é o SOUZA, com 3 (o maior de PJES da lista inteira, dos quatro grupos: o acúmulo e o choque têm no máximo 2)
    expect(larguras.SOUZA).toBe('100%');
    expect(larguras.LIMA).toMatch(/^33\.3/);
    expect(larguras.COSTA).toBe('0%');
    expect(within(within(dialogo).getByRole('button', { name: /SOUZA/ })).getByRole('img')).toHaveTextContent('3');
  });

  it('a dica diz quantos e o mês', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).getByRole('img', { name: `Tirou 3 PJES em ${mes}` })).toBeInTheDocument();
    expect(within(dialogo).getByRole('img', { name: `Tirou 1 PJES em ${mes}` })).toBeInTheDocument();
  });

  it('numa escolha de Diária: "Tirou 1 diária" e "Tirou 2 diárias"', async () => {
    const { dialogo } = await abrirVaga(DE_DIARIA);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).getByRole('img', { name: `Tirou 1 diária em ${mes}` })).toBeInTheDocument();
    expect(within(dialogo).getByRole('img', { name: `Tirou 2 diárias em ${mes}` })).toBeInTheDocument();
  });

  it('o nome acessível da linha diz quem e quantos', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    const linha = await within(dialogo).findByRole('button', { name: /^Escolher SOUZA, tirou 3 PJES/ });
    // o resto continua sendo lido depois: a matrícula e a equipe
    expect(linha.textContent).toContain('100004-4');
    expect(linha.textContent).toContain('Alfa');
  });

  it('todos com zero: as barras vazias e o número 0', async () => {
    const { dialogo } = await abrirVaga({ ...DE_PJES, aptos: [pessoa('costa', 'COSTA', 2, pjes(0)), pessoa('lima', 'LIMA', 3, pjes(0))], acumular: [], emChoque: [] });
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    for (const img of within(dialogo).getAllByRole('img')) {
      expect(img).toHaveTextContent('0');
      expect(largura(img)).toBe('0%');
    }
  });

  it('a barra aparece também em Acumulando e em Em choque, e a ordem que o servidor mandou é a da tela', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).getAllByRole('button').filter((b) => /COSTA|LIMA|SOUZA/.test(b.textContent ?? '')).map((b) => b.textContent?.match(/COSTA|LIMA|SOUZA/)![0])).toEqual(['COSTA', 'LIMA', 'SOUZA']);
    const acumulando = aba(dialogo, 'Acumulando');
    expect(within(acumulando.getByRole('button', { name: /ACUMDOIS/ })).getByRole('img', { name: `Tirou 2 PJES em ${mes}` })).toBeInTheDocument();
    // o botão continua dizendo "Acumular"
    expect(within(acumulando.getByRole('button', { name: /ACUMZERO/ })).getByText('Acumular')).toBeInTheDocument();
    const choque = aba(dialogo, 'Em choque');
    expect(choque.getAllByRole('img', { name: `Tirou 2 PJES em ${mes}` })).toHaveLength(1);
  });

  it('quem não marcou o voluntariado: "Escalar mesmo assim" continua na frente do nome acessível, com os extras', async () => {
    const { dialogo } = await abrirVaga({ consideraVoluntariado: true, aptos: [pessoa('dantas', 'DANTAS', 3, { voluntario: false, ...pjes(2) })], acumular: [], emChoque: [], fora: [] });
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: 'Marcaram o voluntariado neste horário' }));
    expect(await within(dialogo).findByRole('button', { name: /^Escalar mesmo assim: DANTAS, tirou 2 PJES/ })).toBeInTheDocument();
  });

  it('sem extrasDoMes a linha é a de hoje: "Escolher" e nenhuma barra', async () => {
    const { dialogo } = await abrirVaga(SEM_EXTRAS);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(within(dialogo).getAllByText('Escolher')).toHaveLength(2);
    expect(within(dialogo).queryByRole('img')).toBeNull();
  });

  it('clicar na linha escolhe, como antes', async () => {
    const { f, dialogo } = await abrirVaga(DE_PJES);
    await userEvent.click(await within(dialogo).findByRole('button', { name: /^Escolher SOUZA/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toMatchObject({ militarId: 'm-souza' }));
  });
});

// 6.286: a barra segue o serviço da escolha (o tipo do turno escolhido na etiqueta), e não a vaga
describe('a barra segue o serviço da escolha (6.286)', () => {
  const doisServicos = (id: string, nome: string, n: number, extras: object) => ({ ...pessoa(id, nome, n), extrasDoMes: extras, servicos: [PRONTO, JES] });

  it('Pronto + JES, as duas escolhas: com o Pronto na etiqueta, "Escolher" e nenhuma barra; trocado para o JES, a barra de PJES', async () => {
    const { dialogo } = await abrirVaga({ aptos: [doisServicos('pj', 'PRONJES', 9, { pjes: 2 })], acumular: [], emChoque: [], fora: [] });
    const linha = await within(dialogo).findByRole('button', { name: /PRONJES/ });
    expect(within(linha).getByText('Escolher')).toBeInTheDocument();
    expect(within(linha).queryByRole('img')).toBeNull();
    expect(linha).not.toHaveAccessibleName(/tirou/);
    await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de PRONJES' }), 't-jes');
    const trocada = within(dialogo).getByRole('button', { name: /^Escolher PRONJES, tirou 2 PJES/ });
    expect(within(trocada).getByRole('img', { name: `Tirou 2 PJES em ${mes}` })).toBeInTheDocument();
    expect(within(trocada).queryByText('Escolher')).toBeNull();
    // de volta ao Pronto, a barra some
    await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de PRONJES' }), 't-pronto');
    expect(within(within(dialogo).getByRole('button', { name: /PRONJES/ })).queryByRole('img')).toBeNull();
  });

  it('só com o JES: a barra desde o início, sem trocar nada, mesmo numa faixa com o Pronto', async () => {
    const { dialogo } = await abrirVaga({ aptos: [pessoa('so', 'SOJES', 8, pjes(1)), { ...pessoa('pr', 'SOPRONTO', 7), servicos: [PRONTO] }], acumular: [], emChoque: [], fora: [] });
    const linha = await within(dialogo).findByRole('button', { name: /SOJES/ });
    expect(within(linha).getByRole('img', { name: `Tirou 1 PJES em ${mes}` })).toBeInTheDocument();
    expect(within(within(dialogo).getByRole('button', { name: /SOPRONTO/ })).getByText('Escolher')).toBeInTheDocument();
  });

  it('PJES + Diária: cada barra é do seu tipo, e o máximo também', async () => {
    const dois = (id: string, nome: string, n: number, extras: object) => ({ ...pessoa(id, nome, n), extrasDoMes: extras, servicos: [JES, BIOMA] });
    const { dialogo } = await abrirVaga({ aptos: [dois('a', 'AAA', 2, { pjes: 3, diaria: 1 }), dois('b', 'BBB', 3, { pjes: 1, diaria: 4 })], acumular: [], emChoque: [], fora: [] });
    const a = await within(dialogo).findByRole('button', { name: /AAA/ });
    const b = within(dialogo).getByRole('button', { name: /BBB/ });
    // com o JES na etiqueta: PJES, e o máximo é 3
    expect([largura(within(a).getByRole('img')), largura(within(b).getByRole('img'))]).toEqual(['100%', expect.stringMatching(/^33\.3/)]);
    await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de AAA' }), 't-bioma');
    const trocado = within(dialogo).getByRole('button', { name: /AAA/ });
    // com a Diária na etiqueta: diárias, e o máximo é 4 (o do tipo, e não o 3 dos PJES)
    expect(within(trocado).getByRole('img', { name: `Tirou 1 diária em ${mes}` })).toBeInTheDocument();
    expect(largura(within(trocado).getByRole('img'))).toBe('25%');
  });

  it('o máximo da barra só conta quem pode mostrar a barra daquele tipo: o PJES de quem só tem o Pronto não estica a de ninguém', async () => {
    const { dialogo } = await abrirVaga({ aptos: [{ ...pessoa('pr', 'SOPRONTO', 7, { extrasDoMes: { pjes: 10 } }), servicos: [PRONTO] }, pessoa('so', 'SOJES', 8, pjes(2))], acumular: [], emChoque: [], fora: [] });
    const linha = await within(dialogo).findByRole('button', { name: /SOJES/ });
    expect(largura(within(linha).getByRole('img'))).toBe('100%');
  });

  it('Acumulando num serviço de JES mostra a barra; acumulando no Pronto, só "Acumular"', async () => {
    const { dialogo } = await abrirVaga({
      aptos: [], emChoque: [], fora: [],
      acumular: [acumulandoPjes('j', 'ACUMJES', 5, 2), { ...acumulando('p', 'ACUMPRONTO', 6), extrasDoMes: { pjes: 2 } }],
    });
    const acumulando_ = aba(dialogo, 'Acumulando');
    expect(within(await acumulando_.findByRole('button', { name: /ACUMJES/ })).getByRole('img', { name: `Tirou 2 PJES em ${mes}` })).toBeInTheDocument();
    const pronto = acumulando_.getByRole('button', { name: /ACUMPRONTO/ });
    expect(within(pronto).queryByRole('img')).toBeNull();
    expect(within(pronto).getByText('Acumular')).toBeInTheDocument();
  });

  it('Em choque: a barra fica na linha do botão, à direita, e não na linha da unidade; sem botão, sozinha nessa linha', async () => {
    const comBotao = { ...emChoquePjes('cb', 'CHOQBOTAO', 4, 2), unidade: 'SPR / 2º GB', servicos: [{ ...JES, choque: { tipo: 'alocacao', alocacaoId: 'x1', servico: 'Pronto', data: `${MES}-02`, inicio: '08:00', fim: '20:00', escala: 'Ordinário', unidadeSigla: '1ª SB', podeResolver: true } }] };
    const semBotao = emChoquePjes('sb', 'CHOQSEMBOTAO', 5, 1);
    const { dialogo } = await abrirVaga({ aptos: [], acumular: [], emChoque: [comBotao, semBotao], fora: [] });
    const choque = aba(dialogo, 'Em choque');
    const comBotaoLi = (await choque.findByRole('button', { name: /Tirar de Pronto e escalar aqui/ })).closest('li')!;
    const linhaDoBotao = comBotaoLi.querySelector<HTMLElement>('[data-linha-da-acao]')!;
    expect(within(linhaDoBotao).getByRole('button', { name: /Tirar de Pronto e escalar aqui/ })).toBeInTheDocument();
    expect(within(linhaDoBotao).getByRole('img', { name: `Tirou 2 PJES em ${mes}` })).toBeInTheDocument();
    // a linha da unidade fica só com a unidade
    expect(within(comBotaoLi).getAllByRole('img')).toHaveLength(1);
    expect(within(comBotaoLi).getByText('SPR / 2º GB').parentElement!.querySelector('[role="img"]')).toBeNull();
    const semBotaoLi = choque.getByText('CHOQSEMBOTAO').closest('li')!;
    const sozinha = semBotaoLi.querySelector<HTMLElement>('[data-linha-da-acao]')!;
    expect(within(sozinha).queryByRole('button')).toBeNull();
    expect(within(sozinha).getByRole('img', { name: `Tirou 1 PJES em ${mes}` })).toBeInTheDocument();
  });

  it('Em choque com dois serviços: a barra é a do serviço que a placa mostra', async () => {
    const choqueB = { tipo: 'alocacao', alocacaoId: 'x2', servico: 'Pronto', data: `${MES}-02`, inicio: '08:00', fim: '20:00', escala: 'Ordinário', unidadeSigla: '1ª SB', podeResolver: true };
    // o primeiro serviço (o JES) não dá para resolver; o segundo (a Diária) dá: a placa mostra o segundo, e a barra é de diárias
    const dois = { ...pessoa('dc', 'DOISCHOQUES', 6), extrasDoMes: { pjes: 5, diaria: 2 }, servicos: [{ ...JES, choque }, { ...BIOMA, choque: choqueB }] };
    const { dialogo } = await abrirVaga({ aptos: [], acumular: [], emChoque: [dois], fora: [] });
    const painel = aba(dialogo, 'Em choque');
    const li = (await painel.findByText('DOISCHOQUES')).closest('li')!;
    expect(within(li).getByRole('img', { name: `Tirou 2 diárias em ${mes}` })).toBeInTheDocument();
    expect(within(li).queryByRole('img', { name: /PJES/ })).toBeNull();
  });
});

describe('as frases dos extras do mês', () => {
  it('a dica diz o tipo, a quantidade e o mês por extenso', () => {
    expect(dicaDosExtras({ tipo: 'pjes', quantidade: 1 }, '2026-12')).toBe('Tirou 1 PJES em dezembro');
    expect(dicaDosExtras({ tipo: 'diaria', quantidade: 0 }, '2026-12')).toBe('Tirou 0 diárias em dezembro');
    expect(dicaDosExtras({ tipo: 'diaria', quantidade: 2 }, '2026-01')).toBe('Tirou 2 diárias em janeiro');
  });
  it('a fala do leitor de tela', () => {
    expect(falaDosExtras({ tipo: 'diaria', quantidade: 1 })).toBe('tirou 1 diária');
    expect(falaDosExtras({ tipo: 'pjes', quantidade: 3 })).toBe('tirou 3 PJES');
  });
  it('a escolha dos extras: só o tipo do serviço escolhido, e só se o tipo veio', () => {
    expect(extrasDaEscolha({ pjes: 2, diaria: 1 }, 'diaria')).toEqual({ tipo: 'diaria', quantidade: 1 });
    expect(extrasDaEscolha({ pjes: 2 }, 'diaria')).toBeNull();
    expect(extrasDaEscolha({ pjes: 2 }, undefined)).toBeNull();
    expect(extrasDaEscolha(undefined, 'pjes')).toBeNull();
  });
  it('o máximo é por tipo', () => {
    expect(maximosDosExtras([{ extrasDoMes: { pjes: 3, diaria: 1 } }, { extrasDoMes: { pjes: 1, diaria: 4 } }, {}])).toEqual({ pjes: 3, diaria: 4 });
  });
});
