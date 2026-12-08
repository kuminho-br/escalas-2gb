// 6.140.1: a janela "Permuta" com os dois caminhos ("Já combinei com um militar" e "Buscar quem pode trocar › Ver a lista"). Dados fictícios.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, type simularApi } from './apoio';
import { apiDaMinhaEscala, LISTA, permuta, ROTA_DA_LISTA, SERVICOS } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

fixarHoje('2026-12-08');

const ENVIAR = 'POST /api/minhas-permutas';
const ENVIADA = { status: 201, corpo: permuta('p-9', '15/2026', 'aguardando_aceite', ['s3', 9], ['v17', 17]) };

async function janela(extra: Parameters<typeof simularApi>[0] = {}) {
  const f = apiDaMinhaEscala(SERVICOS, [], { [ROTA_DA_LISTA]: { status: 200, corpo: LISTA }, [ENVIAR]: ENVIADA, ...extra });
  abrir('/minha-escala?mes=2026-12');
  await userEvent.click(await screen.findByRole('button', { name: /^Permuta do serviço do dia 9,/ }));
  return { f, d: within(await screen.findByRole('dialog', { name: 'Permuta' })) };
}
type Dentro = Awaited<ReturnType<typeof janela>>['d'];
const caminho1 = async (d: Dentro) => userEvent.click(await d.findByRole('button', { name: /Já combinei com um militar/ }));
const verALista = async (d: Dentro) => {
  await userEvent.click(await d.findByRole('button', { name: /Buscar quem pode trocar/ }));
  await userEvent.click(await d.findByRole('button', { name: /Ver a lista/ }));
};
const motivo = (d: Dentro) => d.getByLabelText('Motivo (obrigatório)');
const opcoes = (d: Dentro) => within(d.getByRole('list', { name: /que troca|pode trocar/ })).getAllByRole('button');

