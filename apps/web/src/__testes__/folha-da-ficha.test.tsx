import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeuPedidoDaFicha, MinhaFicha } from 'contratos';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.127: "Exportar PDF": a Minha ficha vira uma folha A4 (vista de impressão, window.print: o navegador salva em PDF), com cabeçalho institucional e só os dados registrados, sem a senha nem os pedidos. Nomes fictícios.
const FICHA: MinhaFicha = {
  postoGrad: 'SD',
  nomeGuerra: 'ANDRADE',
  nomeCompleto: 'João da Silva Andrade',
  matricula: '100001-1',
  telefone: '(81) 99999-0001',
  emailPessoal: 'andrade.pessoal@exemplo.test',
  email: 'andrade@bombeiros.pe.gov.br',
  sexo: 'M',
  nascimento: { dia: 3, mes: 7 },
  cpf: '52998224725',
  rgFuncional: '12345',
  endereco: { cep: '50030230', logradouro: 'Rua Fictícia', numero: '10', complemento: 'ap. 2', bairro: 'Centro', cidade: 'Recife', uf: 'PE' },
  comportamento: 'Bom',
  comportamentoBoletim: 'BG 12/2026',
  situacao: { lotacao: '1ª SB', equipe: 'Alfa', jornada: 'pronto', quadro: 'QBMG', situacaoDoMilitar: 'Ativa' },
  motorista: true,
  cnh: ['D'],
  cnhPorHierarquia: ['B', 'C'],
  voluntarioPjes: true,
  funcao: 'Chefe de seção',
  abonoPermanencia: false,
};
const VAZIA: MinhaFicha = {
  ...FICHA, nomeCompleto: null, telefone: null, email: null, emailPessoal: null, sexo: null, nascimento: null, cpf: null, rgFuncional: null,
  endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null }, comportamento: null, comportamentoBoletim: null, situacao: null,
  motorista: false, cnh: [], cnhPorHierarquia: [], voluntarioPjes: false, funcao: null,
};
const TODAS = ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes'] as const;
const SEM_PEDIDO: MeuPedidoDaFicha = { secoesEditaveis: [...TODAS], aguardando: null, ultimo: null, analisadoNaoVisto: false };

const api = (ficha: MinhaFicha = FICHA, pedido: MeuPedidoDaFicha = SEM_PEDIDO) =>
  simularApi({
    '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } },
    'GET /api/eu/ficha': { status: 200, corpo: ficha },
    'GET /api/eu/ficha/pedido': { status: 200, corpo: pedido },
  });
