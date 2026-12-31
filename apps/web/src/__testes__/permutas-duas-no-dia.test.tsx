import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, Permuta } from 'contratos';
import { describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.231: no modo Permutas da Grade, um dia com duas permutas diferentes abre cada uma pelo seu quadradinho (como o Remover do lote, 6.187), e os quadradinhos ganham o vão. Dados fictícios, dezembro de 2026.
fixarHoje();

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null, ...extra });
const doB = { letra: 'B', inicio: '20:00', fim: '08:00' };
const linha = (nome: string, posto: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto, nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const P20 = { id: 'p-20', numero: '20/2026' };
const P21 = { id: 'p-21', numero: '21/2026' };
const P22 = { id: 'p-22', numero: '22/2026' };
const P23 = { id: 'p-23', numero: '23/2026' };
const P24 = { id: 'p-24', numero: '24/2026' };
const P25 = { id: 'p-25', numero: '25/2026' };
const P26 = { id: 'p-26', numero: '26/2026' };
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{
    chave: 'eq', nome: 'Alfa',
    linhas: [
      // COSTA: no dia 12 as permutas 20 (no A) e 21 (no B); no dia 15 as duas pontas da 22 (A e B, a mesma permuta); no dia 18 um serviço sem permuta
      linha('COSTA', 'SD', {
        [`${MES}-12`]: [bloco('a-c12a', { permuta: P20 }), bloco('a-c12b', { ...doB, permuta: P21 })],
        [`${MES}-15`]: [bloco('a-c15a', { permuta: P22 }), bloco('a-c15b', { ...doB, permuta: P22 })],
        [`${MES}-18`]: [bloco('a-c18')],
      }),
      // dia 20: a 23 (pendente, no A) e a 20 (autorizada, no B); dia 22: três serviços, dois em permutas diferentes
      linha('FARIAS', 'SD', {
        [`${MES}-20`]: [bloco('a-f20a', { permuta: P23 }), bloco('a-f20b', { ...doB, permuta: P24 })],
        [`${MES}-22`]: [bloco('a-f22a', { permuta: P25 }), bloco('a-f22b', { ...doB, permuta: P26 }), bloco('a-f22c', { letra: 'C', inicio: '08:00', fim: '08:00' })],
      }),
      linha('DIAS', 'SD', { [`${MES}-03`]: [bloco('a-d3', { permuta: P20 })] }),
      linha('EVA', 'CB', { [`${MES}-04`]: [bloco('a-e4', { ...doB, permuta: P21 })] }),
    ],
  }],
};
const item = (alocacaoId: string, deixa: string, assume: string, data: string, letra = 'A'): Permuta['itens'][0] => ({
  alocacaoId, data, letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00', servico: 'Pronto', cor: '#2F8F5B', deixa: { militarId: `m-${deixa}`, nome: `SD ${deixa}` }, assume: { militarId: `m-${assume}`, nome: `SD ${assume}` }, vaga: 'Auxiliar da ABT',
});
const permuta = (id: string, numero: string, itens: Permuta['itens']): Permuta => ({
  id, numero, situacao: 'autorizada', motivo: 'Curso.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-27T13:12:00Z', decididaPor: '2º TEN MARQUES', decididaEm: '2026-11-27T18:40:00Z', motivoDaRecusa: null, numeroSei: null, avisos: [], unidade: { id: 'u-1sb', sigla: '1ª SB' }, itens,
});
const PERMUTAS: Permuta[] = [
  permuta('p-20', '20/2026', [item('a-c12a', 'COSTA', 'DIAS', `${MES}-12`), item('a-d3', 'DIAS', 'COSTA', `${MES}-03`)]),
  permuta('p-21', '21/2026', [item('a-c12b', 'COSTA', 'EVA', `${MES}-12`, 'B'), item('a-e4', 'EVA', 'COSTA', `${MES}-04`, 'B')]),
  { ...permuta('p-23', '23/2026', [item('a-f20a', 'FARIAS', 'DIAS', `${MES}-20`), item('a-x1', 'DIAS', 'FARIAS', `${MES}-02`)]), situacao: 'aguardando_aprovacao', decididaPor: null, decididaEm: null },
  permuta('p-24', '24/2026', [item('a-f20b', 'FARIAS', 'DIAS', `${MES}-20`, 'B'), item('a-x2', 'DIAS', 'FARIAS', `${MES}-02`, 'B')]),
  permuta('p-25', '25/2026', [item('a-f22a', 'FARIAS', 'DIAS', `${MES}-22`), item('a-x3', 'DIAS', 'FARIAS', `${MES}-02`)]),
  permuta('p-26', '26/2026', [item('a-f22b', 'FARIAS', 'DIAS', `${MES}-22`, 'B'), item('a-x4', 'DIAS', 'FARIAS', `${MES}-02`, 'B')]),
  permuta('p-22', '22/2026', [item('a-c15a', 'COSTA', 'DIAS', `${MES}-15`), item('a-c15b', 'DIAS', 'COSTA', `${MES}-15`, 'B')]),
];

