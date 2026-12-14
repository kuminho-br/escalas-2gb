import type { FichaMilitar, ListaDoPeculio, MeuVoluntariado } from 'contratos';
import { somarMeses } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { Rastreio } from '@/componentes/militares/Rastreio';
import { situacaoInteira } from '@/lib/linha-do-tempo-militar';
import { resumoDaLotacao } from '@/lib/militares';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.114: a API manda o rótulo da lotação (6.92) já pronto e o site só o escreve, em todo lugar onde ele aparece. Nomes e unidades fictícios (D7).
afterEach(() => {
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
});

type Periodo = FichaMilitar['rastreio'][number];
const periodo = (n: number, desde: string, ate: string | null, lotacao: string): Periodo => ({
  id: `r${n}`, unidadeId: `u-${n}`, lotacao, equipe: null, jornada: 'adm', quadro: 'QBMG', situacao: 'Ativa', desde, ate, alteradoPor: null, alteradoEm: null, podeMexer: false,
});

describe('a ficha completa: o histórico de lotação', () => {
  // as duas "8ª SB" (uma debaixo de cada grupamento) e a "9ª SB" extinta saem com o grupamento de cima, e a DivOp não aparece
  const PERIODOS = [periodo(3, '2022-01-01', null, '8ª SB / 2º GB'), periodo(2, '2021-01-01', '2021-12-31', '8ª SB / 3º GB'), periodo(1, '2020-01-01', '2020-12-31', '9ª SB / 2º GB')];
  const ficha = { id: 'm1', postoGradId: 'p1', rastreio: PERIODOS, afastamentos: [], podeEditar: { peculio: false, escala: false } } as unknown as FichaMilitar;

  it('o quadro "Hoje" e a linha do tempo escrevem o rótulo que veio, sem montar a sigla por conta própria', async () => {
    render(<Rastreio ficha={ficha} unidadeId="u-3" />);
    await userEvent.click(screen.getByRole('button', { name: /Histórico de rastreio/ }));
    const hoje = within(screen.getByRole('region', { name: 'Situação de hoje' }));
    expect(hoje.getByText('Lotação', { selector: 'dt' }).nextElementSibling).toHaveTextContent('8ª SB / 2º GB');
    const linha = screen.getByRole('list', { name: 'Mudanças, da mais nova para a mais antiga' });
    expect(linha).toHaveTextContent('8ª SB / 3º GB');
    expect(linha).toHaveTextContent('9ª SB / 2º GB');
    expect(document.body).not.toHaveTextContent('DivOp');
  });

  it('o resumo da lotação e a situação inteira de um período levam o mesmo rótulo', () => {
    expect(situacaoInteira(PERIODOS[1]!)).toBe('8ª SB / 3º GB · ADM · QBMG · Ativa');
    expect(resumoDaLotacao([periodo(1, '2020-01-01', null, '1ª SB / 2º GB')])).toMatch(/^1ª SB \/ 2º GB, ADM desde /);
  });
});

describe('Meu voluntariado', () => {
  it('o cabeçalho diz a seção do militar pelo rótulo que a API manda', async () => {
    const mes = somarMeses(mesAtual(), 1);
    const unidade = EU_EXEMPLO.unidades[0]!;
    const comum: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [unidade], lotacao: unidade, coletasAbertas: [mes] };
    const dados: MeuVoluntariado = {
      militarId: 'm-eu', mes, faixas: [], doMesAnterior: [], blocos: [{ inicio: '08:00', fim: '16:00' }], folgas: null, servicos: [], editavel: null, podeEditar: true, motivoDaEdicao: null, militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '000000-0', lotacao: '8ª SB / 2º GB' },
      coletaAberta: true, podeMarcar: true, motivo: null, voluntarioPjes: true, lotacao: '8ª SB / 2º GB',
    };
    simularApi({ '/api/eu': { status: 200, corpo: comum }, [`GET /api/eu/voluntariado/${mes}`]: { status: 200, corpo: dados } });
    abrir(`/meu-voluntariado?mes=${mes}`);
    await screen.findByRole('group', { name: 'Calendário do voluntariado' });
    expect(screen.getByText('8ª SB / 2º GB.')).toBeInTheDocument();
  });
});

describe('o Pecúlio da unidade e os aniversários', () => {
  const GESTOR: EuDaApi = {
    ...EU_EXEMPLO,
    papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
    unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', '2º GB'], nivel: 1, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
  };
  const LISTA: ListaDoPeculio = {
    militares: [
      { militarId: 'm1', matricula: '100001-1', posto: 'SD', nomeGuerra: 'ANDRADE', nomeCompleto: 'Fulano Andrade', lotacao: '8ª SB / 2º GB', lotacaoId: 'u-8sb', telefone: null, email: null, pendencias: [] },
      { militarId: 'm2', matricula: '100002-2', posto: 'CB', nomeGuerra: 'BARRETO', nomeCompleto: null, lotacao: 'SPQ / 3º GB', lotacaoId: 'u-spq', telefone: null, email: null, pendencias: [] },
    ],
    aniversariantes: [{ militarId: 'm1', posto: 'SD', nomeGuerra: 'ANDRADE', dia: 5, lotacao: '8ª SB / 2º GB' }],
  };

  it('cada linha escreve o rótulo que veio, no selo da lotação', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/unidades/u-gb/peculio': { status: 200, corpo: LISTA } });
    abrir('/peculio');
    const lista = await screen.findByRole('list', { name: 'Militares do Pecúlio' });
    expect(within(lista).getByText('8ª SB / 2º GB')).toBeInTheDocument();
    expect(within(lista).getByText('SPQ / 3º GB')).toBeInTheDocument();
  });

  it('os aniversários também: o rótulo vem na dica do nome (no calendário) e ao lado dele (na lista do celular)', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/unidades/u-gb/peculio': { status: 200, corpo: LISTA } });
    abrir('/peculio/aniversarios');
    expect(await screen.findByTitle('8ª SB / 2º GB')).toBeInTheDocument();
  });
});