/** A folha da ficha (escondida na tela; o CSS de impressão a mostra). */
const folha = async () => {
  await screen.findByRole('heading', { level: 1, name: 'Minha ficha' });
  await screen.findByRole('region', { name: 'Identificação' });
  return within(screen.getByLabelText('Folha da ficha do militar', { selector: 'article' }));
};
const linha = (f: ReturnType<typeof within>, rotulo: string) => f.getByRole('rowheader', { name: rotulo, hidden: true }).closest('tr')!;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Exportar PDF: a folha da ficha (6.127)', () => {
  it('a folha tem o cabeçalho institucional, o título com quem é o militar, e os dados registrados em blocos', async () => {
    api();
    abrir('/minha-ficha');
    const f = await folha();
    for (const t of ['Governo do Estado de Pernambuco', 'Corpo de Bombeiros Militar de Pernambuco', '2º Grupamento de Bombeiros']) expect(f.getByText(t), t).toBeInTheDocument();
    expect(f.getByRole('heading', { name: 'Ficha do militar', hidden: true })).toBeInTheDocument();
    expect(f.getByText('SD ANDRADE')).toBeInTheDocument();
    expect(f.getByText(/matrícula 100001-1/)).toBeInTheDocument();
    expect(f.getAllByRole('heading', { level: 3, hidden: true }).map((h) => h.textContent)).toEqual(['Identificação', 'Situação funcional', 'Contato', 'Dados pessoais', 'Habilitações']);
    const valor = (rotulo: string) => linha(f, rotulo).querySelector('td')!.textContent;
    expect(valor('Nome completo')).toBe('João da Silva Andrade');
    expect(valor('Nome de guerra')).toBe('ANDRADE');
    expect(valor('Sexo')).toBe('Masculino');
    expect(valor('Patente')).toBe('SD');
    expect(valor('Função')).toBe('Chefe de seção');
    expect(valor('Comportamento')).toBe('Bom (BG 12/2026)');
    expect(valor('Lotação')).toBe('1ª SB');
    expect(valor('Equipe')).toBe('Alfa');
    expect(valor('Jornada')).toBe('Pronto');
    expect(valor('Quadro')).toBe('QBMG');
    expect(valor('Situação')).toBe('Ativa');
    expect(valor('Voluntário PJES')).toBe('Sim');
    expect(valor('Telefone')).toBe('(81) 99999-0001');
    expect(valor('E-mail institucional')).toBe('andrade@bombeiros.pe.gov.br');
    expect(valor('Nascimento')).toBe('03/07');
    expect(valor('CPF')).toBe('529.982.247-25');
    expect(valor('Endereço')).toBe('Rua Fictícia, 10, ap. 2, Centro, Recife / PE, 50030-230');
    expect(valor('No quadro de motoristas')).toBe('Sim');
    expect(valor('CNH')).toBe('D (e C e B pela hierarquia)');
  });

  it('não tem a senha nem os pedidos: mesmo com pedido aguardando, a folha traz o valor registrado, e o pé diz que o pedido não entra', async () => {
    const pedido: MeuPedidoDaFicha = {
      ...SEM_PEDIDO,
      aguardando: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-05', concluidoEm: null, campos: [{ id: 'c1', secao: 'contato', campo: 'telefone', pedido: '(81) 91111-1111', atual: '(81) 99999-0001', noPedido: '(81) 99999-0001', situacao: 'pendente', motivo: null, decididoEm: null, emAnalise: { por: 'CB SOUZA', desde: '2026-12-05' }, cienteEm: null }] },
    };
    api(FICHA, pedido);
    abrir('/minha-ficha');
    const f = await folha();
    expect(linha(f, 'Telefone').querySelector('td')!.textContent).toBe('(81) 99999-0001');
    const texto = screen.getByLabelText('Folha da ficha do militar', { selector: 'article' }).textContent ?? '';
    for (const nao of ['(81) 91111-1111', 'Senha', 'Trocar senha', 'Aguardando', 'Em análise', 'Aprovado', 'Recusado', 'Ciente', 'Editar']) expect(texto, nao).not.toContain(nao);
    expect(f.getByText(/pedidos de atualização que aguardam análise não entram/)).toBeInTheDocument();
  });

  it('o botão "Exportar PDF" chama window.print, e a folha diz quem emitiu, quando e de onde', async () => {
    const imprimir = vi.fn();
    vi.stubGlobal('print', imprimir);
    api();
    abrir('/minha-ficha');
    const f = await folha();
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar PDF' }));
    expect(imprimir).toHaveBeenCalledTimes(1);
    expect(f.getByText(/Emitida pelo próprio militar em \d{2}\/\d{2}\/\d{4}, às \d{2}h\d{2}, no Sistema de Gestão do 2º GB\./)).toBeInTheDocument();
  });

  it('o botão fica no alto da ficha (junto do título), e a folha e o botão não aparecem na impressão da tela', async () => {
    api();
    abrir('/minha-ficha');
    await folha();
    const botao = screen.getByRole('button', { name: 'Exportar PDF' });
    expect(botao.closest('header')).toContainElement(screen.getByRole('heading', { level: 1, name: 'Minha ficha' }));
    expect(botao).toHaveClass('print:hidden');
    // a folha fica fora do alcance dos leitores de tela (e, pelo CSS, escondida na tela: o CSS de impressão a mostra)
    expect(screen.getByLabelText('Folha da ficha do militar', { selector: 'article' })).toHaveAttribute('aria-hidden', 'true');
  });

  it('Review Focus 5: o militar sem foto, sem endereço, sem CNH e sem lotação: a folha sai com "Sem registro" onde falta, sem "null", "undefined" nem vírgulas soltas', async () => {
    api(VAZIA);
    abrir('/minha-ficha');
    const f = await folha();
    const valor = (rotulo: string) => linha(f, rotulo).querySelector('td')!.textContent;
    for (const r of ['Nome completo', 'Telefone', 'E-mail institucional', 'E-mail pessoal', 'Nascimento', 'CPF', 'RG funcional', 'Endereço']) expect(valor(r), r).toBe('Sem registro');
    expect(valor('Sexo')).toBe('Sem informação');
    expect(valor('CNH')).toBe('Nenhuma');
    expect(valor('No quadro de motoristas')).toBe('Não');
    expect(valor('Comportamento')).toBe('Sem registro');
    expect(f.getByText('Sem lotação neste momento.')).toBeInTheDocument();
    const texto = screen.getByLabelText('Folha da ficha do militar', { selector: 'article' }).textContent ?? '';
    for (const feio of ['null', 'undefined', ', ,', ' ,', 'NaN']) expect(texto, feio).not.toContain(feio);
    // quem é o militar continua no título, e a folha não tem imagem de foto (só os dois brasões do cabeçalho)
    expect(f.getByText('SD ANDRADE')).toBeInTheDocument();
    expect(screen.getByLabelText('Folha da ficha do militar', { selector: 'article' }).querySelectorAll('img')).toHaveLength(2);
  });
});

