import type { AcessoDoMilitar, FichaMilitar } from 'contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mensagemDoPrimeiroAcesso } from '@/lib/primeiro-acesso';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.131, Task 1 (item 149): a janela "Senha provisória" traz a mensagem pronta para o WhatsApp, e o "Copiar" copia a mensagem inteira. Dados fictícios.
const FICHA: FichaMilitar = {
  id: 'm1', matricula: '100801-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ANDRADE', equipe: 'Alfa', jornada: 'pronto', motorista: null, voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [],
  podeEditar: { peculio: true, escala: true },
  postoGradId: 'p-sd', veDadosRestritos: true, cpf: null, endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null }, situacaoDoMilitar: { id: 'sit-ativa', nome: 'Ativa', escalavel: true }, nomeCompleto: 'João da Silva Andrade', sexo: 'M', nascimento: null, telefone: null, email: 'andrade@bombeiros.pe.gov.br', comportamento: null, comportamentoBoletim: null, antiguidade: 3, antiguidadeRepetidaCom: [], funcao: null, funcaoMilitarId: null, abonoPermanencia: false, noQuadroDeMotoristas: false, cnh: [], cnhPorHierarquia: [],
  voluntariado: { pjes: false, processo: null, conferido: false, conferidoPor: null, conferidoEm: null },
  rastreio: [{ id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: 'Alfa', jornada: 'pronto', desde: '2026-11-01', quadro: 'QBMG', situacao: 'Ativa', ate: null }], afastamentos: [],
};
const ACESSO: AcessoDoMilitar = {
  situacao: 'sem-acesso', email: 'andrade@bombeiros.pe.gov.br', senhaProvisoriaAte: null, papeis: [], podeGerarSenha: true, podeDesativar: true, papeisQuePodeDar: [], unidadesParaPapel: [], podeDelegar: false, unidadesParaDelegar: [],
};
const SENHA = { senha: 'k7mq-3tav-p9xe', validaAte: '2026-12-01T15:00:00.000Z' };

function api(senha = SENHA, acesso: Partial<AcessoDoMilitar> = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/militares/m1': { status: 200, corpo: FICHA },
    'GET /api/militares/m1/acesso': { status: 200, corpo: { ...ACESSO, ...acesso } },
    'GET /api/postos': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [] },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [] },
    'POST /api/militares/m1/senha-provisoria': { status: 201, corpo: senha },
  });
}
const gerar = async () => {
  abrir('/militares/m1');
  const bloco = within((await screen.findByRole('heading', { name: 'Acesso ao sistema' })).closest('section')!);
  await userEvent.click(await bloco.findByRole('button', { name: 'Gerar senha provisória' }));
  return within(await screen.findByRole('dialog'));
};
const MENSAGEM = [
  `Sistema de Gestão - 2º GB: ${window.location.origin}`,
  'Entre com o e-mail: andrade@bombeiros.pe.gov.br',
  'Senha provisória: k7mq-3tav-p9xe (vale até 01/12/2026, 12:00)',
  'Ao entrar, o sistema pede que você crie a sua senha.',
  'Se a senha vencer, use "Primeiro acesso" na tela de entrada: o código chega ao seu e-mail institucional (pode demorar e cair no spam).',
].join('\n');

afterEach(() => {
  // o teste anterior pode ter posto um clipboard falso
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
});

describe('mensagemDoPrimeiroAcesso', () => {
  it('a mensagem tem as cinco linhas, com o link, o e-mail, a senha e a validade', () => {
    expect(mensagemDoPrimeiroAcesso({ link: 'https://sistema.exemplo.test', email: 'andrade@bombeiros.pe.gov.br', senha: 'k7mq-3tav-p9xe', validaAte: '2026-12-01T15:00:00.000Z' }).split('\n')).toEqual([
      'Sistema de Gestão - 2º GB: https://sistema.exemplo.test',
      'Entre com o e-mail: andrade@bombeiros.pe.gov.br',
      // a hora é a de Recife (15:00Z = 12:00)
      'Senha provisória: k7mq-3tav-p9xe (vale até 01/12/2026, 12:00)',
      'Ao entrar, o sistema pede que você crie a sua senha.',
      'Se a senha vencer, use "Primeiro acesso" na tela de entrada: o código chega ao seu e-mail institucional (pode demorar e cair no spam).',
    ]);
  });

  it('Review Focus 4: a senha que vence à meia-noite leva a data e a hora de Recife, as mesmas do "Vale até" da janela', async () => {
    // 03:00Z = 00:00 em Recife, já no dia 2
    expect(mensagemDoPrimeiroAcesso({ link: 'x', email: 'a@b.c', senha: 's', validaAte: '2026-12-02T03:00:00.000Z' })).toContain('(vale até 02/12/2026, 00:00)');
    api({ senha: 'k7mq-3tav-p9xe', validaAte: '2026-12-02T03:00:00.000Z' });
    const janela = await gerar();
    expect(janela.getByText('Vale até 02/12/2026')).toBeInTheDocument();
    expect(janela.getByRole('region', { name: 'Para colar no WhatsApp' })).toHaveTextContent('vale até 02/12/2026, 00:00');
  });
});

describe('a janela "Senha provisória"', () => {
  it('a janela mostra o texto antes de copiar, numa caixa que quebra a linha sem rolar para o lado', async () => {
    api();
    const janela = await gerar();
    const caixa = janela.getByRole('region', { name: 'Para colar no WhatsApp' });
    expect(caixa.textContent).toBe(MENSAGEM);
    expect(caixa.className).toMatch(/whitespace-pre-wrap/);
    expect(caixa.className).toMatch(/overflow-wrap:anywhere/);
    // a senha grande continua à vista, acima da mensagem
    expect(janela.getByText('k7mq-3tav-p9xe', { selector: 'p' })).toBeInTheDocument();
  });

  it('"Copiar" copia a mensagem inteira, não só a senha, e passa a dizer "Copiada"', async () => {
    api();
    const escrever = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: escrever } });
    const janela = await gerar();
    await userEvent.click(janela.getByRole('button', { name: 'Copiar' }));
    expect(escrever).toHaveBeenCalledTimes(1);
    expect(escrever).toHaveBeenCalledWith(MENSAGEM);
    expect(await janela.findByRole('button', { name: 'Copiada' })).toBeInTheDocument();
  });

  it('se o navegador recusa a cópia, o botão continua "Copiar" e a caixa fica selecionável', async () => {
    api();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => { throw new Error('negado'); }) } });
    const janela = await gerar();
    await userEvent.click(janela.getByRole('button', { name: 'Copiar' }));
    expect(janela.getByRole('button', { name: 'Copiar' })).toBeInTheDocument();
    expect(janela.getByRole('region', { name: 'Para colar no WhatsApp' }).className).toMatch(/select-all/);
  });
});
