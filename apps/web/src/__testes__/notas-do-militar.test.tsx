import type { NotaDoMilitar, SugestoesDeLembrete } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hoje, somarDias } from '@/lib/meses';
import { apiDaFicha } from './apoio-ficha';
import { abrir, chamadasA, corpoEnviado } from './apoio';

// 6.130, Task 4: o quadro de notas e a janela "Escrever nota". Dados fictícios; os dias saem do dia de hoje.
const nota = (n: Partial<NotaDoMilitar> & Pick<NotaDoMilitar, 'id' | 'texto'>): NotaDoMilitar => ({
  prazo: null, modulo: 'peculio', autor: 'SD QUIRINO', autorId: 'u-outro', criadaEm: '2026-12-03', lembretes: [], podeEncerrar: true, encerrada: null, ...n,
});
const NOTA_COM_PRAZO = nota({
  id: 'n1', texto: 'Pedir a cópia da certidão de casamento para trocar o nome completo.', prazo: somarDias(hoje(), 5),
  lembretes: [
    { tipo: 'pessoa', missaoId: 'ms1', militarId: 'm9', nome: 'CB SOUZA', cumpriu: false, cumpridaEm: null },
    { tipo: 'unidade', missaoId: 'ms2', unidadeId: 'u-2gb', sigla: '2º GB', assunto: 'peculio', rotulo: 'Pecúlio do 2º GB', destinatarios: 2, cumpriram: 1 },
  ],
});
const NOTA_SEM_PRAZO = nota({ id: 'n2', texto: 'Ele prefere ser chamado pelo telefone pessoal.', modulo: 'escalas', autor: 'CB SOUZA', podeEncerrar: false });
const NOTA_ATRASADA = nota({ id: 'n3', texto: 'Conferir o processo do PJES antes de fechar a escala.', prazo: somarDias(hoje(), -3), autorId: 'u1', autor: 'SD ANDRADE', lembretes: [{ tipo: 'pessoa', missaoId: 'ms3', militarId: 'm1', nome: 'SD ANDRADE', cumpriu: true, cumpridaEm: hoje() }] });
const NOTA_ENCERRADA = nota({ id: 'n4', texto: 'Atualizar o endereço depois da mudança de casa.', prazo: '2026-11-20', encerrada: { em: '2026-11-18', por: 'SD QUIRINO', como: 'Endereço novo registrado.' } });

const SUGESTOES: SugestoesDeLembrete = {
  pessoas: [{ militarId: 'm9', nome: 'CB SOUZA', detalhe: 'Auxiliar administrativo, 1ª SB' }],
  unidades: [
    { unidadeId: 'u-1sb', sigla: '1ª SB', assunto: 'peculio', rotulo: 'Pecúlio da 1ª SB', detalhe: 'Quem cuida do Pecúlio na 1ª SB', pessoas: 2 },
    { unidadeId: 'u-1sb', sigla: '1ª SB', assunto: 'escalas', rotulo: 'Escalante da 1ª SB', detalhe: 'Quem escala na 1ª SB', pessoas: 0 },
  ],
};