describe('a janela "Permuta"', () => {
  it('abre com o serviço que o militar deixa e os dois caminhos', async () => {
    const { d } = await janela();
    expect(await d.findByText('Dois jeitos de trocar. O motivo é sempre obrigatório, e o outro militar sempre aceita.')).toBeInTheDocument();
    expect(d.getByText('qua 9, Pronto 8h às 20h')).toBeInTheDocument();
    expect(d.getByText('Você deixa este serviço · ABT · Socorrista')).toBeInTheDocument();
    expect(d.getByRole('button', { name: /Já combinei com um militar/ })).toBeInTheDocument();
    expect(d.getByRole('button', { name: /Buscar quem pode trocar/ })).toHaveTextContent('Veja a lista de quem pode trocar com este serviço, ou publique uma oferta no mural e escolha entre as respostas.');
  });

  it('o caminho 1 só lista quem tem serviço que serve, e envia o pedido com o motivo', async () => {
    const { f, d } = await janela();
    await caminho1(d);
    const militar = d.getByRole('combobox', { name: 'Militar' });
    expect([...militar.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Escolha o militar', '3º SGT VIEIRA', 'CB LIMA', 'SD COSTA']);
    expect(d.getByText('Só aparece quem tem, neste mês, um serviço que pode trocar com o seu.')).toBeInTheDocument();
    expect(d.queryByRole('list', { name: 'Serviço dele que troca com o seu' })).toBeNull();
    await userEvent.selectOptions(militar, '3º SGT VIEIRA');
    expect(opcoes(d).map((b) => b.textContent)).toHaveLength(2);
    const envia = d.getByRole('button', { name: 'Enviar pedido a 3º SGT VIEIRA' });
    expect(envia).toBeDisabled();
    await userEvent.click(opcoes(d)[0]!);
    await userEvent.type(motivo(d), 'Consulta médica.');
    await userEvent.click(envia);
    await waitFor(() => expect(chamadasA(f, ENVIAR)).toBe(1));
    expect(corpoEnviado(f, ENVIAR)).toEqual({ minhaAlocacao: 's3', alocacaoDoColega: 'v17', motivo: 'Consulta médica.' });
    expect(await d.findByText('Pedido enviado a 3º SGT VIEIRA')).toBeInTheDocument();
    expect(d.getByText('3º SGT VIEIRA aceita ou recusa; aceito, o pedido vai ao gestor da unidade. Você acompanha na aba Permutas.')).toBeInTheDocument();
    await userEvent.click(d.getAllByRole('button', { name: 'Fechar' })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('o motivo é obrigatório', async () => {
    const { f, d } = await janela();
    await caminho1(d);
    await userEvent.selectOptions(d.getByRole('combobox', { name: 'Militar' }), 'CB LIMA');
    await userEvent.click(opcoes(d)[0]!);
    const envia = d.getByRole('button', { name: 'Enviar pedido a CB LIMA' });
    expect(envia).toBeDisabled();
    await userEvent.type(motivo(d), '  a ');
    expect(envia).toBeDisabled();
    await userEvent.type(motivo(d), 'ula');
    expect(envia).toBeEnabled();
    expect(chamadasA(f, ENVIAR)).toBe(0);
  });

  it('o caminho 2A lista os serviços com o nome do militar', async () => {
    const { f, d } = await janela();
    await userEvent.click(await d.findByRole('button', { name: /Buscar quem pode trocar/ }));
    expect(d.getByRole('button', { name: /Ver a lista/ })).toHaveTextContent('4 serviços podem trocar com o seu. Você escolhe um e manda o pedido; o militar aceita ou recusa.');
    await userEvent.click(d.getByRole('button', { name: /Ver a lista/ }));
    expect(d.getByText('Quem pode trocar com este serviço')).toBeInTheDocument();
    const lista = opcoes(d);
    expect(lista).toHaveLength(4);
    expect(lista[0]).toHaveTextContent('11sexSD COSTAPronto, 20h às 8h · Socorrista da APH');
    expect(d.getByRole('button', { name: 'Enviar pedido' })).toBeDisabled();
    await userEvent.click(lista[2]!);
    expect(lista[2]).toHaveAttribute('aria-pressed', 'true');
    // a observação da conferência vem resumida (6.109)
    expect(d.getByText('Há uma observação neste serviço; o gestor vai conferir.')).toBeInTheDocument();
    expect(d.queryByText(/sem a CNH/)).toBeNull();
    await userEvent.type(motivo(d), 'Curso');
    await userEvent.click(d.getByRole('button', { name: 'Enviar pedido a 3º SGT VIEIRA' }));
    await waitFor(() => expect(chamadasA(f, ENVIAR)).toBe(1));
    expect(corpoEnviado(f, ENVIAR)).toEqual({ minhaAlocacao: 's3', alocacaoDoColega: 'v20', motivo: 'Curso' });
  });

  it('"Voltar" desfaz um passo, e fechar a janela não envia nada', async () => {
    const { f, d } = await janela();
    await verALista(d);
    await userEvent.click(d.getByRole('button', { name: 'Voltar' }));
    expect(d.getByRole('button', { name: /Ver a lista/ })).toBeInTheDocument();
    await userEvent.click(d.getByRole('button', { name: 'Voltar' }));
    expect(d.getByRole('button', { name: /Já combinei com um militar/ })).toBeInTheDocument();
    // o primeiro passo não tem rodapé (como no mockup): fecha pelo X
    await userEvent.click(d.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, ENVIAR)).toBe(0);
  });

  it('sem nenhum serviço que sirva, a janela diz o porquê', async () => {
    const { d } = await janela({
      [ROTA_DA_LISTA]: { status: 200, corpo: { servicos: [], porQueNenhum: ['serviços iguais', 'de mesma duração', 'em escala em prévia ou publicada', 'de hoje em diante', 'de quem não está noutra permuta'] } },
    });
    expect(await d.findByText('Ninguém pode trocar com este serviço agora.')).toBeInTheDocument();
    expect(d.getByText('Nenhum militar tem, neste mês, um serviço que possa trocar com este.')).toBeInTheDocument();
    expect(d.getByText('Só entram serviços iguais, de mesma duração, em escala em prévia ou publicada, de hoje em diante, e de quem não está noutra permuta.')).toBeInTheDocument();
    expect(d.queryByRole('button', { name: /Já combinei/ })).toBeNull();
    expect(d.getAllByRole('button', { name: 'Fechar' }).length).toBeGreaterThan(0);
  });

  it('a recusa da API aparece na janela, que continua aberta', async () => {
    const { d } = await janela({ [ENVIAR]: { status: 409, corpo: { erro: 'Não dá para pedir: SD ANDRADE já está escalado nesse horário.' } } });
    await verALista(d);
    await userEvent.click(opcoes(d)[0]!);
    await userEvent.type(motivo(d), 'Consulta');
    await userEvent.click(d.getByRole('button', { name: /^Enviar pedido a/ }));
    expect(await d.findByRole('alert')).toHaveTextContent('Não dá para pedir: SD ANDRADE já está escalado nesse horário.');
    expect(motivo(d)).toHaveValue('Consulta');
  });

  it('se a lista falha, a janela diz a frase da API', async () => {
    const { d } = await janela({ [ROTA_DA_LISTA]: { status: 409, corpo: { erro: 'Este serviço já está numa permuta.' } } });
    expect(await d.findByRole('alert')).toHaveTextContent('Este serviço já está numa permuta.');
  });

  it('nenhum texto diz "colega"', async () => {
    const { d } = await janela();
    const textos = [screen.getByRole('dialog').textContent];
    await caminho1(d);
    await userEvent.selectOptions(d.getByRole('combobox', { name: 'Militar' }), '3º SGT VIEIRA');
    textos.push(screen.getByRole('dialog').textContent);
    await userEvent.click(d.getByRole('button', { name: 'Voltar' }));
    await verALista(d);
    textos.push(screen.getByRole('dialog').textContent);
    expect(textos.join(' ')).not.toMatch(/colega/i);
  });
});
