import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlocoDaGrade, DocumentoParaOSei, GradeDoMes, LinhaDaGrade, Permuta } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.327: a janela "Documento para o SEI" no painel da permuta: a prévia no formato do SEI, o botão Copiar (HTML e texto puro) e a frase de selecionar à mão quando o navegador não deixa copiar. Dados
// fictícios (D7), dezembro de 2026.
fixarHoje();

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null, ...extra });
const linha = (nome: string, posto: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto, nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('TAVARES', 'CB', { [`${MES}-09`]: [bloco('a-t9')] }), linha('LIMA', 'CB', { [`${MES}-11`]: [bloco('a-l11')] })] }],
};
const item = (alocacaoId: string, deixa: string, assume: string, data: string): Permuta['itens'][0] => ({
  alocacaoId, data, letra: 'A', inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', deixa: { militarId: `m-${deixa}`, nome: `CB ${deixa}` }, assume: { militarId: `m-${assume}`, nome: `CB ${assume}` }, vaga: null,
});
const PERMUTA: Permuta = {
  id: 'p-13', numero: '13/2026', situacao: 'aguardando_aprovacao', motivo: 'Consulta médica no dia 9.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-27T13:12:00Z', decididaPor: null, decididaEm: null, motivoDaRecusa: null, avisos: [],
  numeroSei: null, unidade: { id: 'u-1sb', sigla: '1ª SB' }, podeDecidir: false, podeEscalar: true,
  itens: [item('a-t9', 'TAVARES', 'LIMA', `${MES}-09`), item('a-l11', 'LIMA', 'TAVARES', `${MES}-11`)],
};
const TITULO = 'FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO';
const DOCUMENTO: DocumentoParaOSei = {
  html: `<p class="Texto_Centralizado"><strong>${TITULO}</strong></p><p class="Texto_Justificado">Despacho com &lt;sinais&gt; escapados.</p>`,
  texto: `${TITULO}\n\nDespacho com <sinais> escapados.`,
  permutas: [{ id: 'p-13', numero: '13/2026' }],
  numeroSei: null,
  assinado: true,
  autorizada: true,
};
const DO_PAR: DocumentoParaOSei = { ...DOCUMENTO, permutas: [{ id: 'p-13', numero: '13/2026' }, { id: 'p-14', numero: '14/2026' }] };

function entrar(documento: { status: number; corpo: unknown }, permuta: Permuta = PERMUTA) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
    'GET /api/unidades/u-1sb/permutas': { status: 200, corpo: [permuta] },
    'GET /api/permutas/p-13/documento-sei': documento,
  });
  abrir(`/grade?mes=${MES}`);
  return f;
}
const abrirJanela = async () => {
  await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
  await userEvent.click(await waitFor(() => screen.getByRole('button', { name: /TAVARES, dia 9:/ })));
  const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
  await userEvent.click(painel.getByRole('button', { name: 'Documento para o SEI' }));
  return within(await screen.findByRole('dialog', { name: 'Documento para o SEI' }));
};
const lerBlob = (b: Blob) =>
  new Promise<string>((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result));
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsText(b);
  });
/** Um `ClipboardItem` de brincadeira: guarda os tipos e os blobs. */
class ItemFalso {
  constructor(public itens: Record<string, Blob>) {}
}
const comAreaDeTransferencia = (write: (itens: ItemFalso[]) => Promise<void>) => {
  vi.stubGlobal('ClipboardItem', ItemFalso);
  Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true });
};
afterEach(() => {
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  window.getSelection()?.removeAllRanges();
});

