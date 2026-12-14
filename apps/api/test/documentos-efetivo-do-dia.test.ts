import type { GuarnicaoNaCorporacao } from 'contratos';
import { describe, expect, it } from 'vitest';
import { paraAFolha } from '../src/documentos/efetivo-do-dia.ts';

// 6.181: o que o PDF do efetivo do dia leva de cada linha: a permuta (`saiu`) e quem saiu por afastamento (`saiuPorAfastamento`). Nomes e matrículas fictícios.
const SERVICO = { nome: 'Pronto', cor: '#2F8F5B' };
const cartao = (linhas: GuarnicaoNaCorporacao['linhas']): GuarnicaoNaCorporacao => ({
  guarnicaoId: 'g1', nome: 'ABT', descricao: null, viatura: 'ABT-01', ativada: true, escala: { escalaId: 'e1', nome: 'Ordinário', estado: 'publicada' }, linhas,
});

describe('paraAFolha: quem saiu por afastamento', () => {
  it('paraAFolha leva quem saiu por afastamento na vaga, com o motivo; a vaga comum não leva o campo', () => {
    const folha = paraAFolha(
      cartao([
        { funcao: 'Chefe', vaga: true, saiuPorAfastamento: { posto: '3º SGT', nomeGuerra: 'FULANA', matricula: '100001-1', afastamento: 'Curso' } },
        { funcao: 'Motorista', vaga: true },
        { funcao: 'Auxiliar', vaga: false, posto: 'CB', nomeGuerra: 'BELTRANO', matricula: '100002-2', servico: SERVICO },
      ]),
      null,
    );
    const [chefe, motorista, auxiliar] = folha.linhas;
    expect(chefe).toEqual({ funcao: 'Chefe', vaga: true, saiuPorAfastamento: { posto: '3º SGT', nome: 'FULANA', matricula: '100001-1', motivo: 'Curso' } });
    expect(motorista).toEqual({ funcao: 'Motorista', vaga: true });
    expect(auxiliar).toMatchObject({ vaga: false, nome: 'BELTRANO' });
  });

  it('quem deixou o serviço pela permuta (saiu) leva quem saiu, e a vaga continua vaga', () => {
    const folha = paraAFolha(
      cartao([
        { funcao: 'Chefe', vaga: false, posto: '3º SGT', nomeGuerra: 'FULANA', matricula: '100001-1', servico: SERVICO, saiu: { posto: 'SD', nomeGuerra: 'ANTIGO', matricula: '100003-3' } },
        { funcao: 'Motorista', vaga: true },
      ]),
      '8h às 16h',
    );
    const [chefe, motorista] = folha.linhas;
    expect(chefe).toMatchObject({ vaga: false, nome: 'FULANA', saiu: { posto: 'SD', nome: 'ANTIGO', matricula: '100003-3' } });
    expect(motorista).toEqual({ funcao: 'Motorista', vaga: true });
    expect(folha.horario).toBe('8h às 16h');
  });

  it('6.196: o número do SEI da permuta vai junto de quem saiu', () => {
    const folha = paraAFolha(
      cartao([{ funcao: 'Chefe', vaga: false, posto: '3º SGT', nomeGuerra: 'FULANA', matricula: '100001-1', servico: SERVICO, saiu: { posto: 'SD', nomeGuerra: 'ANTIGO', matricula: '100003-3', sei: '12/2026' } }]),
      null,
    );
    expect(folha.linhas[0]).toMatchObject({ saiu: { nome: 'ANTIGO', sei: '12/2026' } });
  });
});
