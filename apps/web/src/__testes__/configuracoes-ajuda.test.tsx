import { CHAVES_DE_AJUDA, ROTULO_DA_AJUDA, type ChaveDeAjuda, type TextoDeAjuda } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.91, Tarefa 4: a seção "Ajuda" nas Configurações da escala: os 16 textos com a origem de cada um, "Mudar" e "Voltar ao texto de cima". Dados fictícios.
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
const inicial = (chave: ChaveDeAjuda): TextoDeAjuda => ({ chave, rotulo: ROTULO_DA_AJUDA[chave], texto: `Texto inicial de ${ROTULO_DA_AJUDA[chave]}.`, origem: 'inicial', deQuem: null });
const DE_CIMA: Record<string, TextoDeAjuda> = { cotas: { ...inicial('cotas'), texto: 'Cotas, segundo o 2º GB.', origem: 'herdada', deQuem: { id: 'u-gb', sigla: '2º GB' } } };
const PROPRIA: Record<string, TextoDeAjuda> = { grade: { ...inicial('grade'), texto: 'A grade desta unidade.', origem: 'propria', deQuem: { id: 'u-1sb', sigla: '1ª SB' } } };

/** A lista de textos que a API devolve; PUT e DELETE a mudam, como a API faz (o que fica em vigor depois de voltar ao de cima vem de `deCima`). */
function api(eu: EuDaApi = GESTOR, inicio: Record<string, TextoDeAjuda> = { ...DE_CIMA, ...PROPRIA }, deCima: Record<string, TextoDeAjuda> = DE_CIMA) {
  const estado: Record<string, TextoDeAjuda> = { ...inicio };
  const lista = () => CHAVES_DE_AJUDA.map((c) => estado[c] ?? inicial(c));
  const f = simularApi({ '/api/eu': { status: 200, corpo: eu } });
  const original = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const caminho = new URL(url, 'http://localhost').pathname;
    const metodo = (init?.method ?? 'GET').toUpperCase();
    const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
    if (caminho === '/api/unidades/u-1sb/ajuda' && metodo === 'GET') return json(lista());
    const chave = /^\/api\/unidades\/u-1sb\/ajuda\/(.+)$/.exec(caminho)?.[1];
    if (chave && metodo === 'PUT') {
      const texto = (JSON.parse(String(init?.body)) as { texto: string }).texto;
      estado[chave] = { ...inicial(chave as ChaveDeAjuda), texto, origem: 'propria', deQuem: { id: 'u-1sb', sigla: '1ª SB' } };
      return json(estado[chave]);
    }
    if (chave && metodo === 'DELETE') {
      if (deCima[chave]) estado[chave] = deCima[chave]!;
      else delete estado[chave];
      return new Response(null, { status: 204 });
    }
    return original(entrada, init);
  });
  return f;
}
const aba = () => abrir('/configuracoes-da-escala?aba=ajuda');
const linha = async (rotulo: string) => (await screen.findByText(rotulo, { selector: '[data-rotulo-da-ajuda]' })).closest('li')!;

afterEach(() => localStorage.clear());

