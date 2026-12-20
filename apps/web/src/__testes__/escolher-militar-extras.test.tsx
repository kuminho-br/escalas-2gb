import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { nomeDoMes } from 'contratos';
import { dicaDosExtras, falaDosExtras } from '@/lib/extras-do-mes';
import { mesAtual } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.282 (item 240): o "Escolher militar" das vagas de PJES e de Diária mostra, no lugar do "Escolher", a barra da Grade com quantos serviços do tipo o militar já tirou no mês. Dados fictícios:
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


const pjes = (quantidade: number) => ({ extrasDoMes: { tipo: 'pjes', quantidade } });
const diaria = (quantidade: number) => ({ extrasDoMes: { tipo: 'diaria', quantidade } });
const DE_PJES = {
  aptos: [pessoa('costa', 'COSTA', 2, pjes(0)), pessoa('lima', 'LIMA', 3, pjes(1)), pessoa('souza', 'SOUZA', 4, pjes(3))],
  acumular: [acumulando('acum0', 'ACUMZERO', 5, pjes(1)), acumulando('acum2', 'ACUMDOIS', 6, pjes(2))],
  emChoque: [emChoque('choq0', 'CHOQZERO', 7, pjes(0)), emChoque('choq3', 'CHOQTRES', 8, pjes(2))],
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

describe('a barra de PJES ou de diárias no lugar do "Escolher" (6.282)', () => {
  it('numa vaga de PJES a linha mostra a barra com o número e não mostra "Escolher"; a largura é pelo maior', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).queryByText('Escolher')).toBeNull();
    const larguras = Object.fromEntries(['COSTA', 'LIMA', 'SOUZA'].map((n) => [n, within(within(dialogo).getByRole('button', { name: new RegExp(n) })).getByRole('img').querySelector<HTMLElement>('[data-barra]')!.style.width]));
    // o maior é o SOUZA, com 3 (o maior da lista inteira, dos quatro grupos: o acúmulo e o choque têm no máximo 2)
    expect(larguras.SOUZA).toBe('100%');
    expect(larguras.LIMA).toMatch(/^33\.3/);
    expect(larguras.COSTA).toBe('0%');
    expect(within(within(dialogo).getByRole('button', { name: /SOUZA/ })).getByRole('img')).toHaveTextContent('3');
  });

  it('a dica diz quantos e o mês, e numa vaga de Diária conta as diárias', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).getByRole('img', { name: `Tirou 3 PJES em ${nomeDoMes(MES)}` })).toBeInTheDocument();
    expect(within(dialogo).getByRole('img', { name: `Tirou 1 PJES em ${nomeDoMes(MES)}` })).toBeInTheDocument();
  });

  it('numa vaga de Diária: "Tirou 1 diária" e "Tirou 2 diárias"', async () => {
    const { dialogo } = await abrirVaga(DE_DIARIA);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).getByRole('img', { name: `Tirou 1 diária em ${nomeDoMes(MES)}` })).toBeInTheDocument();
    expect(within(dialogo).getByRole('img', { name: `Tirou 2 diárias em ${nomeDoMes(MES)}` })).toBeInTheDocument();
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
      expect(img.querySelector<HTMLElement>('[data-barra]')!.style.width).toBe('0%');
    }
  });

  it('a barra aparece também em Acumulando e em Em choque, e a ordem que o servidor mandou é a da tela', async () => {
    const { dialogo } = await abrirVaga(DE_PJES);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    expect(within(dialogo).getAllByRole('button').filter((b) => /COSTA|LIMA|SOUZA/.test(b.textContent ?? '')).map((b) => b.textContent?.match(/COSTA|LIMA|SOUZA/)![0])).toEqual(['COSTA', 'LIMA', 'SOUZA']);
    const acumulando = aba(dialogo, 'Acumulando');
    expect(acumulando.getByRole('button', { name: /ACUMDOIS/ })).toBeInTheDocument();
    expect(within(acumulando.getByRole('button', { name: /ACUMDOIS/ })).getByRole('img', { name: `Tirou 2 PJES em ${nomeDoMes(MES)}` })).toBeInTheDocument();
    // o botão continua dizendo "Acumular"
    expect(within(acumulando.getByRole('button', { name: /ACUMZERO/ })).getByText('Acumular')).toBeInTheDocument();
    const choque = aba(dialogo, 'Em choque');
    expect(choque.getByRole('img', { name: `Tirou 2 PJES em ${nomeDoMes(MES)}` })).toBeInTheDocument();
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
});
