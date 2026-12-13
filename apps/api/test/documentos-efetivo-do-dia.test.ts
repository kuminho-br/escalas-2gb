import type { GuarnicaoNaCorporacao } from 'contratos';
import { describe, expect, it } from 'vitest';
import { paraAFolha } from '../src/documentos/efetivo-do-dia.ts';

// 6.181: o que o PDF do efetivo do dia leva de cada linha: a permuta (`saiu`) e quem saiu por afastamento (`saiuPorAfastamento`). Nomes e matrículas fictícios.
const SERVICO = { nome: 'Pronto', cor: '#2F8F5B' };
const cartao = (linhas: GuarnicaoNaCorporacao['linhas']): GuarnicaoNaCorporacao => ({
  guarnicaoId: 'g1', nome: 'ABT', descricao: null, viatura: 'ABT-01', ativada: true, escala: { escalaId: 'e1', nome: 'Ordinário', estado: 'publicada' }, linhas,
});

describe('paraAFolha: quem saiu por afastamento', () => {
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
});
