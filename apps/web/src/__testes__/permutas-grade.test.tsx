import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlocoDaGrade, DocumentoParaOSei, GradeDoMes, LinhaDaGrade, Permuta } from 'contratos';
import { describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.85, Task 4: o modo Permutas da Grade, o painel da permuta e "Registrar permuta". Dados fictícios (D7), dezembro de 2026.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const DOCUMENTO_SEI: DocumentoParaOSei = {
  html: '<p class="Texto_Centralizado"><strong>FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO</strong></p>',
  texto: 'FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO',
  permutas: [{ id: 'p-12', numero: '12/2026' }],
  numeroSei: null,
  assinado: true,
  autorizada: true,
};
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null, ...extra });
const linha = (nome: string, posto: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto, nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{
    chave: 'eq', nome: 'Alfa',
    linhas: [
      linha('CORREIA', 'SD', { [`${MES}-07`]: [bloco('a-c7', { letra: 'B', inicio: '20:00', fim: '08:00', permuta: { id: 'p-12', numero: '12/2026' } })] }),
      linha('BRAGA', 'SD', { [`${MES}-05`]: [bloco('a-b5', { permuta: { id: 'p-12', numero: '12/2026' } })] }),
      linha('TAVARES', 'CB', { [`${MES}-09`]: [bloco('a-t9')], [`${MES}-14`]: [bloco('a-t14')] }),
      linha('LIMA', 'CB', { [`${MES}-11`]: [bloco('a-l11', { letra: 'B', inicio: '20:00', fim: '08:00' })] }),
      linha('NUNES', '3º SGT', { [`${MES}-20`]: [bloco('a-n20')] }),
    ],
  }],
};
const item = (alocacaoId: string, deixa: string, assume: string, data: string, letra = 'A'): Permuta['itens'][0] => ({
  alocacaoId, data, letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00', servico: 'Pronto', cor: '#2F8F5B', deixa: { militarId: `m-${deixa}`, nome: `SD ${deixa}` }, assume: { militarId: `m-${assume}`, nome: `SD ${assume}` }, vaga: 'Auxiliar da ABT',
});
const AUTORIZADA: Permuta = {
  id: 'p-12', numero: '12/2026', situacao: 'autorizada', motivo: 'Curso de capacitação no dia 7.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-27T13:12:00Z', decididaPor: '2º TEN MARQUES', decididaEm: '2026-11-27T18:40:00Z', motivoDaRecusa: null, numeroSei: null, avisos: [], unidade: { id: 'u-1sb', sigla: '1ª SB' },
  itens: [item('a-b5', 'BRAGA', 'CORREIA', `${MES}-05`), item('a-c7', 'CORREIA', 'BRAGA', `${MES}-07`, 'B')],
};
const PENDENTE: Permuta = {
  id: 'p-13', numero: '13/2026', situacao: 'aguardando_aprovacao', motivo: 'Consulta médica no dia 9.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-28T12:05:00Z', decididaPor: null, decididaEm: null, motivoDaRecusa: null, numeroSei: null, unidade: { id: 'u-1sb', sigla: '1ª SB' },
  avisos: ['SD LIMA não marcou o voluntariado deste horário.'],
  itens: [item('a-t9', 'TAVARES', 'LIMA', `${MES}-09`), item('a-l11', 'LIMA', 'TAVARES', `${MES}-11`, 'B')],
};
const GESTOR: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};

