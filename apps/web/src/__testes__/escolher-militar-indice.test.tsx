import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { nomeDoMes } from 'contratos';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.320 (item 272): no "Escolher militar" de uma vaga de PJES ou Diária, cada candidato mostra, antes da barra, o índice do voluntariado ("4,0") e as horas ("96h · 32h"): as marcadas no mês e as que caem em dias
// vermelhos. Só onde a barra aparece. A ordem da lista é a da API. Dados fictícios: uma escala de um dia, uma vaga de Combatente na ABT (o mesmo cenário do `escolher-militar-extras`).
const MES = mesAtual();
const mes = nomeDoMes(MES);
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
const JES = { servicoId: 's2', turnoId: 't-jes', nome: 'JES', tipoExtra: 'pjes' };
const PRONTO = { servicoId: 's1', turnoId: 't-pronto', nome: 'Pronto' };
const choque = { tipo: 'expediente', data: `${MES}-02`, podeResolver: false };
/** 96 h marcadas, 32 h delas em dias vermelhos, 24 h escaladas: o índice é 4,0. */
const V4 = { marcado: 96 * 60, emDiasVermelhos: 32 * 60, escalado: 24 * 60 };
const pessoa = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({
  militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto', servicos: [JES], extrasDoMes: { pjes: 1 }, voluntariadoDoMes: V4, ...extra,
});
const emChoque = (id: string, nome: string, n: number) => ({ ...pessoa(id, nome, n), servicos: [{ ...JES, choque }] });
const acumulando = (id: string, nome: string, n: number) => ({
  alocacaoId: `a-${id}`, militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, vaga: 'Chefe de ABT', extrasDoMes: { pjes: 1 }, tipoExtra: 'pjes', voluntariadoDoMes: V4,
});
const DOS_QUATRO = {
  aptos: [pessoa('costa', 'COSTA', 2), pessoa('ext', 'EXTERNO', 3, { externo: true })],
  acumular: [acumulando('acum', 'ACUMDOIS', 5)],
  emChoque: [emChoque('choq', 'CHOQDOIS', 7)],
  fora: [],
};

async function abrirVaga(candidatos: object) {
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: candidatos },
  });
  abrir('/escala-do-mes');
  await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
  return await screen.findByRole('dialog', { name: 'Escolher militar' });
}
const aba = (dialogo: HTMLElement, titulo: string) => {
  fireEvent.mouseDown(within(dialogo).getByRole('tab', { name: new RegExp(`^${titulo} \\(\\d+\\)$`) }), { button: 0 });
  return within(within(dialogo).getByRole('tabpanel'));
};
const DICA = new RegExp(`^Índice 4,0: 96 h de voluntariado ÷ 24 h escaladas em PJES e Diária em ${mes}\\. 32 h em dias vermelhos \\(fins de semana e feriados\\)\\.$`);

