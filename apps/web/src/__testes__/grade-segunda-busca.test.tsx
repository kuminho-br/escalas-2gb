import type { GradeDoMes, LinhaDaGrade } from 'contratos';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.97, Tarefa 4: a segunda caixa de busca da Grade ("Buscar outro militar"): mostra quem combina com a primeira OU com a segunda. Dezembro de 2026; nomes fictícios.
fixarHoje();

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const linha = (nomeGuerra: string, matricula: string): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula, jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
});
const GRADE: GradeDoMes = {
  mes: MES,
  dias: DIAS,
  grupos: [
    { chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('JOÃO', '100042-7'), linha('CABO', '100001-1')] },
    { chave: 'eq-bravo', nome: 'Bravo', linhas: [linha('BRAVO', '100077-3'), linha('ZULU', '100099-9')] },
  ],
};
function api() {
  return simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE } });
}
const nomes = () => [...document.querySelectorAll('tbody tr[data-militar] strong')].map((x) => x.textContent);

describe('grade geral: a segunda busca (6.97)', () => {
  it('a caixa "Buscar outro militar" fica ao lado da primeira', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const primeira = await screen.findByLabelText('Buscar militar');
    const segunda = screen.getByLabelText('Buscar outro militar');
    expect(segunda).not.toBe(primeira);
    expect(primeira.closest('div')!.parentElement).toBe(segunda.closest('div')!.parentElement);
  });

  it('com a segunda vazia, a Grade se comporta como antes', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.type(await screen.findByLabelText('Buscar militar'), 'cabo');
    await waitFor(() => expect(nomes()).toEqual(['CABO']));
  });

  it('a segunda busca soma: mostra quem combina com a primeira ou com a segunda (nome ou matrícula)', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.type(await screen.findByLabelText('Buscar militar'), 'joao');
    await userEvent.type(screen.getByLabelText('Buscar outro militar'), '0099');
    await waitFor(() => expect(nomes().sort()).toEqual(['JOÃO', 'ZULU']));
    // o grupo que fica sem ninguém some
    expect(document.querySelector('tr[data-grupo="eq-bravo"]')).not.toBeNull();
  });

  it('só com a segunda preenchida, ela sozinha filtra', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.type(await screen.findByLabelText('Buscar outro militar'), 'bravo');
    await waitFor(() => expect(nomes()).toEqual(['BRAVO']));
  });

  it('busca2 fica no endereço, e o endereço já abre com as duas', async () => {
    api();
    const router = abrir(`/grade?mes=${MES}`);
    await userEvent.type(await screen.findByLabelText('Buscar outro militar'), 'zulu');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ busca2: 'zulu' }));
  });

  it('o endereço com busca e busca2 abre com os dois campos preenchidos e a soma aplicada', async () => {
    api();
    abrir(`/grade?mes=${MES}&busca=cabo&busca2=zulu`);
    expect(await screen.findByLabelText('Buscar militar')).toHaveValue('cabo');
    expect(screen.getByLabelText('Buscar outro militar')).toHaveValue('zulu');
    await waitFor(() => expect(nomes().sort()).toEqual(['CABO', 'ZULU']));
  });

  it('nenhum combina: a frase de sempre', async () => {
    api();
    abrir(`/grade?mes=${MES}&busca=xx&busca2=yy`);
    expect(await screen.findByText('Ninguém com esse nome nas equipes escolhidas.')).toBeInTheDocument();
  });
});
