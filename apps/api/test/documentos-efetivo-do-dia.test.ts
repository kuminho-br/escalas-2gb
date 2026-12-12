import type { GuarnicaoNaCorporacao } from 'contratos';
import { describe, expect, it } from 'vitest';
import { paraAFolha } from '../src/documentos/efetivo-do-dia.ts';

// 6.175.1: a linha de quem manteve o serviço num afastamento sai no PDF do efetivo do dia com o tipo entre parênteses. Nomes e matrículas fictícios.
const SERVICO = { nome: 'Pronto', cor: '#2F8F5B' };
const cartao = (linhas: GuarnicaoNaCorporacao['linhas']): GuarnicaoNaCorporacao => ({
  guarnicaoId: 'g1', nome: 'ABT', descricao: null, viatura: 'ABT-01', ativada: true, escala: { escalaId: 'e1', nome: 'Ordinário', estado: 'publicada' }, linhas,
});

describe('paraAFolha: o tipo do afastamento no nome', () => {
  it('a linha ocupada com afastamento leva o tipo entre parênteses depois do nome; sem afastamento, o nome como é', () => {
    const folha = paraAFolha(
      cartao([
        { funcao: 'Chefe', vaga: false, posto: '3º SGT', nomeGuerra: 'FULANA', matricula: '100001-1', servico: SERVICO, afastamento: 'Curso' },
        { funcao: 'Motorista', vaga: false, posto: 'CB', nomeGuerra: 'BELTRANO', matricula: '100002-2', servico: SERVICO },
      ]),
      null,
    );
    expect(folha.linhas.map((l) => (l.vaga ? null : l.nome))).toEqual(['FULANA (Curso)', 'BELTRANO']);
  });

  it('quem deixou o serviço pela permuta (saiu) não leva tipo, e a vaga continua vaga', () => {
    const folha = paraAFolha(
      cartao([
        { funcao: 'Chefe', vaga: false, posto: '3º SGT', nomeGuerra: 'FULANA', matricula: '100001-1', servico: SERVICO, afastamento: 'Curso', saiu: { posto: 'SD', nomeGuerra: 'ANTIGO', matricula: '100003-3' } },
        { funcao: 'Motorista', vaga: true },
      ]),
      '8h às 16h',
    );
    const [chefe, motorista] = folha.linhas;
    expect(chefe).toMatchObject({ vaga: false, nome: 'FULANA (Curso)', saiu: { posto: 'SD', nome: 'ANTIGO', matricula: '100003-3' } });
    expect(motorista).toEqual({ funcao: 'Motorista', vaga: true });
    expect(folha.horario).toBe('8h às 16h');
  });
});