describe('o botão e a janela do Documento para o SEI (6.327)', () => {
  it('o botão está onde estava o "Exportar .docx", e o .docx não existe mais', async () => {
    entrar({ status: 200, corpo: DOCUMENTO });
    await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
    await userEvent.click(await waitFor(() => screen.getByRole('button', { name: /TAVARES, dia 9:/ })));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.getByRole('button', { name: 'Documento para o SEI' })).toBeInTheDocument();
    expect(painel.queryByRole('button', { name: 'Exportar .docx' })).toBeNull();
  });

  it('quem não escala na unidade da permuta não vê o botão', async () => {
    entrar({ status: 200, corpo: DOCUMENTO }, { ...PERMUTA, podeEscalar: false });
    await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
    await userEvent.click(await waitFor(() => screen.getByRole('button', { name: /TAVARES, dia 9:/ })));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.queryByRole('button', { name: 'Documento para o SEI' })).toBeNull();
  });

  it('a janela abre com o título e a prévia do que a API monta, e a prévia é o HTML dela (sinais escapados ficam como texto)', async () => {
    const f = entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    const previa = await janela.findByRole('region', { name: 'Prévia do documento' });
    expect(within(previa).getByText(TITULO).tagName).toBe('STRONG');
    expect(previa).toHaveTextContent('Despacho com <sinais> escapados.');
    expect(previa.querySelector('sinais')).toBeNull();
    expect(janela.getByText('Permuta nº 13/2026.')).toBeInTheDocument();
    expect(janela.queryByText(/turnos seguidos/)).toBeNull();
    expect(chamadasA(f, 'GET /api/permutas/p-13/documento-sei')).toBe(1);
  });

  it('quando juntou os turnos seguidos, a janela diz quais são as duas permutas (D5)', async () => {
    entrar({ status: 200, corpo: DO_PAR });
    const janela = await abrirJanela();
    expect(await janela.findByText('Um documento só para as permutas nº 13/2026 e nº 14/2026 (turnos seguidos).')).toBeInTheDocument();
    expect(janela.queryByText(/as 24 h/)).toBeNull();
  });

  it('com número SEI, a janela diz qual é (P4)', async () => {
    entrar({ status: 200, corpo: { ...DOCUMENTO, numeroSei: '0001.2026.000123' } });
    const janela = await abrirJanela();
    expect(await janela.findByText('Número SEI: 0001.2026.000123.')).toBeInTheDocument();
  });

  it('sem número SEI, a janela não fala dele', async () => {
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    await janela.findByRole('region', { name: 'Prévia do documento' });
    expect(janela.queryByText(/Número SEI/)).toBeNull();
  });

  it('antes de autorizada, a janela avisa que o documento sai sem o nome e o cargo de quem autoriza (P5)', async () => {
    entrar({ status: 200, corpo: { ...DOCUMENTO, assinado: false, autorizada: false } });
    const janela = await abrirJanela();
    expect(await janela.findByText('Antes de autorizada, o documento sai sem o nome e o cargo de quem autoriza: complete no SEI.')).toBeInTheDocument();
  });

  it('nas 24 h, com uma permuta autorizada e a outra aguardando, a janela diz "autorizadas as duas": quem falta pode ser a outra (9.4.1)', async () => {
    entrar({ status: 200, corpo: { ...DO_PAR, assinado: false, autorizada: false } });
    const janela = await abrirJanela();
    expect(await janela.findByText('Antes de autorizadas as duas, o documento sai sem o nome e o cargo de quem autoriza: complete no SEI.')).toBeInTheDocument();
    expect(janela.queryByText(/Antes de autorizada,/)).toBeNull();
  });

  it('autorizada, mas sem quem assina (a conta de quem autorizou foi apagada): a frase não diz "antes de autorizada" (9.4.1)', async () => {
    entrar({ status: 200, corpo: { ...DOCUMENTO, assinado: false, autorizada: true } });
    const janela = await abrirJanela();
    expect(await janela.findByText('O documento sai sem o nome e o cargo de quem autoriza: complete no SEI.')).toBeInTheDocument();
    expect(janela.queryByText(/Antes de autorizada/)).toBeNull();
  });

  it('depois de autorizada, o aviso não aparece', async () => {
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    await janela.findByRole('region', { name: 'Prévia do documento' });
    expect(janela.queryByText(/Antes de autorizada/)).toBeNull();
  });

  it('"Copiar" manda o HTML e o texto puro para a área de transferência e avisa para colar com Ctrl+V', async () => {
    const escrever = vi.fn(async (_: ItemFalso[]) => undefined);
    comAreaDeTransferencia(escrever);
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    await janela.findByRole('region', { name: 'Prévia do documento' });
    await userEvent.click(janela.getByRole('button', { name: 'Copiar' }));
    await waitFor(() => expect(escrever).toHaveBeenCalledTimes(1));
    const [item] = escrever.mock.calls[0]![0];
    expect(Object.keys(item!.itens).sort()).toEqual(['text/html', 'text/plain']);
    expect(item!.itens['text/html']!.type).toBe('text/html');
    expect(await lerBlob(item!.itens['text/html']!)).toBe(DOCUMENTO.html);
    expect(await lerBlob(item!.itens['text/plain']!)).toBe(DOCUMENTO.texto);
    expect(await janela.findByRole('status')).toHaveTextContent('Copiado. Cole no SEI com Ctrl+V.');
    expect(janela.queryByRole('alert')).toBeNull();
  });

  it('com a cópia recusada pelo navegador: a frase de selecionar, e a prévia fica selecionada', async () => {
    comAreaDeTransferencia(vi.fn(async () => { throw new DOMException('negado', 'NotAllowedError'); }));
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    await janela.findByRole('region', { name: 'Prévia do documento' });
    await userEvent.click(janela.getByRole('button', { name: 'Copiar' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Não deu para copiar. Selecione o texto e use Ctrl+C.');
    expect(janela.queryByRole('status')).toBeNull();
    expect(window.getSelection()?.toString()).toContain(TITULO);
  });

  it('sem `ClipboardItem` (navegador antigo ou página sem https): a mesma frase e a prévia selecionada', async () => {
    vi.stubGlobal('ClipboardItem', undefined);
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    await janela.findByRole('region', { name: 'Prévia do documento' });
    await userEvent.click(janela.getByRole('button', { name: 'Copiar' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Não deu para copiar. Selecione o texto e use Ctrl+C.');
    expect(window.getSelection()?.toString()).toContain(TITULO);
  });

  it('o texto da prévia pode ser selecionado à mão (sem `user-select: none`)', async () => {
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    const previa = await janela.findByRole('region', { name: 'Prévia do documento' });
    expect(previa.className).toContain('select-text');
    expect(previa).toHaveAttribute('tabindex', '0');
  });

  it('"Copiar" espera o documento chegar; "Fechar" fecha a janela', async () => {
    entrar({ status: 200, corpo: DOCUMENTO });
    const janela = await abrirJanela();
    await janela.findByRole('region', { name: 'Prévia do documento' });
    expect(janela.getByRole('button', { name: 'Copiar' })).toBeEnabled();
    await userEvent.click(janela.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Documento para o SEI' })).toBeNull());
  });

  it('a recusa da API (a permuta mudou de situação) aparece na janela, sem prévia e com o Copiar desligado', async () => {
    entrar({ status: 409, corpo: { erro: 'Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.' } });
    const janela = await abrirJanela();
    expect(await janela.findByRole('alert')).toHaveTextContent('Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.');
    expect(janela.queryByRole('region', { name: 'Prévia do documento' })).toBeNull();
    expect(janela.getByRole('button', { name: 'Copiar' })).toBeDisabled();
  });
});