describe('a seção Ajuda nas Configurações da escala (6.91)', () => {
  it('a seção Ajuda lista as 16 chaves com a origem de cada texto', async () => {
    api();
    aba();
    await linha('Grade geral');
    const itens = screen.getAllByRole('listitem').filter((li) => li.querySelector('[data-rotulo-da-ajuda]'));
    expect(itens).toHaveLength(16);
    expect(itens.map((li) => li.querySelector('[data-rotulo-da-ajuda]')!.textContent)).toEqual(CHAVES_DE_AJUDA.map((c) => ROTULO_DA_AJUDA[c]));
    expect(within(await linha('Grade geral')).getByText('Desta unidade')).toBeInTheDocument();
    expect(within(await linha('Cotas')).getByText('Vem do 2º GB')).toBeInTheDocument();
    expect(within(await linha('Feriados')).getByText('Texto inicial do sistema')).toBeInTheDocument();
    // a seção está no menu das configurações
    expect(screen.getAllByText('Ajuda').length).toBeGreaterThan(0);
  });

  it('o gestor muda o texto e a origem vira "Desta unidade"', async () => {
    const f = api();
    aba();
    await userEvent.click(within(await linha('Feriados')).getByRole('button', { name: 'Mudar: Feriados' }));
    const d = await screen.findByRole('dialog', { name: 'Mudar a ajuda: Feriados' });
    const campo = within(d).getByRole('textbox', { name: 'Texto da ajuda' });
    // o campo já traz o texto em vigor, e o contador diz quantos caracteres
    expect(campo).toHaveValue('Texto inicial de Feriados.');
    expect(within(d).getByText('26 de 4000')).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Feriados desta unidade.');
    await userEvent.click(within(d).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/ajuda/feriados')).toEqual({ texto: 'Feriados desta unidade.' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mudar a ajuda: Feriados' })).toBeNull());
    await waitFor(() => expect(within(screen.getByText('Feriados', { selector: '[data-rotulo-da-ajuda]' }).closest('li')!).getByText('Desta unidade')).toBeInTheDocument());
    // a linha que passou a ter texto próprio ganha "Voltar ao texto de cima"
    expect(within(await linha('Feriados')).getByRole('button', { name: 'Voltar ao texto de cima: Feriados' })).toBeInTheDocument();
  });

  it('quem muda o texto lê o aviso: todos podem ler (6.203)', async () => {
    api();
    aba();
    await userEvent.click(within(await linha('Feriados')).getByRole('button', { name: 'Mudar: Feriados' }));
    const d = await screen.findByRole('dialog', { name: 'Mudar a ajuda: Feriados' });
    expect(within(d).getByText('Todos podem ler este texto. Não ponha dados confidenciais.')).toBeInTheDocument();
  });

  it('Voltar ao texto de cima pede a confirmação e mostra "Vem do 2º GB"', async () => {
    const f = api(GESTOR, { ...DE_CIMA, ...PROPRIA, cotas: { ...DE_CIMA.cotas!, texto: 'Cotas da seção.', origem: 'propria', deQuem: { id: 'u-1sb', sigla: '1ª SB' } } });
    aba();
    // a linha sem texto próprio não tem o botão
    expect(within(await linha('Escala do mês')).queryByRole('button', { name: /^Voltar ao texto de cima/ })).toBeNull();
    await userEvent.click(within(await linha('Cotas')).getByRole('button', { name: 'Voltar ao texto de cima: Cotas' }));
    // desistir não apaga
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/ajuda/cotas')).toBe(0);
    await userEvent.click(within(await linha('Cotas')).getByRole('button', { name: 'Voltar ao texto de cima: Cotas' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Voltar ao texto de cima' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/ajuda/cotas')).toBe(1));
    await waitFor(() => expect(within(screen.getByText('Cotas', { selector: '[data-rotulo-da-ajuda]' }).closest('li')!).getByText('Vem do 2º GB')).toBeInTheDocument());
  });

  it('quem não é gestor vê a lista, sem Mudar nem Voltar ao texto de cima', async () => {
    api(EU_EXEMPLO);
    aba();
    await linha('Grade geral');
    expect(screen.queryByRole('button', { name: /^Mudar:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Voltar ao texto de cima/ })).toBeNull();
    expect(screen.getByText(/Só o gestor ou o administrador muda/)).toBeInTheDocument();
  });

  it('a dica de listas e negrito aparece embaixo do campo do texto (6.309)', async () => {
    api();
    aba();
    await userEvent.click(within(await linha('Feriados')).getByRole('button', { name: 'Mudar: Feriados' }));
    const d = await screen.findByRole('dialog', { name: 'Mudar a ajuda: Feriados' });
    const dica = within(d).getByText('Use "1." ou "- " no começo da linha para listas e **assim** para negrito.');
    const campo = within(d).getByRole('textbox', { name: 'Texto da ajuda' });
    // a dica vem depois do campo, na mesma coluna
    expect(campo.compareDocumentPosition(dica) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dica.closest('form')).toBe(campo.closest('form'));
  });

  it('o contador conta os asteriscos do negrito como qualquer outro caractere (6.309)', async () => {
    api();
    aba();
    await userEvent.click(within(await linha('Feriados')).getByRole('button', { name: 'Mudar: Feriados' }));
    const d = await screen.findByRole('dialog', { name: 'Mudar a ajuda: Feriados' });
    const campo = within(d).getByRole('textbox', { name: 'Texto da ajuda' });
    await userEvent.clear(campo);
    await userEvent.type(campo, '**ab**');
    expect(within(d).getByText('6 de 4000')).toBeInTheDocument();
  });

  it('o campo para em 4000 caracteres, e o texto vazio não grava', async () => {
    api();
    aba();
    await userEvent.click(within(await linha('Feriados')).getByRole('button', { name: 'Mudar: Feriados' }));
    const d = await screen.findByRole('dialog', { name: 'Mudar a ajuda: Feriados' });
    const campo = within(d).getByRole('textbox', { name: 'Texto da ajuda' });
    expect(campo).toHaveAttribute('maxlength', '4000');
    await userEvent.clear(campo);
    expect(within(d).getByText('0 de 4000')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('salvar o texto nas Configurações muda a janela de ajuda da tela sem recarregar', async () => {
    api();
    aba();
    // a janela da própria tela de Configurações, com o texto de agora
    await userEvent.click(await screen.findByRole('button', { name: 'Ajuda: Configurações da escala' }));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Configurações da escala' })).toHaveTextContent('Texto inicial de Configurações da escala.');
    await userEvent.click(within(await linha('Configurações da escala')).getByRole('button', { name: 'Mudar: Configurações da escala' }));
    const d = await screen.findByRole('dialog', { name: 'Mudar a ajuda: Configurações da escala' });
    const campo = within(d).getByRole('textbox', { name: 'Texto da ajuda' });
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Texto novo da unidade.');
    await userEvent.click(within(d).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Ajuda: Configurações da escala' })).toHaveTextContent('Texto novo da unidade.'));
  });
});
