import type { DiaDaEscala, GuarnicaoNaCorporacao, OcupanteDaVaga } from 'contratos';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Placa } from '@/componentes/Placa';
import { CartaoDaGuarnicaoDoDia } from '@/componentes/visualizacao/CartaoDaGuarnicaoDoDia';
import { DiaCompacto } from '@/componentes/visualizacao/DiaCompacto';
import { corLegivel } from '@/lib/cores';

// 6.240: a cor do serviço, onde ela é só uma faixa ou um quadradinho, é a ajustada (`corLegivel`), a mesma da célula da Grade e da legenda. A cor salva no cadastro não muda.
// Duas cores de serviço: a verde do Pronto (#2F8F5B), que a `corLegivel` escurece (o texto branco não chega a 4,5:1 sobre ela), e a amarelo-claro (#FFE680), que volta igual (texto escuro).
// (O plano trazia #4FA3FF como a que escurece; ela dá 4,5:1 com o texto escuro e volta igual. O teste vale as duas: a ajustada e a que já era legível.)
const VERDE = '#2F8F5B';
const AMARELA = '#FFE680';
const COR_DOS_TESTES = [VERDE, AMARELA];
/** A cor como o jsdom a devolve em `style.backgroundColor` (rgb). */
const emRgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

describe('a verde do teste é mesmo ajustada, e a amarela não', () => {
  it('premissa dos testes', () => {
    expect(corLegivel(VERDE).fundo).not.toBe(VERDE);
    expect(corLegivel(AMARELA).fundo).toBe(AMARELA);
  });
});

describe.each(COR_DOS_TESTES)('a cor %s do serviço', (cor) => {
  const ajustada = emRgb(corLegivel(cor).fundo);

  it('a etiqueta do serviço (o quadradinho)', () => {
    const { container } = render(<Etiqueta tipo="servico" cor={cor}>Pronto</Etiqueta>);
    expect((container.querySelector('[data-quadradinho]') as HTMLElement).style.backgroundColor).toBe(ajustada);
  });

  it('a placa: a faixa do serviço e o quadradinho do selo', () => {
    const { container } = render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'Pronto', cor }} />);
    expect((container.querySelector('[data-faixa-servico]') as HTMLElement).style.backgroundColor).toBe(ajustada);
    expect((container.querySelector('[data-selo-servico] [data-quadradinho]') as HTMLElement).style.backgroundColor).toBe(ajustada);
  });

  it('o quadradinho do serviço no cartão da guarnição do Efetivo do dia', () => {
    const g: GuarnicaoNaCorporacao = {
      guarnicaoId: 'g1', nome: 'ABT-01', descricao: null, viatura: null, ativada: true, escala: { escalaId: 'e1', nome: 'Escala ordinária', estado: 'publicada' },
      linhas: [{ funcao: 'Chefe', vaga: false, posto: 'SD', nomeGuerra: 'ALFA', matricula: '100001-1', servico: { nome: 'Pronto', cor } }],
    };
    render(<CartaoDaGuarnicaoDoDia g={g} ordem={0} />);
    const quadrado = screen.getByRole('img', { name: 'Pronto' }).firstElementChild as HTMLElement;
    expect(quadrado.style.backgroundColor).toBe(ajustada);
  });

  it('o quadradinho do serviço na linha do dia compacto da Visualização (faixa com mais de um serviço)', () => {
    const o = { alocacaoId: 'a1', acumuloId: null, acumulaCom: [], militarId: 'm1', posto: 'SD', nomeGuerra: 'ALFA', motorista: false, cnh: [], matricula: '', servico: { id: 's1', nome: 'Pronto', cor } } as unknown as OcupanteDaVaga;
    const dia = {
      data: '2026-12-08', diaDaSemana: 2, feriado: null,
      faixas: [{
        inicio: '07:00', fim: '19:00', noturna: false, semPosto: [], removidos: [],
        turnos: [{ turnoId: 't1', servicoId: 's1', servico: 'Pronto', cor, letra: 'A' }, { turnoId: 't2', servicoId: 's2', servico: 'Saldo', cor: '#2B7BB9', letra: 'A' }],
        guarnicoes: [{ guarnicaoId: 'g1', nome: 'ABT', viatura: null, prioridade: 1, completa: true, faltam: [], funcoes: [{ funcaoId: 'f1', funcao: 'Chefe', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [o] }] }],
      }],
    } as unknown as DiaDaEscala;
    const { container } = render(<DiaCompacto dia={dia} indice={0} />);
    expect((container.querySelector('i.inline-block.size-2') as HTMLElement).style.backgroundColor).toBe(ajustada);
  });
});