const quadro = async () => within(await screen.findByRole('region', { name: 'Notas' }));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe('o quadro de notas da ficha (6.130)', () => {
  it('o quadro mostra a nota com a folha de calendário do prazo', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(q.getByRole('heading', { name: /Notas/ })).toHaveTextContent('Notas2');
    const comPrazo = within(q.getByRole('article', { name: 'Nota de SD QUIRINO' }));
    const dia = somarDias(hoje(), 5);
    // a folhinha: o dia grande e o mês pequeno
    expect(comPrazo.getByText(String(Number(dia.slice(8, 10))))).toBeInTheDocument();
    expect(comPrazo.getByText(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(dia.slice(5, 7)) - 1]!)).toBeInTheDocument();
    expect(comPrazo.getByText(/Prazo: .*, faltam 5 dias\./)).toBeInTheDocument();
    // sem prazo: a folha tracejada e "Sem prazo."
    const semPrazo = within(q.getByRole('article', { name: 'Nota de CB SOUZA' }));
    expect(semPrazo.getByText('sem prazo')).toBeInTheDocument();
    expect(semPrazo.getByText(/Sem prazo\./)).toBeInTheDocument();
    expect(semPrazo.getByText('Só na ficha: não lembra ninguém.')).toBeInTheDocument();
  });

  it('"Escrita por X no Pecúlio em dd/mm"', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO, NOTA_ATRASADA]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(q.getByText(/Escrita por SD QUIRINO no Pecúlio em 03\/12\./)).toBeInTheDocument();
    expect(q.getByText(/Escrita por CB SOUZA nas Escalas em 03\/12\./)).toBeInTheDocument();
    // a nota da própria pessoa diz "você"
    expect(q.getByText(/Escrita por você no Pecúlio em 03\/12\./)).toBeInTheDocument();
  });

  it('quem a nota lembra: a pessoa cumpriu ou não, e a unidade diz quantas pessoas e quantas cumpriram', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_ATRASADA]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const lembra = within(q.getByRole('article', { name: 'Nota de SD QUIRINO' }).querySelector('ul[aria-label="Lembra"]') as HTMLElement);
    expect(lembra.getByText('CB SOUZA')).toBeInTheDocument();
    expect(lembra.getByText('ainda não cumpriu')).toBeInTheDocument();
    expect(lembra.getByText('Pecúlio do 2º GB')).toBeInTheDocument();
    expect(lembra.getByText('2 pessoas, 1 cumpriu')).toBeInTheDocument();
    // quem é a própria pessoa aparece como "Você", com o dia em que cumpriu
    expect(within(q.getByRole('article', { name: 'Nota de SD ANDRADE' })).getByText('Você')).toBeInTheDocument();
    expect(within(q.getByRole('article', { name: 'Nota de SD ANDRADE' })).getByText('cumpriu hoje')).toBeInTheDocument();
  });

  // Review Focus 6: o prazo vencido deixa a folha âmbar, com o selo "Atrasada"
  it('o prazo vencido deixa a folha âmbar e diz "Atrasada" e "O prazo era …"', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_ATRASADA, NOTA_COM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const atrasada = q.getByRole('article', { name: 'Nota de SD ANDRADE' });
    expect(within(atrasada).getByText('Atrasada')).toBeInTheDocument();
    expect(within(atrasada).getByText(/O prazo era /)).toBeInTheDocument();
    expect(atrasada.className).toContain('border-ambar');
    // a nota no prazo não é atrasada
    const noPrazo = q.getByRole('article', { name: 'Nota de SD QUIRINO' });
    expect(within(noPrazo).queryByText('Atrasada')).toBeNull();
    expect(noPrazo.className).not.toContain('border-ambar');
  });

  it('as encerradas ficam recolhidas no pé, com quem encerrou, quando e o que foi feito', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_ENCERRADA]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(q.getByText('Notas encerradas (1)')).toBeInTheDocument();
    expect(q.getByRole('heading', { name: /Notas/ })).toHaveTextContent('Notas1');
    expect(q.getByText('Encerrada por SD QUIRINO em 18/11: Endereço novo registrado.')).toBeInTheDocument();
    // a encerrada não tem "Encerrar"
    expect(within(q.getByText('Atualizar o endereço depois da mudança de casa.').closest('article') as HTMLElement).queryByRole('button', { name: /Encerrar/ })).toBeNull();
  });

  it('sem nota aberta, o quadro diz como começar; a conta do próprio militar (403) não vê o quadro', async () => {
    apiDaFicha();
    abrir('/peculio/militar/m1');
    expect((await quadro()).getByText(/Nenhuma nota aberta\. Escreva uma quando houver algo a cobrar/)).toBeInTheDocument();
  });

  // Review Focus 1 (site): a rota recusa a conta do próprio militar e o quadro nem aparece
  it('com 403 nas notas, o quadro não aparece', async () => {
    apiDaFicha({ 'GET /api/militares/m1/notas': { status: 403, corpo: { erro: 'As notas sobre você não aparecem para você.' } } });
    abrir('/peculio/militar/m1');
    await screen.findByRole('region', { name: 'Identificação' });
    expect(screen.queryByRole('region', { name: 'Notas' })).toBeNull();
    // nem a frase de que não deu para carregar: o militar não sabe que há notas
    expect(screen.queryByText(/Não deu para carregar as notas/)).toBeNull();
  });

  it('se as notas não carregam (erro do servidor), a ficha segue e o quadro diz que não deu', async () => {
    apiDaFicha({ 'GET /api/militares/m1/notas': { status: 500, corpo: { erro: 'Erro interno.' } } });
    abrir('/peculio/militar/m1');
    expect(await screen.findByText('Não deu para carregar as notas. Recarregue a página.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Identificação' })).toBeInTheDocument();
  });
});

