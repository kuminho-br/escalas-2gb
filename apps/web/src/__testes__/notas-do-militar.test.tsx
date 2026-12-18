import type { NotaDoMilitar, SugestoesDeLembrete } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hoje, somarDias } from '@/lib/meses';
import { apiDaFicha } from './apoio-ficha';
import { abrir, chamadasA, corpoEnviado } from './apoio';

// 6.130, Task 4: o quadro de notas e a janela "Escrever nota"; 6.248: o quadro em duas linhas por nota (prancha do item 223). Dados fictícios; os dias saem do dia de hoje.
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
  // 6.248: cada nota em duas linhas: o texto (e o "Encerrar", pequeno, à direita) e, em cinza, autor e data · prazo · lembrete
  it('cada nota é um quadrado: o texto (até 4 linhas) e, no pé, só o sino do lembrete; quem escreveu e o prazo ainda por vencer ficam atrás do i (6.253, item 228)', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(q.getByRole('heading', { name: /Notas/ })).toHaveTextContent('Notas2');
    const comPrazo = q.getByRole('article', { name: 'Nota de SD QUIRINO' });
    // o texto, limitado a 4 linhas; nada de autor, de data nem de prazo à vista
    const texto = comPrazo.querySelector(':scope > p')!;
    expect(texto).toHaveTextContent('Pedir a cópia da certidão de casamento para trocar o nome completo.');
    expect(texto.className).toContain('line-clamp-4');
    expect(comPrazo).not.toHaveTextContent(/SD QUIRINO|03\/12|prazo|faltam/);
    // o sino com a conta (a pessoa conta 1 e a unidade, as pessoas dela: 1 de 3) e o "Encerrar" no pé, à direita
    const pe = comPrazo.querySelector('footer')!;
    expect(within(pe as HTMLElement).getByRole('button', { name: 'Lembrete: 1 de 3 cumpriu' })).toHaveTextContent('1 de 3');
    const encerrar = within(pe as HTMLElement).getByRole('button', { name: /^Encerrar a nota:/ });
    expect(encerrar).toHaveTextContent('Encerrar');
    expect(encerrar.className).toContain('ml-auto');
    // sem lembrete, o pé não fala dele
    expect(within(q.getByRole('article', { name: 'Nota de CB SOUZA' })).queryByRole('button', { name: /^Lembrete/ })).toBeNull();
    // o quadro não tem o friso escuro do alto
    expect(q.getByRole('heading', { name: /Notas/ }).closest('section')!.className).not.toContain('shadow-');
  });

  it('o i mostra quem escreveu, quando e o prazo (e quem encerra, se não for você); tocar de novo esconde', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO, NOTA_ATRASADA]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const dia = somarDias(hoje(), 5);
    const quirino = within(q.getByRole('article', { name: 'Nota de SD QUIRINO' }));
    const i = quirino.getByRole('button', { name: 'Detalhes da nota' });
    expect(i).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(i);
    expect(i).toHaveAttribute('aria-expanded', 'true');
    expect(i).toHaveAccessibleName('Esconder os detalhes da nota');
    expect(quirino.getByText('SD QUIRINO, 03/12')).toBeInTheDocument();
    expect(quirino.getByText(`prazo ${dia.slice(8)}/${dia.slice(5, 7)}, faltam 5 dias`)).toBeInTheDocument();
    // com o i aberto o texto aparece inteiro
    expect(quirino.getByText(/^Pedir a cópia da certidão/).className).not.toContain('line-clamp');
    await userEvent.click(i);
    expect(quirino.queryByText('SD QUIRINO, 03/12')).toBeNull();
    // a nota da Escalas de quem não encerra diz quem encerra; a da própria pessoa diz "você"
    const souza = within(q.getByRole('article', { name: 'Nota de CB SOUZA' }));
    await userEvent.click(souza.getByRole('button', { name: 'Detalhes da nota' }));
    expect(souza.getByText('sem prazo')).toBeInTheDocument();
    expect(souza.getByText('só quem escala o militar encerra')).toBeInTheDocument();
    await userEvent.click(within(q.getByRole('article', { name: 'Nota de SD ANDRADE' })).getByRole('button', { name: 'Detalhes da nota' }));
    expect(q.getByText('você, 03/12')).toBeInTheDocument();
  });
  it('só o prazo vencido fica à vista ("venceu dd/mm", em tom de pendência); os outros textos do prazo ficam atrás do i', async () => {
    const ddmm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
    apiDaFicha({}, undefined, undefined, [
      nota({ id: 'p0', texto: 'Sem data', autor: 'CB A' }),
      nota({ id: 'p1', texto: 'Para hoje', prazo: hoje(), autor: 'CB B' }),
      nota({ id: 'p2', texto: 'Para amanhã', prazo: somarDias(hoje(), 1), autor: 'CB C' }),
      nota({ id: 'p3', texto: 'Mais adiante', prazo: somarDias(hoje(), 3), autor: 'CB D' }),
      nota({ id: 'p4', texto: 'Já passou', prazo: somarDias(hoje(), -3), autor: 'CB E' }),
    ]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    // à vista: só o vencido
    const vencido = q.getByText(`venceu ${ddmm(somarDias(hoje(), -3))}`);
    expect(vencido.className).toContain('text-pendencia');
    expect(within(q.getByRole('article', { name: 'Nota de CB E' })).getByText(/^venceu/)).toBe(vencido);
    expect(q.queryByText(/^sem prazo$|^prazo \d\d\/\d\d, /)).toBeNull();
    // atrás do i: o texto completo de cada prazo
    for (const nome of ['A', 'B', 'C', 'D', 'E']) await userEvent.click(within(q.getByRole('article', { name: `Nota de CB ${nome}` })).getByRole('button', { name: 'Detalhes da nota' }));
    expect(q.getByText('sem prazo')).toBeInTheDocument();
    expect(q.getByText(`prazo ${ddmm(hoje())}, hoje`)).toBeInTheDocument();
    expect(q.getByText(`prazo ${ddmm(somarDias(hoje(), 1))}, amanhã`)).toBeInTheDocument();
    expect(q.getByText(`prazo ${ddmm(somarDias(hoje(), 3))}, faltam 3 dias`)).toBeInTheDocument();
    expect(q.getByText(`prazo venceu em ${ddmm(somarDias(hoje(), -3))}`).className).toContain('text-pendencia');
    // só o vencido leva a cor de pendência; não há selo "Atrasada" nem o tom âmbar da nota inteira
    expect(q.queryByText('Atrasada')).toBeNull();
  });
  it('o lembrete abre a lista de pessoas, uma por linha (a pessoa cumpriu ou não; a unidade, quantas pessoas e quantas cumpriram); fica verde quando todos cumpriram', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_ATRASADA]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const quirino = q.getByRole('article', { name: 'Nota de SD QUIRINO' });
    const lembrete = within(quirino).getByRole('button', { name: /^Lembrete: 1 de 3 cumpriu/ });
    expect(lembrete).toHaveAttribute('aria-expanded', 'false');
    expect(lembrete.className).not.toContain('text-aprovado');
    expect(within(quirino).queryByRole('list', { name: 'Lembra' })).toBeNull();
    await userEvent.click(lembrete);
    expect(lembrete).toHaveAttribute('aria-expanded', 'true');
    const lembra = within(within(quirino).getByRole('list', { name: 'Lembra' }));
    expect(lembra.getAllByRole('listitem')).toHaveLength(2);
    expect(lembra.getByText('CB SOUZA')).toBeInTheDocument();
    expect(lembra.getByText('não cumpriu')).toBeInTheDocument();
    expect(lembra.getByText('Pecúlio do 2º GB')).toBeInTheDocument();
    expect(lembra.getByText('2 pessoas, 1 cumpriu')).toBeInTheDocument();
    await userEvent.click(lembrete);
    expect(within(quirino).queryByRole('list', { name: 'Lembra' })).toBeNull();
    // a pessoa que cumpriu é a própria: "Você"; todos cumpriram, o lembrete fica verde
    const andrade = q.getByRole('article', { name: 'Nota de SD ANDRADE' });
    const verde = within(andrade).getByRole('button', { name: /^Lembrete: 1 de 1 cumpriu/ });
    expect(verde.className).toContain('text-aprovado');
    await userEvent.click(verde);
    expect(within(andrade).getByText('Você')).toBeInTheDocument();
    expect(within(andrade).getByText(/^cumpriu em \d\d\/\d\d$/)).toBeInTheDocument();
  });

  it('a nota do Pecúlio leva o selo "Pecúlio" no quadrado; a das Escalas não', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO, NOTA_ATRASADA]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(within(q.getByRole('article', { name: 'Nota de SD QUIRINO' })).getByText('Pecúlio')).toBeInTheDocument();
    expect(within(q.getByRole('article', { name: 'Nota de CB SOUZA' })).queryByText('Pecúlio')).toBeNull();
  });

  it('o sino abre a lista de quem foi lembrado, e o quadrado passa a ocupar dois lugares; fechar devolve', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const quadrado = q.getByRole('article', { name: 'Nota de SD QUIRINO' });
    expect(quadrado.className).not.toContain('col-span-2');
    await userEvent.click(within(quadrado).getByRole('button', { name: /^Lembrete: 1 de 3/ }));
    expect(quadrado.className).toContain('col-span-2');
    expect(within(quadrado).getByRole('list', { name: 'Lembra' })).toBeInTheDocument();
    await userEvent.click(within(quadrado).getByRole('button', { name: /^Lembrete: 1 de 3/ }));
    expect(quadrado.className).not.toContain('col-span-2');
  });

  it('o "Escrever nota" é o último quadrado, tracejado, e não há botão no cabeçalho', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO, NOTA_SEM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const escrever = q.getByRole('button', { name: 'Escrever nota' });
    expect(escrever.className).toContain('border-dashed');
    expect(escrever.parentElement!.lastElementChild).toBe(escrever);
    expect(escrever.closest('header')).toBeNull();
    expect(q.queryByText('Nenhuma nota aberta.')).toBeNull();
  });

  it('o quadro tem três quadrados por linha na janela e dois no celular (a grade de colunas muda pela largura do quadro)', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const grade = q.getByRole('button', { name: 'Escrever nota' }).parentElement!;
    expect(grade.className).toContain('grid-cols-2');
    expect(grade.className).toContain('@min-[34rem]:grid-cols-3');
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

  it('sem nota aberta, o "Escrever nota" fica sozinho e diz "Nenhuma nota aberta."', async () => {
    apiDaFicha();
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const escrever = q.getByRole('button', { name: 'Escrever nota' });
    expect(escrever).toHaveTextContent('Nenhuma nota aberta.');
    // o leitor de tela ouve "Nenhuma nota aberta." como descrição do botão
    expect(escrever).toHaveAccessibleDescription('Nenhuma nota aberta.');
    expect(q.queryAllByRole('article')).toHaveLength(0);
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
  it('"Encerrar" só para quem pode: quem não pode lê quem encerra, atrás do i', async () => {
    apiDaFicha({}, undefined, undefined, [nota({ id: 'a', texto: 'Nota do Pecúlio', modulo: 'peculio', podeEncerrar: false }), nota({ id: 'b', texto: 'Nota das Escalas', modulo: 'escalas', podeEncerrar: false, autor: 'CB SOUZA' }), nota({ id: 'c', texto: 'Nota que posso encerrar', podeEncerrar: true })]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    expect(q.queryByText(/só quem/)).toBeNull();
    for (const i of q.getAllByRole('button', { name: 'Detalhes da nota' })) await userEvent.click(i);
    expect(q.getByText('só quem cuida do Pecúlio encerra')).toBeInTheDocument();
    expect(q.getByText('só quem escala o militar encerra')).toBeInTheDocument();
    expect(q.getAllByRole('button', { name: /^Encerrar a nota:/ })).toHaveLength(1);
  });

  it('o "Encerrar" aberto ocupa a largura toda do quadro, com o "O que foi feito"; sem o i enquanto encerra', async () => {
    apiDaFicha({}, undefined, undefined, [NOTA_COM_PRAZO]);
    abrir('/peculio/militar/m1');
    const q = await quadro();
    const quadrado = q.getByRole('article', { name: 'Nota de SD QUIRINO' });
    expect(quadrado.className).not.toContain('col-span-full');
    await userEvent.click(within(quadrado).getByRole('button', { name: /^Encerrar a nota:/ }));
    expect(quadrado.className).toContain('col-span-full');
    expect(within(quadrado).getByLabelText(/O que foi feito/)).toBeInTheDocument();
    // o foco vai para o "O que foi feito"
    expect(within(quadrado).getByLabelText(/O que foi feito/)).toHaveFocus();
    expect(within(quadrado).queryByRole('button', { name: /Detalhes da nota/ })).toBeNull();
    await userEvent.click(within(quadrado).getByRole('button', { name: 'Voltar' }));
    expect(quadrado.className).not.toContain('col-span-full');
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
