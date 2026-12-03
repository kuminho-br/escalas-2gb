import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CORES_DAS_INICIAIS, GALERIA, type LinkUtil } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.102.3, Tarefa 3: a janela "Novo link". Nomes e endereços fictícios.
const POST = 'POST /api/eu/links';
const JA: LinkUtil = { id: 'l1', nome: 'Antigo', endereco: 'https://antigo.exemplo.test/', icone: { tipo: 'galeria', galeria: 'link' } };
const NOVO: LinkUtil = { id: 'l2', nome: 'Diário Oficial', endereco: 'https://diario.exemplo.test/', icone: { tipo: 'galeria', galeria: 'jornal' } };

type Rotas = Parameters<typeof simularApi>[0];
async function abrirJanela(post: Rotas[string] = { status: 201, corpo: NOVO }) {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/eu/links': { status: 200, corpo: [JA] },
    [POST]: post,
  };
  const fetchFalso = simularApi(rotas);
  abrir('/');
  const painel = await screen.findByRole('region', { name: 'Links úteis' });
  await userEvent.click(within(painel).getByRole('button', { name: 'Adicionar' }));
  const janela = await screen.findByRole('dialog', { name: 'Novo link' });
  return { rotas, fetchFalso, painel, janela };
}
const preencher = async (janela: HTMLElement, nome = 'Diário Oficial', endereco = 'https://diario.exemplo.test/') => {
  await userEvent.type(within(janela).getByLabelText('Nome'), nome);
  await userEvent.type(within(janela).getByLabelText('Endereço'), endereco);
};
const enviar = (janela: HTMLElement) => userEvent.click(within(janela).getByRole('button', { name: 'Adicionar link' }));
const modo = (janela: HTMLElement, nome: string) => userEvent.click(within(janela).getByRole('button', { name: nome }));
const previa = (janela: HTMLElement) => janela.querySelector<HTMLElement>('[data-previa] [data-icone-do-link]')!;
const escolher = (janela: HTMLElement, arquivo: File) => userEvent.upload(within(janela).getByLabelText(/Escolher um PNG|Trocar o PNG/), arquivo);
const png = (kb = 2, nome = 'icone.png') => new File([new Uint8Array(kb * 1024)], nome, { type: 'image/png' });
/** O navegador "carrega" a imagem escolhida com estas medidas. */
const imagemDe = (largura: number, altura: number) =>
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = largura;
      naturalHeight = altura;
      set src(_: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a janela de novo link (6.102.3)', () => {
  it('adicionar com ícone da galeria envia o JSON certo', async () => {
    const { rotas, fetchFalso, painel, janela } = await abrirJanela();
    const galeria = within(janela).getByRole('group', { name: 'Galeria de ícones' });
    const botoes = within(galeria).getAllByRole('button');
    expect(botoes).toHaveLength(GALERIA.length);
    expect(botoes.map((b) => b.getAttribute('aria-label'))).toEqual(['Documento', 'E-mail', 'Portal', 'Link', 'Dinheiro', 'Jornal', 'Telefone', 'Calendário', 'Mapa', 'Pasta', 'Escudo', 'Cruz', 'Chama', 'Conversa']);
    expect(botoes[0]).toHaveAttribute('aria-pressed', 'true');
    expect(within(janela).getByRole('button', { name: 'Da galeria' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(janela).getByLabelText('Endereço')).toHaveAttribute('placeholder', 'https://…');
    await preencher(janela);
    await userEvent.click(within(galeria).getByRole('button', { name: 'Jornal' }));
    expect(within(galeria).getByRole('button', { name: 'Jornal' })).toHaveAttribute('aria-pressed', 'true');
    rotas['GET /api/eu/links'] = { status: 200, corpo: [JA, NOVO] };
    await enviar(janela);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, POST)).toEqual({ nome: 'Diário Oficial', endereco: 'https://diario.exemplo.test/', icone: { tipo: 'galeria', galeria: 'jornal' } });
    // o novo vai para o fim do carrossel, e o foco volta ao "Adicionar"
    expect(within(painel).getAllByRole('link').map((a) => a.textContent)).toEqual(['Antigo', 'Diário Oficial']);
    await waitFor(() => expect(within(painel).getByRole('button', { name: 'Adicionar' })).toHaveFocus());
  });

  it('o link novo rola o carrossel até o fim', async () => {
    const { rotas, painel, janela } = await abrirJanela();
    // com a janela aberta, o resto da tela fica escondido da leitura de tela: o trilho se acha pelo elemento
    const trilho = painel.querySelector('ul')!;
    Object.defineProperty(trilho, 'scrollWidth', { configurable: true, get: () => 900 });
    await preencher(janela);
    rotas['GET /api/eu/links'] = { status: 200, corpo: [JA, NOVO] };
    await enviar(janela);
    await waitFor(() => expect(trilho.scrollLeft).toBe(900));
  });

  it('adicionar com iniciais mostra a prévia e envia a cor', async () => {
    const { fetchFalso, janela } = await abrirJanela();
    await preencher(janela, 'Portal da Transparência', 'https://transparencia.exemplo.test');
    await modo(janela, 'Iniciais');
    expect(previa(janela)).toHaveTextContent('PT');
    const cores = within(janela).getByRole('group', { name: 'Cor das iniciais' });
    expect(within(cores).getAllByRole('button')).toHaveLength(CORES_DAS_INICIAIS.length);
    await userEvent.click(within(cores).getByRole('button', { name: 'Azul' }));
    await enviar(janela);
    await waitFor(() => expect(chamadasA(fetchFalso, POST)).toBe(1));
    expect(corpoEnviado(fetchFalso, POST)).toEqual({ nome: 'Portal da Transparência', endereco: 'https://transparencia.exemplo.test', icone: { tipo: 'iniciais', cor: CORES_DAS_INICIAIS[1] } });
  });

  it('adicionar com um PNG envia o formulário', async () => {
    imagemDe(64, 64);
    const { fetchFalso, janela } = await abrirJanela();
    await preencher(janela, 'Meu sistema', 'https://sistema.exemplo.test');
    await modo(janela, 'Enviar imagem');
    expect(within(janela).getByText('Quadrado, de 32 a 256 px, até 100 KB. O sistema ajusta ao tamanho do ícone.')).toBeInTheDocument();
    await escolher(janela, png());
    await waitFor(() => expect(previa(janela).querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/png/));
    expect(within(janela).getByText('icone.png')).toBeInTheDocument();
    await enviar(janela);
    await waitFor(() => expect(chamadasA(fetchFalso, POST)).toBe(1));
    const [, init] = fetchFalso.mock.calls.find(([, i]) => i?.method === 'POST')!;
    const form = init!.body as FormData;
    expect(form.get('nome')).toBe('Meu sistema');
    expect(form.get('endereco')).toBe('https://sistema.exemplo.test');
    expect((form.get('imagem') as File).name).toBe('icone.png');
  });

  it('o PNG fora das regras mostra a frase e não envia', async () => {
    imagemDe(300, 120);
    const { fetchFalso, janela } = await abrirJanela();
    await preencher(janela);
    await modo(janela, 'Enviar imagem');
    await escolher(janela, png(120));
    expect(await within(janela).findByText('A imagem tem 120 KB; o limite é 100 KB.')).toBeInTheDocument();
    await enviar(janela);
    expect(within(janela).getByText('A imagem tem 120 KB; o limite é 100 KB.')).toBeInTheDocument();
    await escolher(janela, png(3));
    expect(await within(janela).findByText('A imagem tem 300×120 px; ela precisa ser quadrada, de 32 a 256 px.')).toBeInTheDocument();
    expect(within(janela).queryByText('A imagem tem 120 KB; o limite é 100 KB.')).toBeNull();
    await enviar(janela);
    // um arquivo que não é PNG, mesmo que o campo deixe passar
    fireEvent.change(within(janela).getByLabelText(/PNG/), { target: { files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] } });
    expect(await within(janela).findByText('A imagem precisa ser PNG.')).toBeInTheDocument();
    await enviar(janela);
    expect(chamadasA(fetchFalso, POST)).toBe(0);
    expect(previa(janela).querySelector('img')).toBeNull();
  });

  it('um arquivo que diz ser PNG e o navegador não abre é recusado na tela', async () => {
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_: string) {
          queueMicrotask(() => this.onerror?.());
        }
      },
    );
    const { janela } = await abrirJanela();
    await modo(janela, 'Enviar imagem');
    await escolher(janela, png());
    expect(await within(janela).findByText('A imagem precisa ser PNG.')).toBeInTheDocument();
  });

  it('imagem sem arquivo escolhido pede o PNG', async () => {
    const { fetchFalso, janela } = await abrirJanela();
    await preencher(janela);
    await modo(janela, 'Enviar imagem');
    await enviar(janela);
    expect(await within(janela).findByText('Escolha um PNG, ou use a galeria ou as iniciais.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, POST)).toBe(0);
  });

  it('o nome e o endereço são conferidos antes de enviar', async () => {
    const { fetchFalso, janela } = await abrirJanela();
    await userEvent.type(within(janela).getByLabelText('Endereço'), 'www.sei.pe.gov.br');
    await enviar(janela);
    expect(within(janela).getByText('Informe o nome.')).toBeInTheDocument();
    expect(within(janela).getByText('Use um endereço completo, com https://.')).toBeInTheDocument();
    expect(within(janela).getByLabelText('Endereço')).toHaveAttribute('aria-invalid', 'true');
    expect(chamadasA(fetchFalso, POST)).toBe(0);
  });

  it('o envio duplo grava um link só', async () => {
    const t = trava();
    const { fetchFalso, janela } = await abrirJanela({ status: 201, corpo: NOVO, espera: t.espera });
    await preencher(janela);
    const botao = within(janela).getByRole('button', { name: 'Adicionar link' });
    const formulario = botao.closest('form')!;
    // dois envios antes de a tela redesenhar (clique duplo com a rede lenta)
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    await waitFor(() => expect(chamadasA(fetchFalso, POST)).toBe(1));
    const ocupado = within(janela).getByRole('button', { name: /Adicionando/ });
    expect(ocupado).toBeDisabled();
    expect(ocupado).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(ocupado);
    t.soltar();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(fetchFalso, POST)).toBe(1);
  });

  it('a recusa da API fica na janela', async () => {
    const { rotas, fetchFalso, janela } = await abrirJanela({ status: 409, corpo: { erro: 'Você já tem 20 links. Tire um para adicionar outro.' } });
    await preencher(janela);
    await enviar(janela);
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Você já tem 20 links. Tire um para adicionar outro.');
    expect(within(janela).getByLabelText('Nome')).toHaveValue('Diário Oficial');
    // a recusa por campo vai para o campo
    rotas[POST] = { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { endereco: 'Use um endereço com http:// ou https://.' } } };
    await enviar(janela);
    expect(await within(janela).findByText('Use um endereço com http:// ou https://.')).toBeInTheDocument();
    expect(within(janela).getByLabelText('Endereço')).toHaveAttribute('aria-invalid', 'true');
    expect(chamadasA(fetchFalso, POST)).toBe(2);
  });

  it('o PNG que só o servidor recusa (um JPG renomeado) mostra a frase uma vez', async () => {
    imagemDe(64, 64);
    const frase = 'A imagem precisa ser PNG.';
    const { fetchFalso, janela } = await abrirJanela({ status: 400, corpo: { erro: frase, campos: { imagem: frase } } });
    await preencher(janela);
    await modo(janela, 'Enviar imagem');
    await escolher(janela, png());
    await waitFor(() => expect(previa(janela).querySelector('img')).not.toBeNull());
    await enviar(janela);
    await waitFor(() => expect(chamadasA(fetchFalso, POST)).toBe(1));
    expect(await within(janela).findByRole('alert')).toHaveTextContent(frase);
    expect(within(janela).getAllByText(frase)).toHaveLength(1);
  });

  it('cancelar fecha sem gravar e devolve o foco ao Adicionar', async () => {
    const { fetchFalso, painel, janela } = await abrirJanela();
    await preencher(janela);
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(within(painel).getByRole('button', { name: 'Adicionar' })).toHaveFocus());
    expect(chamadasA(fetchFalso, POST)).toBe(0);
    // reaberta, vem em branco
    await userEvent.click(within(painel).getByRole('button', { name: 'Adicionar' }));
    expect(within(await screen.findByRole('dialog')).getByLabelText('Nome')).toHaveValue('');
  });
});