function entrar(eu: EuDaApi = EU_EXEMPLO, extra: Parameters<typeof simularApi>[0] = {}, permutas: Permuta[] = [AUTORIZADA, PENDENTE]) {
  // o gestor do 2º GB trabalha no 2º GB; o escalante, na 1ª SB
  const u = eu === GESTOR ? 'u-gb' : 'u-1sb';
  const f = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/${u}/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/${u}/permutas`]: { status: 200, corpo: permutas },
    ...extra,
  });
  abrir(`/grade?mes=${MES}`);
  return f;
}
const botaoPermutas = () => screen.findByRole('button', { name: /^Permutas/ });
const celula = (nome: string, dia: number) => screen.getByRole('button', { name: new RegExp(`${nome}, dia ${dia}:`) });
const ligarModo = async () => userEvent.click(await botaoPermutas());

describe('o modo Permutas na Grade (6.85)', () => {
  it('o botão mostra a contagem das pendentes', async () => {
    entrar();
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveTextContent('1'));
    expect(botao).toHaveAccessibleName(/Permutas, 1 aguardando aprovação/);
    expect(botao).toHaveAttribute('aria-pressed', 'false');
  });

  it('o modo acende só as permutas, com as pendentes tracejadas', async () => {
    entrar();
    await ligarModo();
    await screen.findByRole('button', { name: /^Registrar permuta$/ });
    const quadrado = (nome: string, dia: number) => celula(nome, dia).querySelector('[title], span.relative')!;
    // a autorizada acesa; a pendente tracejada e acesa; o serviço sem permuta apagado
    await waitFor(() => expect(celula('TAVARES', 9).querySelector('[data-pendente]')).not.toBeNull());
    expect(celula('BRAGA', 5).querySelector('[data-pendente]')).toBeNull();
    expect(celula('BRAGA', 5).querySelector('span.relative')!.className).not.toMatch(/opacity-20/);
    expect(celula('TAVARES', 14).querySelector('span.relative')!.className).toMatch(/opacity-20/);
    expect(quadrado('NUNES', 20).className).toMatch(/opacity-20/);
    // clicar na pendente abre o painel e contorna o par
    await userEvent.click(celula('TAVARES', 9));
    const painel = await screen.findByRole('complementary', { name: 'Permuta 13/2026' });
    expect(painel).toHaveTextContent('Aguardando aprovação');
    await waitFor(() => expect(celula('LIMA', 11).querySelector('[data-par]')).not.toBeNull());
    expect(celula('TAVARES', 9).querySelector('[data-par]')).not.toBeNull();
    // clicar num serviço sem permuta não faz nada
    await userEvent.click(celula('NUNES', 20));
    expect(screen.getByRole('complementary', { name: 'Permuta 13/2026' })).toBeInTheDocument();
  });

  it('Esc (ou Fechar) no painel da permuta devolve o foco à célula de onde ele abriu (6.314)', async () => {
    entrar();
    await ligarModo();
    await screen.findByRole('button', { name: /^Registrar permuta$/ });
    await userEvent.click(celula('TAVARES', 9));
    const painel = await screen.findByRole('complementary', { name: 'Permuta 13/2026' });
    await waitFor(() => expect(painel).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Permuta 13/2026' })).toBeNull());
    await waitFor(() => expect(celula('TAVARES', 9)).toHaveFocus());
    await userEvent.click(celula('TAVARES', 9));
    await userEvent.click(within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' })).getByRole('button', { name: 'Fechar o painel da permuta' }));
    await waitFor(() => expect(celula('TAVARES', 9)).toHaveFocus());
  });

  it('o gestor autoriza pelo painel e a marca aparece', async () => {
    const f = entrar(GESTOR, { 'POST /api/permutas/p-13/autorizar': { status: 200, corpo: { ...PENDENTE, situacao: 'autorizada' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.getByText(/SD TAVARES/)).toBeInTheDocument();
    expect(painel.getByText('Consulta médica no dia 9.')).toBeInTheDocument();
    expect(painel.getByText('SD LIMA não marcou o voluntariado deste horário.')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Autorizar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/permutas/p-13/autorizar')).toBe(1));
    expect(await screen.findByText('Permuta nº 13/2026 autorizada.')).toBeInTheDocument();
  });

  it('Documento para o SEI desde o registro (a pendente e a autorizada); a que espera o colega não tem o botão', async () => {
    const f = entrar(EU_EXEMPLO, { 'GET /api/permutas/p-12/documento-sei': { status: 200, corpo: DOCUMENTO_SEI } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const pendente = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(pendente.getByRole('button', { name: 'Documento para o SEI' })).toBeInTheDocument();
    expect(pendente.queryByRole('button', { name: 'Exportar .docx' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Fechar o painel da permuta' }));
    await userEvent.click(celula('BRAGA', 5));
    await userEvent.click(within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' })).getByRole('button', { name: 'Documento para o SEI' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Documento para o SEI' }));
    expect(await janela.findByRole('region', { name: 'Prévia do documento' })).toHaveTextContent('FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO');
    expect(chamadasA(f, 'GET /api/permutas/p-12/documento-sei')).toBe(1);
  });

  it('Documento para o SEI com 409 (a permuta mudou de situação): a janela mostra a frase e as permutas são lidas de novo', async () => {
    const f = entrar(GESTOR, { 'GET /api/permutas/p-12/documento-sei': { status: 409, corpo: { erro: 'Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('BRAGA', 5)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' }));
    const antes = chamadasA(f, 'GET /api/unidades/u-gb/permutas');
    await userEvent.click(painel.getByRole('button', { name: 'Documento para o SEI' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Documento para o SEI' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.');
    expect(janela.getByRole('button', { name: 'Copiar' })).toBeDisabled();
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-gb/permutas')).toBeGreaterThan(antes));
    // a janela não pede o documento de novo por causa disso
    expect(chamadasA(f, 'GET /api/permutas/p-12/documento-sei')).toBe(1);
  });

  it('o gestor desfaz uma autorizada: o painel confere ao abrir o Desfazer e só então desfaz', async () => {
    const f = entrar(GESTOR, { 'POST /api/permutas/p-12/desfazer/conferir': { status: 200, corpo: { pode: true, motivo: null } }, 'POST /api/permutas/p-12/desfazer': { status: 200, corpo: { ...AUTORIZADA, situacao: 'desfeita' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('BRAGA', 5)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' }));
    expect(painel.getByText('Autorizou')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Desfazer' }));
    const confirmar = await painel.findByRole('button', { name: 'Desfazer a permuta' });
    expect(chamadasA(f, 'POST /api/permutas/p-12/desfazer/conferir')).toBe(1);
    expect(chamadasA(f, 'POST /api/permutas/p-12/desfazer')).toBe(0);
    await userEvent.click(confirmar);
    await waitFor(() => expect(chamadasA(f, 'POST /api/permutas/p-12/desfazer')).toBe(1));
  });

  // 6.109 (item 49)
  it('quando não dá para desfazer, o painel mostra a frase e não oferece confirmar', async () => {
    const frase = 'SD BRAGA não pode voltar ao serviço: choque de horário.';
    const f = entrar(GESTOR, { 'POST /api/permutas/p-12/desfazer/conferir': { status: 200, corpo: { pode: false, motivo: frase } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('BRAGA', 5)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' }));
    await userEvent.click(painel.getByRole('button', { name: 'Desfazer' }));
    expect(await painel.findByText(frase)).toBeInTheDocument();
    expect(painel.queryByRole('button', { name: 'Desfazer a permuta' })).toBeNull();
    await userEvent.click(painel.getByRole('button', { name: 'Voltar' }));
    expect(painel.queryByText(frase)).toBeNull();
    expect(chamadasA(f, 'POST /api/permutas/p-12/desfazer')).toBe(0);
  });

  // 6.109 (item 121)
  it('o painel tem o número SEI, que grava quando muda', async () => {
    const f = entrar(EU_EXEMPLO, { 'PATCH /api/permutas/p-13': { status: 200, corpo: { ...PENDENTE, numeroSei: '12345.000123/2026-01' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    const campo = painel.getByLabelText('Número SEI do documento');
    expect(campo).toHaveValue('');
    expect(painel.queryByRole('button', { name: 'Salvar o número' })).toBeNull();
    await userEvent.type(campo, '12345.000123/2026-01');
    await userEvent.click(painel.getByRole('button', { name: 'Salvar o número' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/permutas/p-13')).toEqual({ numeroSei: '12345.000123/2026-01' }));
    expect(await screen.findByText('Número SEI salvo.')).toBeInTheDocument();
  });

  it('recusar pede o motivo', async () => {
    const f = entrar(GESTOR, { 'POST /api/permutas/p-13/recusar': { status: 200, corpo: { ...PENDENTE, situacao: 'recusada', motivoDaRecusa: 'Falta gente' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    await userEvent.click(painel.getByRole('button', { name: 'Recusar' }));
    const gravar = painel.getAllByRole('button', { name: 'Recusar' })[0]!;
    expect(gravar).toBeDisabled();
    expect(chamadasA(f, 'POST /api/permutas/p-13/recusar')).toBe(0);
    await userEvent.type(painel.getByLabelText('Motivo da recusa (obrigatório)'), 'Falta gente');
    await userEvent.click(gravar);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/p-13/recusar')).toEqual({ motivo: 'Falta gente' }));
  });

  it('o pedido que espera o colega: o gestor só tem Recusar (não autoriza antes do aceite)', async () => {
    const ESPERA: Permuta = { ...PENDENTE, situacao: 'aguardando_aceite' };
    const f = entrar(GESTOR, { 'POST /api/permutas/p-13/recusar': { status: 200, corpo: { ...ESPERA, situacao: 'recusada', motivoDaRecusa: 'Colega sem resposta' } } }, [AUTORIZADA, ESPERA]);
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.queryByRole('button', { name: 'Autorizar' })).toBeNull();
    expect(painel.queryByRole('button', { name: 'Documento para o SEI' })).toBeNull();
    await userEvent.click(painel.getByRole('button', { name: 'Recusar' }));
    await userEvent.type(painel.getByLabelText('Motivo da recusa (obrigatório)'), 'Colega sem resposta');
    await userEvent.click(painel.getAllByRole('button', { name: 'Recusar' })[0]!);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/p-13/recusar')).toEqual({ motivo: 'Colega sem resposta' }));
  });

  it('o escalante vê o painel sem Autorizar e sem Desfazer', async () => {
    entrar(EU_EXEMPLO);
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.queryByRole('button', { name: 'Autorizar' })).toBeNull();
    expect(painel.queryByRole('button', { name: 'Recusar' })).toBeNull();
    expect(painel.getByText('Quem autoriza ou desfaz é o gestor da unidade.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fechar o painel da permuta' }));
    await userEvent.click(celula('BRAGA', 5));
    const aut = within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' }));
    expect(aut.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });
});

describe('Registrar permuta escolhendo na Grade (6.85.1)', () => {
  const CONFERE = (corpo: object) => ({ 'POST /api/permutas/conferir': { status: 200, corpo } });
  const OK = { pode: true, recusa: null, avisos: [], resumo: 'Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).' };
  // as opções do serviço que sai (a-t14 do TAVARES): o NUNES pode; o resto traz o motivo
  const OPCOES = { 'GET /api/permutas/opcoes': { status: 200, corpo: [
    { alocacaoId: 'a-n20', motivo: null }, { alocacaoId: 'a-t9', motivo: 'Já está numa permuta.' }, { alocacaoId: 'a-l11', motivo: 'Função diferente.' }, { alocacaoId: 'a-b5', motivo: 'Já está numa permuta.' }, { alocacaoId: 'a-c7', motivo: 'Já está numa permuta.' },
  ] } };
  // a célula na escolha é um grupo, e cada serviço dela, um botão
  const servicoDe = (nome: string, dia: number) => within(screen.getByRole('group', { name: new RegExp(`${nome}, dia ${dia}:`) })).getByRole('button');
  const FAIXA = (texto: string) => screen.findByText(texto);
  async function ligarFaixa(eu: EuDaApi = GESTOR, extra: Parameters<typeof simularApi>[0] = {}) {
    const f = entrar(eu, { ...OPCOES, ...CONFERE(OK), ...extra });
    await ligarModo();
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar permuta' }));
    await FAIXA('Clique no serviço que sai.');
    return f;
  }
  async function escolherOsDois() {
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    await userEvent.click(servicoDe('NUNES', 20));
    return within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
  }

  it('Registrar permuta liga a faixa com "Clique no serviço que sai."', async () => {
    await ligarFaixa();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    // a célula vira grupo e os serviços viram botões; nada de janela ainda
    expect(servicoDe('TAVARES', 14)).toBeEnabled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('o 1º clique acende só os que podem trocar e hachura os outros com o motivo na dica', async () => {
    const f = await ligarFaixa();
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    expect(chamadasA(f, 'GET /api/permutas/opcoes')).toBe(1);
    expect(servicoDe('TAVARES', 14)).toHaveAttribute('data-sai');
    expect(servicoDe('NUNES', 20)).not.toHaveAttribute('data-travado');
    expect(servicoDe('TAVARES', 9)).toHaveAttribute('data-travado');
    expect(servicoDe('TAVARES', 9)).toHaveAttribute('title', 'Já está numa permuta.');
    expect(servicoDe('LIMA', 11)).toHaveAttribute('title', 'Função diferente.');
    expect(servicoDe('LIMA', 11)).toHaveAttribute('aria-disabled', 'true');
    // clicar num serviço hachurado não abre nada; o motivo vai para a faixa (no toque a dica não aparece)
    await userEvent.click(servicoDe('LIMA', 11));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByRole('alert')).toHaveTextContent('Função diferente.');
  });

  // 6.324: com "Unidades subordinadas" a Grade manda a unidade dela ao pedir as opções (a API traz as outras seções se a unidade liga a permuta entre seções); sem elas, não manda
  const UNIDADES_DO_GB = { 'GET /api/consulta/unidades': { status: 200, corpo: [{ id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-1sb', sigla: '1ª SB', nivel: 4, maeId: 'u-gb' }] } };
  const ultimoPedidoDeOpcoes = (f: ReturnType<typeof simularApi>) =>
    String(f.mock.calls.map(([e]) => String(e instanceof Request ? e.url : e)).filter((u) => u.includes('/api/permutas/opcoes')).at(-1));

  it('a Grade com "Unidades subordinadas" pede as opções com a unidade da Grade (6.324)', async () => {
    const f = entrar(GESTOR, { ...OPCOES, ...CONFERE(OK), ...UNIDADES_DO_GB });
    await userEvent.click(await screen.findByRole('button', { name: 'Unidades subordinadas' }));
    await ligarModo();
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar permuta' }));
    await FAIXA('Clique no serviço que sai.');
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    expect(ultimoPedidoDeOpcoes(f)).toContain('alocacaoId=a-t14');
    expect(ultimoPedidoDeOpcoes(f)).toContain('unidade=u-gb');
  });

  it('sem "Unidades subordinadas", as opções não levam a unidade', async () => {
    const f = await ligarFaixa(GESTOR, UNIDADES_DO_GB);
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    expect(ultimoPedidoDeOpcoes(f)).toContain('alocacaoId=a-t14');
    expect(ultimoPedidoDeOpcoes(f)).not.toContain('unidade=');
  });

  it('o serviço de outra seção que a API trouxe é alvo, e o colega leva a sigla da seção dele na janela (6.324)', async () => {
    const OUTRA_SECAO: LinhaDaGrade = { ...linha('SILVA', 'SD', { [`${MES}-16`]: [bloco('a-s16')] }), unidadeId: 'u-2sb', unidadeSigla: '2ª SB' };
    const grade: GradeDoMes = { ...GRADE, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [...GRADE.grupos[0]!.linhas, OUTRA_SECAO] }] };
    const opcoes = { 'GET /api/permutas/opcoes': { status: 200, corpo: [{ alocacaoId: 'a-n20', motivo: null }, { alocacaoId: 'a-s16', motivo: null }] } };
    await ligarFaixa(GESTOR, { ...opcoes, ...UNIDADES_DO_GB, [`GET /api/unidades/u-gb/grade/${MES}`]: { status: 200, corpo: grade } });
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    expect(servicoDe('SILVA', 16)).not.toHaveAttribute('data-travado');
    await userEvent.click(servicoDe('SILVA', 16));
    const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
    expect(janela.getByText('SD SILVA (2ª SB)')).toBeInTheDocument();
    expect(janela.queryByText('CB TAVARES (1ª SB)')).toBeNull();
  });

  it('o serviço que a API não listou: o do papel Administrativo (de qualquer nome) diz que não entra em permuta; o outro, que é de fora (6.307.1)', async () => {
    const ADMINISTRATIVO = { id: 's-adm', nome: 'Adm', cor: '#8A94A1', tipo: 'ordinario' as const, administrativo: true };
    const grade: GradeDoMes = { ...GRADE, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [
      ...GRADE.grupos[0]!.linhas,
      // "Adm" é o expediente da unidade (marca do papel); o "Expediente" sem a marca é só um serviço de outra escala: o nome não decide mais
      linha('ADMIN', 'SD', { [`${MES}-03`]: [bloco('a-ad3', { servico: ADMINISTRATIVO })], [`${MES}-04`]: [bloco('a-ad4', { servico: { ...ADMINISTRATIVO, id: 's-exp', nome: 'Expediente', administrativo: false } })] }),
    ] }] };
    await ligarFaixa(GESTOR, { [`GET /api/unidades/u-gb/grade/${MES}`]: { status: 200, corpo: grade } });
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    expect(servicoDe('ADMIN', 3)).toHaveAttribute('title', 'Expediente não entra em permuta.');
    expect(servicoDe('ADMIN', 4)).toHaveAttribute('title', 'Fora das escalas desta unidade.');
  });

  it('se o serviço escolhido não pode entrar em permuta, a faixa mostra a frase e continua no 1º passo', async () => {
    await ligarFaixa(GESTOR, { 'GET /api/permutas/opcoes': { status: 409, corpo: { erro: 'Expediente não entra em permuta.' } } });
    await userEvent.click(servicoDe('NUNES', 20));
    expect(await screen.findByRole('alert')).toHaveTextContent('Expediente não entra em permuta.');
    expect(screen.getByText('Clique no serviço que sai.')).toBeInTheDocument();
  });

  it('o 2º clique abre a janela com os dois lados em texto, e sem motivo não grava; com motivo, grava e avisa', async () => {
    const f = await ligarFaixa(GESTOR, { 'POST /api/permutas': { status: 201, corpo: { ...PENDENTE, numero: '14/2026', situacao: 'autorizada' } } });
    const janela = await escolherOsDois();
    const lados = within(janela.getByRole('list', { name: 'Os dois serviços' })).getAllByRole('listitem');
    expect(lados[0]).toHaveTextContent(/CB TAVARES deixa .+, Pronto A → assume .+, Pronto A/);
    expect(lados[1]).toHaveTextContent(/3º SGT NUNES deixa .+, Pronto A → assume .+, Pronto A/);
    expect(await janela.findByText('Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).')).toBeInTheDocument();
    const autorizar = janela.getByRole('button', { name: 'Registrar e autorizar' });
    expect(autorizar).toBeDisabled();
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Compromisso de família');
    expect(autorizar).toBeEnabled();
    await userEvent.click(autorizar);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'a-n20', motivo: 'Compromisso de família', comoGestor: 'autorizar' }));
    expect(await screen.findByText('Permuta nº 14/2026 autorizada.')).toBeInTheDocument();
    // registrada, a faixa sai
    await waitFor(() => expect(screen.queryByText('Agora o serviço do colega.')).toBeNull());
  });

  it('o gestor vê "Registrar e autorizar" e "Só registrar"; o escalante, "Registrar e enviar ao gestor"', async () => {
    await ligarFaixa(GESTOR);
    const g = await escolherOsDois();
    expect(g.getByRole('button', { name: 'Registrar e autorizar' })).toBeInTheDocument();
    expect(g.getByRole('button', { name: 'Só registrar' })).toBeInTheDocument();
    expect(g.queryByRole('button', { name: 'Registrar e enviar ao gestor' })).toBeNull();
  });

  it('o escalante vê só "Registrar e enviar ao gestor"', async () => {
    await ligarFaixa(EU_EXEMPLO);
    const e = await escolherOsDois();
    expect(e.getByRole('button', { name: 'Registrar e enviar ao gestor' })).toBeInTheDocument();
    expect(e.queryByRole('button', { name: 'Registrar e autorizar' })).toBeNull();
    expect(e.queryByRole('button', { name: 'Só registrar' })).toBeNull();
  });

  it('o número SEI vai junto no registro, quando preenchido (6.109)', async () => {
    const f = await ligarFaixa(EU_EXEMPLO, { 'POST /api/permutas': { status: 201, corpo: { ...PENDENTE, numero: '16/2026' } } });
    const janela = await escolherOsDois();
    await userEvent.type(janela.getByLabelText('Número SEI do documento (opcional)'), '12345.000123/2026-01');
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Compromisso de família');
    await userEvent.click(await janela.findByRole('button', { name: 'Registrar e enviar ao gestor' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'a-n20', motivo: 'Compromisso de família', numeroSei: '12345.000123/2026-01' }));
  });

  it('"Só registrar" manda o modo certo e avisa "registrada"', async () => {
    const f = await ligarFaixa(GESTOR, { 'POST /api/permutas': { status: 201, corpo: { ...PENDENTE, numero: '15/2026' } } });
    const janela = await escolherOsDois();
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Curso');
    await userEvent.click(await waitFor(() => { const b = janela.getByRole('button', { name: 'Só registrar' }); if ((b as HTMLButtonElement).disabled) throw new Error('espera'); return b; }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas')).toMatchObject({ comoGestor: 'so-registrar' }));
    expect(await screen.findByText('Permuta nº 15/2026 registrada.')).toBeInTheDocument();
  });

  it('a janela mostra a recusa da conferência (a regra de alocação só aparece aqui) e não deixa gravar', async () => {
    const f = await ligarFaixa(GESTOR, CONFERE({ pode: false, recusa: 'Não dá para registrar: SD NUNES não tem o cadastro de voluntário PJES, que o serviço JES exige.', avisos: [], resumo: '' }));
    const janela = await escolherOsDois();
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Curso');
    expect(await janela.findByRole('alert')).toHaveTextContent('SD NUNES não tem o cadastro de voluntário PJES, que o serviço JES exige.');
    expect(janela.getByRole('button', { name: 'Registrar e autorizar' })).toBeDisabled();
    expect(janela.getByRole('button', { name: 'Só registrar' })).toBeDisabled();
    expect(chamadasA(f, 'POST /api/permutas')).toBe(0);
  });

  it('Trocar num lado volta a faixa àquele passo', async () => {
    await ligarFaixa();
    let janela = await escolherOsDois();
    await userEvent.click(janela.getByRole('button', { name: /^Trocar o serviço de 3º SGT NUNES/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Agora o serviço do colega.')).toBeInTheDocument();
    await userEvent.click(servicoDe('NUNES', 20));
    janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
    await userEvent.click(janela.getByRole('button', { name: /^Trocar o serviço de CB TAVARES/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Clique no serviço que sai.')).toBeInTheDocument();
  });

  it('Esc no 2º passo volta ao 1º; Esc no 1º desliga; nada fica gravado', async () => {
    const f = await ligarFaixa();
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText('Clique no serviço que sai.')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Clique no serviço que sai.')).toBeNull());
    expect(chamadasA(f, 'POST /api/permutas')).toBe(0);
  });

  it('a resposta das opções que chega depois do cancelamento não religa a faixa', async () => {
    const segurada = trava();
    await ligarFaixa(GESTOR, { 'GET /api/permutas/opcoes': { ...OPCOES['GET /api/permutas/opcoes'], espera: segurada.espera } });
    await userEvent.click(servicoDe('TAVARES', 14));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Clique no serviço que sai.')).toBeNull());
    segurada.soltar();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Agora o serviço do colega.')).toBeNull();
    expect(screen.queryByText('Clique no serviço que sai.')).toBeNull();
  });

  it('Cancelar na faixa faz o mesmo que Esc', async () => {
    await ligarFaixa();
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Clique no serviço que sai.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByText('Clique no serviço que sai.')).toBeNull());
  });

  it('ou procure pelo nome: escolher o militar mostra as plaquinhas, e só as que podem trocar são clicáveis', async () => {
    await ligarFaixa();
    await userEvent.click(servicoDe('TAVARES', 14));
    await FAIXA('Agora o serviço do colega.');
    await userEvent.click(servicoDe('NUNES', 20));
    const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
    await userEvent.click(janela.getByRole('button', { name: 'ou procure pelo nome' }));
    await userEvent.type(janela.getByLabelText('Buscar por nome ou matrícula'), 'lim');
    await userEvent.click(await janela.findByRole('button', { name: 'CB LIMA' }));
    const placa = within(janela.getByRole('list', { name: 'Serviços de CB LIMA' })).getByRole('button');
    expect(placa).toHaveAttribute('aria-disabled', 'true');
    expect(placa).toHaveAttribute('title', 'Função diferente.');
    // o NUNES pode: a plaquinha dele é clicável e troca o serviço do colega
    await userEvent.clear(janela.getByLabelText('Buscar por nome ou matrícula'));
    await userEvent.type(janela.getByLabelText('Buscar por nome ou matrícula'), 'nunes');
    await userEvent.click(await janela.findByRole('button', { name: '3º SGT NUNES' }));
    expect(within(janela.getByRole('list', { name: 'Serviços de 3º SGT NUNES' })).getByRole('button')).not.toHaveAttribute('aria-disabled');
  });

  it('no celular, depois do 1º clique a janela abre direto, pela procura pelo nome', async () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    try {
      await ligarFaixa();
      await userEvent.click(servicoDe('TAVARES', 14));
      const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
      // o colega ainda falta: a procura já está aberta, e os botões de gravar esperam
      expect(janela.getByLabelText('Buscar por nome ou matrícula')).toBeInTheDocument();
      expect(janela.getByText('Falta escolher o serviço do colega.')).toBeInTheDocument();
      expect(janela.getByRole('button', { name: 'Registrar e autorizar' })).toBeDisabled();
      await userEvent.type(janela.getByLabelText('Buscar por nome ou matrícula'), 'nunes');
      await userEvent.click(await janela.findByRole('button', { name: '3º SGT NUNES' }));
      await userEvent.click(within(janela.getByRole('list', { name: 'Serviços de 3º SGT NUNES' })).getByRole('button'));
      expect(await janela.findByText('Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).')).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  // 6.109 (item 53)
  it('no celular, com o painel da permuta aberto, a Grade atrás fica inerte', async () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    try {
      entrar();
      await ligarModo();
      const grade = () => document.querySelector('[data-grade]')!;
      expect(grade()).not.toHaveAttribute('inert');
      await userEvent.click(await waitFor(() => celula('BRAGA', 5)));
      await screen.findByRole('complementary', { name: 'Permuta 12/2026' });
      expect(grade()).toHaveAttribute('inert');
      await userEvent.click(screen.getByRole('button', { name: 'Fechar o painel da permuta' }));
      expect(grade()).not.toHaveAttribute('inert');
    } finally {
      window.matchMedia = original;
    }
  });

  it('o botão Permutas tem o tamanho dos outros e fica depois de Expandir grade', async () => {
    entrar(EU_EXEMPLO);
    const permutas = await botaoPermutas();
    expect(permutas).toHaveAttribute('data-size', 'default');
    const expandir = await screen.findByRole('button', { name: 'Expandir grade' });
    expect(expandir.compareDocumentPosition(permutas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('os outros modos: ligar o modo Permutas desliga a faixa', async () => {
    await ligarFaixa();
    await userEvent.click(await botaoPermutas());
    await waitFor(() => expect(screen.queryByText('Clique no serviço que sai.')).toBeNull());
  });
});

describe('Permutar no painel do dia (6.85.1)', () => {
  const PRONTO_A = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
  const PAINEL_DO_TAVARES = {
    militar: { militarId: 'm-TAVARES', posto: 'CB', nomeGuerra: 'TAVARES', matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: [], voluntarioPjes: true },
    data: `${MES}-14`, afastamento: null, disponibilidade: [], choques: [], paresDeChoque: [], opcoes: [],
    servicos: [{ alocacaoId: 'a-t14', escalaId: 'e-ord', escala: 'Ordinário', servico: PRONTO_A, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: 'ABT', funcao: 'Combatente', acumulaCom: [] }],
  };

  it('Permutar no cartão do serviço liga a faixa já no passo do colega, com esse serviço como o que sai', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
      [`GET /api/unidades/u-1sb/permutas`]: { status: 200, corpo: [] },
      [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-TAVARES/dias/${MES}-14`]: { status: 200, corpo: PAINEL_DO_TAVARES },
      'GET /api/permutas/opcoes': { status: 200, corpo: [{ alocacaoId: 'a-n20', motivo: null }] },
    });
    abrir(`/grade?mes=${MES}&militar=m-TAVARES&dia=${MES}-14`);
    const painel = within(await screen.findByRole('complementary', { name: 'Dia de CB TAVARES' }));
    await userEvent.click(await painel.findByRole('button', { name: 'Permutar' }));
    expect(await screen.findByText('Agora o serviço do colega.')).toBeInTheDocument();
    expect(String(f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('/api/permutas/opcoes')).at(-1))).toContain('alocacaoId=a-t14');
    // o painel do dia saiu, e o serviço escolhido para sair está marcado
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Dia de CB TAVARES' })).toBeNull());
    expect(within(screen.getByRole('group', { name: /TAVARES, dia 14:/ })).getByRole('button')).toHaveAttribute('data-sai');
  });
});