describe('"Encerrar" a nota (6.130)', () => {
  it('"Encerrar" só para quem pode: quem não pode lê quem encerra', async () => {
    apiDaFicha({}, undefined, undefined, [nota({ id: 'a', texto: 'Nota do Pecúlio', modulo: 'peculio', podeEncerrar: false }), nota({ id: 'b', texto: 'Nota das Escalas', modulo: 'escalas', podeEncerrar: false, autor: 'CB SOUZA' }), nota({ id: 'c', texto: 'Nota que posso encerrar', podeEncerrar: true })]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(q.getByText('Quem cuida do Pecúlio encerra esta nota.')).toBeInTheDocument();
    expect(q.getByText('Quem escala o militar encerra esta nota.')).toBeInTheDocument();
    expect(q.getAllByRole('button', { name: /^Encerrar a nota:/ })).toHaveLength(1);
  });

  it('encerrar pede o que foi feito (opcional), manda o texto e avisa que a Missão saiu de todos', async () => {
    const f = apiDaFicha({ 'POST /api/notas/n1/encerrar': { status: 204 } }, undefined, undefined, [NOTA_COM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    await userEvent.click(q.getByRole('button', { name: /^Encerrar a nota:/ }));
    const painel = within(q.getByRole('group', { name: 'Encerrar a nota' }));
    expect(painel.getByText(/Encerrar esta nota\? Ela vai para as encerradas, e a Missão sai de todos os lembrados\./)).toBeInTheDocument();
    // voltar fecha o painel sem encerrar
    await userEvent.click(painel.getByRole('button', { name: 'Voltar' }));
    expect(q.queryByRole('group', { name: 'Encerrar a nota' })).toBeNull();
    await userEvent.click(q.getByRole('button', { name: /^Encerrar a nota:/ }));
    await userEvent.type(q.getByLabelText(/O que foi feito/), 'Certidão recebida.');
    await userEvent.click(q.getByRole('button', { name: 'Encerrar nota' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/notas/n1/encerrar')).toEqual({ como: 'Certidão recebida.' }));
    expect(await screen.findByText('Nota encerrada. A Missão saiu de todos os lembrados.')).toBeInTheDocument();
  });

  it('a recusa da API (403) aparece no painel, e nada é dado como encerrado', async () => {
    apiDaFicha({ 'POST /api/notas/n1/encerrar': { status: 403, corpo: { erro: 'Quem cuida do Pecúlio encerra esta nota.' } } }, undefined, undefined, [NOTA_COM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    await userEvent.click(q.getByRole('button', { name: /^Encerrar a nota:/ }));
    await userEvent.click(q.getByRole('button', { name: 'Encerrar nota' }));
    expect(await within(q.getByRole('group', { name: 'Encerrar a nota' })).findByRole('alert')).toHaveTextContent('Quem cuida do Pecúlio encerra esta nota.');
  });
});

describe('a janela "Escrever nota" (6.130)', () => {
  const abrirJanela = async (extra: Parameters<typeof apiDaFicha>[0] = {}) => {
    const f = apiDaFicha({ 'GET /api/militares/m1/notas/sugestoes': { status: 200, corpo: SUGESTOES }, ...extra });
    abrir('/peculio/militar/m1');
    await userEvent.click((await quadro()).getByRole('button', { name: 'Escrever nota' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Escrever nota sobre SD ALENCAR' }));
    return { f, janela };
  };

  it('"Escrever nota" abre a janela com texto, prazo e "Lembrar"', async () => {
    const { janela } = await abrirJanela();
    expect(janela.getByLabelText('Nota')).toHaveAttribute('maxlength', '200');
    expect(janela.getByText('0 de 200')).toBeInTheDocument();
    expect(janela.getByLabelText('Prazo (opcional)')).toHaveAttribute('min', hoje());
    expect(janela.getByLabelText('Lembrar (opcional)')).toHaveAttribute('placeholder', 'Nome de guerra ou unidade');
    await userEvent.type(janela.getByLabelText('Nota'), 'Ligar para ele');
    expect(janela.getByText('14 de 200')).toBeInTheDocument();
  });

  it('as sugestões trazem "Pecúlio da 1ª SB" e "Escalante da 1ª SB", com o subtexto', async () => {
    const { f, janela } = await abrirJanela();
    await userEvent.click(janela.getByRole('button', { name: 'Ver as sugestões' }));
    const lista = within(await janela.findByRole('list', { name: 'Sugestões' }));
    expect(lista.getByText('Pecúlio da 1ª SB')).toBeInTheDocument();
    expect(lista.getByText('Quem cuida do Pecúlio na 1ª SB, 2 pessoas')).toBeInTheDocument();
    expect(lista.getByText('Escalante da 1ª SB')).toBeInTheDocument();
    expect(lista.getByText('Quem escala na 1ª SB, 0 pessoas')).toBeInTheDocument();
    expect(lista.getByText('Auxiliar administrativo, 1ª SB')).toBeInTheDocument();
    expect(chamadasA(f, 'GET /api/militares/m1/notas/sugestoes')).toBeGreaterThan(0);
  });

  it('a busca só vai à API a partir de 2 letras, e o resultado vazio diz "Ninguém com esse nome."', async () => {
    const { f, janela } = await abrirJanela({ 'GET /api/militares/m1/notas/sugestoes': { status: 200, corpo: { pessoas: [], unidades: [] } } });
    await userEvent.type(janela.getByLabelText('Lembrar (opcional)'), 'S');
    expect(chamadasA(f, 'GET /api/militares/m1/notas/sugestoes')).toBe(0);
    await userEvent.type(janela.getByLabelText('Lembrar (opcional)'), 'ou');
    expect(await janela.findByText('Ninguém com esse nome.')).toBeInTheDocument();
  });

  it('a unidade sem ninguém avisa antes de gravar', async () => {
    const { janela } = await abrirJanela();
    await userEvent.click(janela.getByRole('button', { name: 'Ver as sugestões' }));
    await userEvent.click(await janela.findByRole('button', { name: /Escalante da 1ª SB/ }));
    expect(janela.getByRole('status')).toHaveTextContent('Ninguém escala na 1ª SB hoje');
    // a unidade com gente não avisa (a lista de sugestões continua à vista)
    await userEvent.click(await janela.findByRole('button', { name: /Pecúlio da 1ª SB/ }));
    expect(janela.getAllByRole('status')).toHaveLength(1);
  });

  it('escolher põe uma etiqueta com "x"; grava texto, prazo, módulo e quem lembrar; avisa e fecha', async () => {
    const { f, janela } = await abrirJanela({ 'POST /api/militares/m1/notas': { status: 201, corpo: { id: 'n9', semDestinatarios: [] } } });
    await userEvent.type(janela.getByLabelText('Nota'), 'Pedir a certidão');
    const prazo = somarDias(hoje(), 7);
    await userEvent.type(janela.getByLabelText('Prazo (opcional)'), prazo);
    await userEvent.click(janela.getByRole('button', { name: 'Ver as sugestões' }));
    await userEvent.click(await janela.findByRole('button', { name: /CB SOUZA/ }));
    await userEvent.click(await janela.findByRole('button', { name: /Pecúlio da 1ª SB/ }));
    const escolhidos = within(janela.getByRole('list', { name: 'Quem a nota lembra' }));
    expect(escolhidos.getAllByRole('listitem')).toHaveLength(2);
    // tirar uma etiqueta
    await userEvent.click(escolhidos.getByRole('button', { name: 'Tirar CB SOUZA' }));
    expect(escolhidos.getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(await janela.findByRole('button', { name: /CB SOUZA/ }));
    await userEvent.click(janela.getByRole('button', { name: 'Salvar nota' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/notas')).toEqual({
      texto: 'Pedir a certidão', prazo, modulo: 'peculio', lembrar: [{ unidade: 'u-1sb', assunto: 'peculio' }, { pessoa: 'm9' }],
    }));
    expect(await screen.findByText('Nota salva. Quem ela lembra recebe a Missão.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('sem nada escrito, a nota não vai; e uma nota só na ficha avisa que foi salva', async () => {
    const { f, janela } = await abrirJanela({ 'POST /api/militares/m1/notas': { status: 201, corpo: { id: 'n9', semDestinatarios: [] } } });
    await userEvent.click(janela.getByRole('button', { name: 'Salvar nota' }));
    expect(await janela.findByText('Escreva a nota.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/militares/m1/notas')).toBe(0);
    await userEvent.type(janela.getByLabelText('Nota'), 'Só para a ficha');
    await userEvent.click(janela.getByRole('button', { name: 'Salvar nota' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/notas')).toEqual({ texto: 'Só para a ficha', prazo: null, modulo: 'peculio', lembrar: [] }));
    expect(await screen.findByText('Nota salva.')).toBeInTheDocument();
  });

  it('a unidade que ficou sem ninguém é dita depois de gravar, e o erro da API fica na janela', async () => {
    const { janela } = await abrirJanela({ 'POST /api/militares/m1/notas': { status: 201, corpo: { id: 'n9', semDestinatarios: ['Escalante da 1ª SB'] } } });
    await userEvent.type(janela.getByLabelText('Nota'), 'Ligar');
    await userEvent.click(janela.getByRole('button', { name: 'Salvar nota' }));
    expect(await screen.findByText(/Ninguém recebe o lembrete de Escalante da 1ª SB/)).toBeInTheDocument();
  });

  it('a recusa da API aparece na janela, e ela continua aberta', async () => {
    const { janela } = await abrirJanela({ 'POST /api/militares/m1/notas': { status: 403, corpo: { erro: 'Você não cuida do Pecúlio deste militar.' } } });
    await userEvent.type(janela.getByLabelText('Nota'), 'Ligar');
    await userEvent.click(janela.getByRole('button', { name: 'Salvar nota' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Você não cuida do Pecúlio deste militar.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