describe('Exportar PDF: o CSS de impressão (6.127)', () => {
  const css = readFileSync(join(__dirname, '..', 'estilo.css'), 'utf8');
  const impressao = css.slice(css.indexOf('/* A folha da ficha'));

  it('a página é A4, a folha só existe na impressão e é a única coisa impressa', () => {
    // a página A4 tem nome e só vale para a folha (o memorial de cálculo segue com a página de sempre)
    // escondida na tela por CSS (o atributo `hidden` não serve: o Tailwind o põe com !important e a impressão não o desfaria)
    expect(impressao).toMatch(/\.folha-da-ficha\s*\{\s*display:\s*none/);
    expect(impressao).toMatch(/@page ficha\s*\{[^}]*size:\s*A4/);
    expect(impressao).toMatch(/\.folha-da-ficha\s*\{[^}]*page:\s*ficha/);
    expect(impressao).toMatch(/@media print[\s\S]*\.folha-da-ficha[\s\S]*display:\s*block/);
    expect(impressao).toMatch(/\.folha-da-ficha[^{]*\{[^}]*visibility:\s*visible/);
    // na impressão, o resto do body sai do fluxo (sem páginas em branco)
    expect(impressao).toMatch(/body:has\(\.folha-da-ficha\)\s*>\s*:not\(\.folha-da-ficha\)\s*\{[^}]*display:\s*none/);
    // o memorial de cálculo continua imprimindo só ele mesmo
    expect(css).toMatch(/\.memorial-impressao,\s*\.memorial-impressao \*\s*\{[^}]*visibility:\s*visible/);
  });

  it('a numeração das páginas vem do navegador (a folha pode passar de uma página)', () => {
    expect(impressao).toMatch(/@bottom-right\s*\{[^}]*counter\(page\)[^}]*counter\(pages\)/);
  });
});

// 6.298 (item 259): o voluntariado PJES na folha impressa é o da tela: "Sim" ou "Não", o processo embaixo e, para quem saiu, "Saiu em dd/mm/aaaa", em cinza
describe('o voluntariado PJES na folha (6.298)', () => {
  const celula = async (ficha: MinhaFicha) => {
    api(ficha);
    abrir('/minha-ficha');
    const f = await folha();
    return linha(f, 'Voluntário PJES').querySelector('td')!;
  };

  it('voluntário com processo: "Sim" e o número do processo embaixo, sem "Saiu em"', async () => {
    const td = await celula({ ...FICHA, voluntarioPjes: true, voluntarioPjesProcesso: '2026/0001' });
    expect(td).toHaveTextContent('Sim');
    expect(td).toHaveTextContent('Processo 2026/0001');
    expect(td).not.toHaveTextContent('Saiu em');
    expect(td.querySelector('.folha-da-ficha__nada')).toBeNull();
  });

  it('quem saiu: "Não", o processo e "Saiu em 05/12/2026", em cinza (o mesmo cinza dos outros apoios da folha)', async () => {
    const td = await celula({ ...FICHA, voluntarioPjes: false, voluntarioPjesProcesso: '2026/0001', voluntarioPjesSaiuEm: '2026-12-05' });
    expect(td).toHaveTextContent('Não');
    expect(td).toHaveTextContent('Processo 2026/0001');
    expect(td).toHaveTextContent('Saiu em 05/12/2026');
    expect(td.querySelector('.folha-da-ficha__nada')).toHaveTextContent('Processo 2026/0001');
    expect(td.querySelector('.folha-da-ficha__nada')).toHaveTextContent('Saiu em 05/12/2026');
  });

  it('quem saiu antes de a data ser gravada: "Não" e o processo, sem "Saiu em"', async () => {
    const td = await celula({ ...FICHA, voluntarioPjes: false, voluntarioPjesProcesso: '2026/0001' });
    expect(td).toHaveTextContent('Não');
    expect(td).toHaveTextContent('Processo 2026/0001');
    expect(td).not.toHaveTextContent('Saiu em');
  });

  it('quem nunca foi voluntário sai só com "Não"', async () => {
    const td = await celula({ ...FICHA, voluntarioPjes: false });
    expect(td.textContent).toBe('Não');
  });
});