function entrar(eu: EuDaApi = EU_EXEMPLO) {
  simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/u-1sb/permutas`]: { status: 200, corpo: PERMUTAS },
  });
  abrir(`/grade?mes=${MES}`);
}
const ligarModo = async () => userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
const celula = (nome: string, dia: number, papel: 'button' | 'group' = 'button') => screen.getByRole(papel, { name: new RegExp(`${nome}, dia ${dia}:`) });
const quadradinho = (nome: string, dia: number, letra: string) => within(celula(nome, dia, 'group')).getByRole('button', { name: new RegExp(`Pronto ${letra} do dia ${dia}: permuta nº`) });

describe('duas permutas no mesmo dia, no modo Permutas da Grade (6.231)', () => {
  it('clicar no A abre a permuta do A; clicar no B, a do B; o contorno fica só no quadradinho certo', async () => {
    entrar();
    await ligarModo();
    await screen.findByRole('group', { name: /COSTA, dia 12:/ });
    // a célula do dia vira um grupo (botão não vai dentro de botão); cada quadradinho é um botão com o número da sua permuta
    expect(screen.queryByRole('button', { name: /COSTA, dia 12:/ })).toBeNull();
    const a = quadradinho('COSTA', 12, 'A');
    const b = quadradinho('COSTA', 12, 'B');
    expect(a).toHaveAccessibleName('Pronto A do dia 12: permuta nº 20/2026');
    expect(b).toHaveAccessibleName('Pronto B do dia 12: permuta nº 21/2026');

    await userEvent.click(a);
    expect(await screen.findByRole('complementary', { name: 'Permuta 20/2026' })).toBeInTheDocument();
    await waitFor(() => expect(a).toHaveAttribute('data-par'));
    expect(b).not.toHaveAttribute('data-par');

    await userEvent.click(b);
    expect(await screen.findByRole('complementary', { name: 'Permuta 21/2026' })).toBeInTheDocument();
    await waitFor(() => expect(b).toHaveAttribute('data-par'));
    expect(a).not.toHaveAttribute('data-par');
    // o par da 21 é o do EVA no dia 4, e o da 20 (DIAS, dia 3) não fica contornado
    expect(celula('EVA', 4).querySelector('[data-par]')).not.toBeNull();
    expect(celula('DIAS', 3).querySelector('[data-par]')).toBeNull();
  });

  it('pelo teclado, a seta chega ao segundo quadradinho e o Enter abre a permuta dele (6.314: a Grade é uma parada só do Tab; Enter na célula entra nos quadradinhos)', async () => {
    entrar();
    await ligarModo();
    const a = await waitFor(() => quadradinho('COSTA', 12, 'A'));
    a.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(quadradinho('COSTA', 12, 'B')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('complementary', { name: 'Permuta 21/2026' })).toBeInTheDocument();
  });

  it('os dois quadradinhos na mesma permuta: o dia continua sendo um botão e abre a permuta', async () => {
    entrar();
    await ligarModo();
    const dia = await waitFor(() => celula('COSTA', 15));
    expect(within(dia).queryAllByRole('button')).toHaveLength(0);
    await userEvent.click(dia);
    expect(await screen.findByRole('complementary', { name: 'Permuta 22/2026' })).toBeInTheDocument();
  });

  it('um serviço só na permuta, ou sem permuta: o dia continua sendo um botão (o sem permuta não faz nada)', async () => {
    entrar();
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('DIAS', 3)));
    expect(await screen.findByRole('complementary', { name: 'Permuta 20/2026' })).toBeInTheDocument();
    await userEvent.click(celula('COSTA', 18));
    expect(screen.getByRole('complementary', { name: 'Permuta 20/2026' })).toBeInTheDocument();
  });

  it('fora do modo Permutas o dia é um botão só, com os dois quadradinhos dentro, e abre o painel do dia', async () => {
    entrar();
    const dia = await waitFor(() => celula('COSTA', 12));
    expect(within(dia).queryAllByRole('button')).toHaveLength(0);
    expect(dia.className).not.toMatch(/gap-1\.5/);
    await userEvent.click(dia);
    // o clique escolhe a célula (o painel do dia abre por ela)
    await waitFor(() => expect(celula('COSTA', 12)).toHaveAttribute('data-escolhida'));
    expect(screen.queryByRole('complementary', { name: /^Permuta/ })).toBeNull();
  });

  it('o vão: nos dias com mais de um quadradinho e alguma permuta, os quadradinhos se afastam e a marca entra; a largura da coluna não muda', async () => {
    entrar();
    // fora do modo, o dia 12 não tem vão
    const fora = await waitFor(() => celula('COSTA', 12));
    expect(fora.className).not.toMatch(/gap-1\.5/);
    expect(fora.querySelector('[data-permuta]')!.className).toMatch(/-right-\[5px\]/);
    await ligarModo();
    const grupo = await screen.findByRole('group', { name: /COSTA, dia 12:/ });
    expect(grupo.className).toMatch(/gap-1\.5/);
    expect(grupo.className).toMatch(/min-w-12/);
    expect(grupo.querySelector('[data-permuta]')!.className).toMatch(/-right-\[3px\]/);
    // três serviços (dia 22 do FARIAS): sem vão, para a coluna não crescer mais do que já cresce; mas cada permuta diferente ainda abre pelo quadradinho dela
    expect(celula('FARIAS', 22, 'group').className).not.toMatch(/gap-1\.5/);
    // a mesma permuta nas duas pontas (dia 15) também ganha o vão; um serviço só (dia 18, dia 3 do DIAS), não
    expect(celula('COSTA', 15).className).toMatch(/gap-1\.5/);
    expect(celula('COSTA', 18).className).not.toMatch(/gap-1\.5/);
    expect(celula('DIAS', 3).className).not.toMatch(/gap-1\.5/);
    expect(celula('DIAS', 3).querySelector('[data-permuta]')!.className).toMatch(/-right-\[5px\]/);
  });

  it('no celular a área de toque do quadradinho cresce (um pseudo-elemento), sem crescer o desenho nem a coluna', async () => {
    entrar();
    await ligarModo();
    const a = await waitFor(() => quadradinho('COSTA', 12, 'A'));
    expect(a.className).toMatch(/max-md:after:-inset-x-\[3px\]/);
    expect(a.className).toMatch(/max-md:after:-inset-y-\[5px\]/);
    expect(a.className).not.toMatch(/max-md:w-7|max-md:h-7/);
    expect(a.className).toMatch(/w-5/);
    expect(a.className).toMatch(/focus-visible:ring-2/);
  });

  it('a permuta que ainda espera a aprovação diz "pendente" no nome do quadradinho, e abre a dela', async () => {
    entrar();
    await ligarModo();
    await screen.findByRole('group', { name: /FARIAS, dia 20:/ });
    const a = quadradinho('FARIAS', 20, 'A');
    expect(a).toHaveAccessibleName('Pronto A do dia 20: permuta nº 23/2026, pendente');
    expect(quadradinho('FARIAS', 20, 'B')).toHaveAccessibleName('Pronto B do dia 20: permuta nº 24/2026');
    await userEvent.click(a);
    expect(await screen.findByRole('complementary', { name: 'Permuta 23/2026' })).toBeInTheDocument();
  });

  it('três serviços no dia, dois deles em permutas diferentes: cada quadradinho abre a sua e o terceiro (sem permuta) não faz nada', async () => {
    entrar();
    await ligarModo();
    await screen.findByRole('group', { name: /FARIAS, dia 22:/ });
    const grupo = within(celula('FARIAS', 22, 'group'));
    expect(grupo.getAllByRole('button')).toHaveLength(2);
    await userEvent.click(grupo.getByRole('button', { name: /^Pronto B do dia 22/ }));
    expect(await screen.findByRole('complementary', { name: 'Permuta 26/2026' })).toBeInTheDocument();
  });
});