describe('o índice do voluntariado e as horas antes da barra (6.320)', () => {
  it('o índice e as horas aparecem antes da barra, na mesma linha, nos quatro grupos', async () => {
    const dialogo = await abrirVaga(DOS_QUATRO);
    await within(dialogo).findByRole('button', { name: /COSTA/ });
    for (const [titulo, nome] of [['Da unidade', 'COSTA'], ['Externos', 'EXTERNO'], ['Acumulando', 'ACUMDOIS'], ['Em choque', 'CHOQDOIS']] as const) {
      const painel = aba(dialogo, titulo);
      const linha = painel.getByText(nome).closest('li')!;
      const indice = within(linha).getByRole('img', { name: DICA });
      expect(indice, titulo).toHaveTextContent('4,0');
      expect(indice, titulo).toHaveTextContent('96h · 32h');
      // a barra (a outra imagem da linha) vem depois do índice, no mesmo contêiner
      const barra = within(linha).getByRole('img', { name: `Tirou 1 PJES em ${mes}` });
      expect(indice.compareDocumentPosition(barra) & Node.DOCUMENT_POSITION_FOLLOWING, titulo).toBeTruthy();
      expect(indice.parentElement, titulo).toBe(barra.parentElement);
    }
  });

  it('em tela estreita o grupo do índice, das horas e da barra quebra de linha, e as horas nunca somem', async () => {
    const dialogo = await abrirVaga({ ...DOS_QUATRO, aptos: [pessoa('costa', 'COSTA', 2, { servicos: [{ ...JES, nome: 'PJES Defensoria' }, JES] })] });
    const linha = (await within(dialogo).findByText('COSTA')).closest('li')!;
    const indice = within(linha).getByRole('img', { name: DICA });
    const grupo = indice.parentElement!;
    // o grupo cabe no cartão (não passa do espaço antes da etiqueta do serviço) e, se não couber, o que sobra desce para a linha de baixo
    expect(grupo).toHaveClass('flex-wrap', 'max-w-full', 'min-w-0');
    expect(grupo.parentElement).toHaveClass('max-w-full', 'min-w-0');
    // o próprio índice também quebra (as horas descem para baixo do número) e as horas continuam visíveis, nunca escondidas
    expect(indice).toHaveClass('flex-wrap', 'max-w-full');
    const horas = within(indice).getByText('96h · 32h');
    expect(horas.className).not.toMatch(/hidden|sr-only|invisible/);
    expect(indice.className).not.toMatch(/hidden|sr-only|invisible/);
  });

  it('o nome do cartão inclui a dica', async () => {
    const dialogo = await abrirVaga(DOS_QUATRO);
    const cartao = await within(dialogo).findByRole('button', { name: /Índice 4,0/ });
    expect(cartao).toHaveAccessibleName(/COSTA/);
    expect(cartao).toHaveAccessibleName(/96 h de voluntariado ÷ 24 h escaladas em PJES e Diária/);
  });

  it('sem hora escalada, a dica diz que a conta divide por 1', async () => {
    const dialogo = await abrirVaga({ ...DOS_QUATRO, aptos: [pessoa('costa', 'COSTA', 2, { voluntariadoDoMes: { marcado: 96 * 60, emDiasVermelhos: 32 * 60, escalado: 0 } })], acumular: [], emChoque: [] });
    const indice = await within(dialogo).findByRole('img', { name: `Índice 96,0: 96 h de voluntariado, sem horas escaladas em PJES e Diária em ${mes} (a conta divide por 1). 32 h em dias vermelhos (fins de semana e feriados).` });
    expect(indice).toHaveTextContent('96,0');
  });

  it('sem voluntariado nenhum, 0,0 e 0h · 0h (sem erro de divisão)', async () => {
    const dialogo = await abrirVaga({ ...DOS_QUATRO, aptos: [pessoa('zero', 'ZERO', 2, { voluntariadoDoMes: { marcado: 0, emDiasVermelhos: 0, escalado: 0 } })], acumular: [], emChoque: [] });
    const indice = await within(dialogo).findByRole('img', { name: /^Índice 0,0: 0 h de voluntariado, sem horas escaladas/ });
    expect(indice).toHaveTextContent('0,0');
    expect(indice).toHaveTextContent('0h · 0h');
  });

  it('sem a barra, sem o índice: na faixa mista, com o Pronto na etiqueta não há nenhum dos dois; trocando para o JES, os dois aparecem', async () => {
    const dialogo = await abrirVaga({ aptos: [pessoa('pj', 'PRONJES', 9, { servicos: [PRONTO, JES] })], acumular: [], emChoque: [], fora: [] });
    const linha = await within(dialogo).findByRole('button', { name: /PRONJES/ });
    expect(within(linha).queryByRole('img')).toBeNull();
    expect(linha).not.toHaveAccessibleName(/Índice/);
    await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de PRONJES' }), 't-jes');
    const trocada = within(dialogo).getByRole('button', { name: /PRONJES/ });
    expect(within(trocada).getByRole('img', { name: DICA })).toBeInTheDocument();
    expect(within(trocada).getByRole('img', { name: `Tirou 1 PJES em ${mes}` })).toBeInTheDocument();
    await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de PRONJES' }), 't-pronto');
    expect(within(within(dialogo).getByRole('button', { name: /PRONJES/ })).queryByRole('img')).toBeNull();
  });

  it('o candidato sem o campo (uma resposta de antes) mostra só a barra', async () => {
    const dialogo = await abrirVaga({ aptos: [pessoa('velho', 'VELHO', 2, { voluntariadoDoMes: undefined })], acumular: [], emChoque: [], fora: [] });
    const linha = await within(dialogo).findByRole('button', { name: /VELHO/ });
    expect(within(linha).getByRole('img', { name: `Tirou 1 PJES em ${mes}` })).toBeInTheDocument();
    expect(within(linha).getAllByRole('img')).toHaveLength(1);
  });

  it('a ordem da lista é a da API, qualquer que seja o índice', async () => {
    const v = (marcado: number, escalado: number) => ({ marcado: marcado * 60, emDiasVermelhos: 0, escalado: escalado * 60 });
    // o servidor manda por quem tirou menos PJES; os índices (40, 0, 0,5 e 2,7) não seguem essa ordem
    const dialogo = await abrirVaga({
      aptos: [
        pessoa('a', 'OA0', 2, { extrasDoMes: { pjes: 0 }, voluntariadoDoMes: v(40, 0) }),
        pessoa('c', 'OC1', 3, { extrasDoMes: { pjes: 1 }, voluntariadoDoMes: v(0, 8) }),
        pessoa('b', 'OB2', 4, { extrasDoMes: { pjes: 2 }, voluntariadoDoMes: v(8, 16) }),
        pessoa('d', 'OD3', 5, { extrasDoMes: { pjes: 3 }, voluntariadoDoMes: v(64, 24) }),
      ],
      acumular: [], emChoque: [], fora: [],
    });
    await within(dialogo).findByRole('button', { name: /OA0/ });
    const ordem = within(dialogo).getAllByRole('button').map((b) => b.textContent?.match(/O[ABCD][0-3]/)?.[0]).filter(Boolean);
    expect(ordem).toEqual(['OA0', 'OC1', 'OB2', 'OD3']);
  });
});
