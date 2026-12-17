import type { EscalaDoMes, GradeDoMes, LinhaDaGrade, LinhaEscala, MarcaDeNota as Marca, MarcasDeNota, NotaDoMilitar, OpcoesDeTroca, PainelDoDia, BlocoDaGrade } from 'contratos';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { partesDeMarcas } from '@/api/notas';
import { dicaDaNota, ETIQUETA_PEQUENA_NO_CELULAR, FAIXA_DE_NOTA, MarcaDeNota, useMarcasDeNota } from '@/componentes/militares/MarcaDeNota';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { apiDaFicha, FICHA } from './apoio-ficha';
import { fixarHoje } from './relogio-fixo';

// 6.237: a marca de quem tem nota aberta (Grade, Escolher militar, Trocar) e o quadro de notas na janela da Grade; 6.248: a etiqueta com o número e a faixa no lugar da bolinha (só a nota das Escalas). Dados fictícios (D7); hoje fixo em 16/12/2026.
fixarHoje('2026-12-16');

const HOJE = '2026-12-16';
const MES = '2026-12';
const DIA = `${MES}-10`;
const ROTA_MARCAS = 'POST /api/notas/marcas';
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
const marca = (extra: Partial<Marca> = {}): Marca => ({ abertas: 1, primeira: 'Entregar a CNH', prazo: null, ...extra });

describe('o texto da etiqueta', () => {
  it('uma nota: o texto dela', () => {
    expect(dicaDaNota(marca(), HOJE)).toBe('Entregar a CNH');
  });
  it('mais notas: "+N notas", e "+1 nota" no singular', () => {
    expect(dicaDaNota(marca({ abertas: 3 }), HOJE)).toBe('Entregar a CNH · +2 notas');
    expect(dicaDaNota(marca({ abertas: 2 }), HOJE)).toBe('Entregar a CNH · +1 nota');
  });
  it('prazo vencido (antes de hoje): "prazo vencido em dd/mm"; no dia do prazo ainda não venceu; depois dele também não', () => {
    expect(dicaDaNota(marca({ prazo: '2026-12-10' }), HOJE)).toBe('Entregar a CNH (prazo vencido em 10/12)');
    expect(dicaDaNota(marca({ prazo: '2026-12-15' }), HOJE)).toBe('Entregar a CNH (prazo vencido em 15/12)');
    expect(dicaDaNota(marca({ prazo: HOJE }), HOJE)).toBe('Entregar a CNH');
    expect(dicaDaNota(marca({ prazo: '2026-12-20' }), HOJE)).toBe('Entregar a CNH');
  });
  it('vencida e com mais notas: o vencimento vem antes do "+N"', () => {
    expect(dicaDaNota(marca({ prazo: '2026-12-10', abertas: 2 }), HOJE)).toBe('Entregar a CNH (prazo vencido em 10/12) · +1 nota');
  });
});

describe('a etiqueta', () => {
  it('sem marca não desenha nada', () => {
    const { container } = render(<MarcaDeNota marca={undefined} hoje={HOJE} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('com marca: uma imagem com o texto no leitor de tela e na dica, o número de notas abertas, cheia na tinta e que não encolhe', () => {
    render(<MarcaDeNota marca={marca({ abertas: 3 })} hoje={HOJE} />);
    const etiqueta = screen.getByRole('img', { name: 'Nota aberta: Entregar a CNH · +2 notas' });
    expect(etiqueta).toHaveAttribute('title', 'Entregar a CNH · +2 notas');
    expect(etiqueta).toHaveAttribute('data-marca-de-nota');
    expect(etiqueta).toHaveTextContent('3');
    expect(etiqueta.querySelector('svg')).not.toBeNull();
    for (const c of ['bg-tinta', 'text-superficie', 'shrink-0', 'h-[18px]']) expect(etiqueta.className).toContain(c);
    expect(etiqueta.className).not.toContain('ring-');
  });
  it('com aoTocar é um botão que diz se a nota está aberta, e tocar chama aoTocar sem passar o clique adiante', async () => {
    const aoTocar = vi.fn();
    const aoClicarNaLinha = vi.fn();
    render(<div onClick={aoClicarNaLinha}><MarcaDeNota marca={marca()} hoje={HOJE} aoTocar={aoTocar} aberta /></div>);
    const botao = screen.getByRole('button', { name: 'Nota aberta: Entregar a CNH' });
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(botao);
    expect(aoTocar).toHaveBeenCalledTimes(1);
    expect(aoClicarNaLinha).not.toHaveBeenCalled();
  });
  it('as medidas da prancha: a faixa de 4 px e a etiqueta de 15 px no celular em tela cheia', () => {
    expect(FAIXA_DE_NOTA).toContain('before:w-1');
    expect(FAIXA_DE_NOTA).toContain('before:bg-tinta');
    expect(ETIQUETA_PEQUENA_NO_CELULAR).toContain('max-md:h-[15px]');
  });
});

// ---- A Grade ----
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const BLOCO: BlocoDaGrade = { alocacaoId: 'a-1', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00' };
const linha = (nomeGuerra: string, matricula: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula, jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, ...extra,
} as LinhaDaGrade);
const CABO = linha('CABO', '100001-1', { dias: { [DIA]: [BLOCO] } });
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [CABO, linha('SOLDADO', '100002-2'), linha('BRAVO', '100003-3')] }] };
const ROTA_GRADE = `GET /api/unidades/u-1sb/grade/${MES}`;
const PAINEL: PainelDoDia = {
  semLancar: null,
  militar: { militarId: 'm-CABO', posto: 'SD', nomeGuerra: 'CABO', matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: ['D'], voluntarioPjes: true },
  data: DIA, afastamento: null, disponibilidade: [],
  servicos: [{ alocacaoId: 'a-1', escalaId: 'e-ord', escala: 'Ordinário', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: 'ABT', funcao: 'Combatente', acumulaCom: [] }],
  choques: [], opcoes: [],
};
const MARCAS: MarcasDeNota = { 'm-SOLDADO': { abertas: 2, primeira: 'Conferir o atestado', prazo: '2026-12-10' } };
const linhaDe = (nome: string) => document.querySelector<HTMLElement>(`tr[data-militar="m-${nome}"]`)!;
const gradeApi = (marcas: Parameters<typeof simularApi>[0][string] = { status: 200, corpo: MARCAS }, extra: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [ROTA_GRADE]: { status: 200, corpo: GRADE },
    [ROTA_MARCAS]: marcas,
    ...extra,
  });

describe('a Grade', () => {
  it('a linha de quem tem nota aberta leva a etiqueta com o número no canto e a faixa na borda, com o texto da primeira nota; as outras não', async () => {
    const f = gradeApi();
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    const etiqueta = await waitFor(() => {
      const b = linhaDe('SOLDADO').querySelector<HTMLElement>('[data-marca-de-nota]');
      expect(b).not.toBeNull();
      return b!;
    });
    expect(etiqueta).toHaveAttribute('title', 'Conferir o atestado (prazo vencido em 10/12) · +1 nota');
    expect(etiqueta).toHaveTextContent('2');
    // no canto, depois da patente
    const patente = within(linhaDe('SOLDADO')).getByText('SD');
    expect(patente.compareDocumentPosition(etiqueta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(etiqueta.closest('[data-canto]')).not.toBeNull();
    // a faixa na borda da placa, só em quem tem nota
    expect(linhaDe('SOLDADO').querySelector('th [data-faixa-de-nota]')).not.toBeNull();
    expect(linhaDe('CABO').querySelector('[data-faixa-de-nota]')).toBeNull();
    expect(linhaDe('CABO').querySelector('[data-marca-de-nota]')).toBeNull();
    expect(linhaDe('BRAVO').querySelector('[data-marca-de-nota]')).toBeNull();
    // o botão da ficha diz que há nota
    expect(within(linhaDe('SOLDADO').querySelector('th')!).getByRole('button')).toHaveAccessibleName('Abrir a ficha de SD SOLDADO, nota aberta: Conferir o atestado (prazo vencido em 10/12) · +1 nota');
    // uma consulta só, com todas as linhas da Grade
    expect(chamadasA(f, ROTA_MARCAS)).toBe(1);
    expect((corpoEnviado(f, ROTA_MARCAS) as { militarIds: string[] }).militarIds).toEqual(['m-BRAVO', 'm-CABO', 'm-SOLDADO']);
  });

  it('com a rota das marcas respondendo 500, a Grade aparece sem etiqueta e sem mensagem de erro', async () => {
    const f = gradeApi({ status: 500, corpo: { erro: 'Erro interno.' } });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await waitFor(() => expect(chamadasA(f, ROTA_MARCAS)).toBe(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(document.querySelector('[data-marca-de-nota]')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Erro interno/)).toBeNull();
    // a Grade segue inteira, sem nova tentativa
    expect(screen.getByRole('rowheader', { name: /CABO/ })).toBeInTheDocument();
    expect(chamadasA(f, ROTA_MARCAS)).toBe(1);
  });

  it('quem só consulta não pergunta pelas marcas', async () => {
    const SO_CONSULTA = { ...EU_EXEMPLO, papeis: [], unidades: [], lotacao: null, unidadesSoConsulta: [{ id: 'u-2sb', sigla: '2ª SB', caminho: ['CBMPE', '2ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };
    const f = simularApi({ '/api/eu': { status: 200, corpo: SO_CONSULTA }, [`GET /api/unidades/u-2sb/grade/${MES}`]: { status: 200, corpo: GRADE }, [ROTA_MARCAS]: { status: 200, corpo: MARCAS } });
    const { guardarUnidadeDeConsulta } = await import('@/lib/unidade-de-trabalho');
    guardarUnidadeDeConsulta('u-2sb');
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    expect(chamadasA(f, ROTA_MARCAS)).toBe(0);
    expect(document.querySelector('[data-marca-de-nota]')).toBeNull();
  });
});

// ---- A janela da Grade ----
const NOTA = (extra: Partial<NotaDoMilitar> = {}): NotaDoMilitar => ({
  id: 'n1', texto: 'Conferir o atestado', prazo: '2026-12-20', modulo: 'escalas', autor: 'SD QUIRINO', autorId: 'u-outro', criadaEm: '2026-12-03', lembretes: [], podeEncerrar: true, encerrada: null, ...extra,
});

describe('a janela do militar na Grade', () => {
  const abrirFicha = (notas: Parameters<typeof simularApi>[0][string], extra: Parameters<typeof simularApi>[0] = {}) =>
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('ALENCAR', '100001-1', { militarId: 'm1' })] }] } },
      [ROTA_MARCAS]: { status: 200, corpo: {} },
      'GET /api/militares/m1': { status: 200, corpo: FICHA },
      'GET /api/militares/m1/notas': notas,
      'GET /api/postos': { status: 200, corpo: [] },
      'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [] },
      'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [] },
      ...extra,
    });

  it('abre com o quadro "Notas" antes do resto da ficha', async () => {
    abrirFicha({ status: 200, corpo: [NOTA()] });
    abrir(`/grade?mes=${MES}&ficha=m1`);
    const janela = await screen.findByRole('dialog', { name: 'Ficha do militar' });
    const quadro = await within(janela).findByRole('region', { name: 'Notas' });
    expect(within(quadro).getByText('Conferir o atestado')).toBeInTheDocument();
    expect(within(quadro).getByRole('button', { name: /Escrever nota/ })).toBeInTheDocument();
    // antes do resto: a ficha (o nome do militar no cabeçalho) vem depois do quadro
    const nome = await within(janela).findByText('ALENCAR');
    expect(quadro.compareDocumentPosition(nome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a nota escrita ali é das Escalas', async () => {
    const f = abrirFicha({ status: 200, corpo: [] }, {
      'POST /api/militares/m1/notas': { status: 201, corpo: { id: 'n9', semDestinatarios: [] } },
      'GET /api/militares/m1/notas/sugestoes': { status: 200, corpo: { pessoas: [], unidades: [] } },
    });
    abrir(`/grade?mes=${MES}&ficha=m1`);
    const janela = await screen.findByRole('dialog', { name: 'Ficha do militar' });
    await userEvent.click(await within(janela).findByRole('button', { name: /Escrever nota/ }));
    const escrever = await screen.findByRole('dialog', { name: /Escrever nota/ });
    await userEvent.type(within(escrever).getByRole('textbox', { name: /Nota|Texto|O que/i }), 'Lembrar do exame');
    await userEvent.click(within(escrever).getByRole('button', { name: /^(Gravar|Salvar|Escrever)/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/notas')).toMatchObject({ modulo: 'escalas', texto: 'Lembrar do exame' }));
  });

  it('com 403 nas notas (a conta do próprio militar), o quadro some, a ficha aparece e não sobra espaço', async () => {
    abrirFicha({ status: 403, corpo: { erro: 'As notas sobre você não aparecem para você.' } });
    abrir(`/grade?mes=${MES}&ficha=m1`);
    const janela = await screen.findByRole('dialog', { name: 'Ficha do militar' });
    expect(await within(janela).findByText('ALENCAR')).toBeInTheDocument();
    await waitFor(() => expect(within(janela).queryByRole('region', { name: 'Notas' })).toBeNull());
    expect(within(janela).queryByText(/aparecem para você/)).toBeNull();
  });

  it('escrever ou encerrar uma nota invalida as marcas: a etiqueta acompanha sem recarregar a página', async () => {
    const f = abrirFicha({ status: 200, corpo: [NOTA()] }, { 'POST /api/notas/n1/encerrar': { status: 204 } });
    abrir(`/grade?mes=${MES}&ficha=m1`);
    const janela = await screen.findByRole('dialog', { name: 'Ficha do militar' });
    await waitFor(() => expect(chamadasA(f, ROTA_MARCAS)).toBe(1));
    await userEvent.click(await within(janela).findByRole('button', { name: /^Encerrar a nota: Conferir o atestado/ }));
    await userEvent.click(await within(janela).findByRole('button', { name: 'Encerrar nota' }));
    // as notas e as marcas são lidas de novo
    await waitFor(() => expect(chamadasA(f, ROTA_MARCAS)).toBe(2));
    await waitFor(() => expect(chamadasA(f, 'GET /api/militares/m1/notas')).toBe(2));
  });
});

// ---- Escolher militar ----
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['JES'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES,
  dias: [{
    data: `${MES}-02`, diaDaSemana: 3, feriado: null, obrigatoriasVazias: 1, metasAbaixo: [],
    faixas: [{
      inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-jes', servicoId: 's2', servico: 'JES', cor: '#6E56A8', letra: 'A' }],
      guarnicoes: [{ guarnicaoId: 'g-abt', nome: 'ABT', viatura: null, prioridade: 1, completa: false, faltam: ['Falta 1 Combatente'], funcoes: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [] }] }],
      semPosto: [], removidos: [],
    }],
  }],
  resumo: { preenchidas: 0, obrigatorias: 1, obrigatoriasVazias: 1 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};
const servicos = [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES' }];
const pessoa = (id: string, nome: string, n: number) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto', servicos });
const CANDIDATOS = { aptos: [pessoa('zulu', 'ZULU', 2), pessoa('dantas', 'DANTAS', 3)], acumular: [], emChoque: [{ ...pessoa('bravo', 'BRAVO', 8), servicos: [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES', choque: { tipo: 'expediente', data: `${MES}-02`, podeResolver: false } }] }], fora: [] };

describe('Escolher militar', () => {
  it('quem tem nota aberta leva a etiqueta e a faixa (também em choque); tocar na etiqueta mostra a nota; clicar na linha continua escalando', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
      [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: CANDIDATOS },
      [ROTA_MARCAS]: { status: 200, corpo: { 'm-zulu': { abertas: 1, primeira: 'Entregar a CNH', prazo: null }, 'm-bravo': { abertas: 3, primeira: 'Pedir o atestado', prazo: null } } },
      'POST /api/escalas/e1/alocacoes': { status: 201, corpo: { id: 'a-novo' } },
    });
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    const zulu = await within(dialogo).findByRole('button', { name: /ZULU/ });
    // a etiqueta é um botão ao lado do da linha (botão dentro de botão não vale), com a faixa no item
    await waitFor(() => expect(within(zulu.closest('li')!).getByRole('button', { name: 'Nota aberta: Entregar a CNH' })).toHaveTextContent('1'));
    expect(zulu.closest('li')).toHaveAttribute('data-faixa-de-nota');
    const dantas = (await within(dialogo).findByRole('button', { name: /DANTAS/ })).closest('li')!;
    expect(within(dantas).queryByRole('button', { name: /Nota aberta/ })).toBeNull();
    expect(dantas).not.toHaveAttribute('data-faixa-de-nota');
    expect(within(dialogo).getByRole('button', { name: 'Nota aberta: Pedir o atestado · +2 notas' })).toHaveTextContent('3');
    // tocar na etiqueta mostra o texto da primeira nota embaixo do nome, sem escalar
    await userEvent.click(within(zulu.closest('li')!).getByRole('button', { name: 'Nota aberta: Entregar a CNH' }));
    expect(within(zulu.closest('li')!).getByText('Entregar a CNH', { selector: '[data-texto-da-nota] span' })).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/escalas/e1/alocacoes')).toBe(0);
    await userEvent.click(within(zulu.closest('li')!).getByRole('button', { name: 'Nota aberta: Entregar a CNH' }));
    expect(zulu.closest('li')!.querySelector('[data-texto-da-nota]')).toBeNull();
    // uma consulta para a lista toda
    expect(chamadasA(f, ROTA_MARCAS)).toBe(1);
    expect((corpoEnviado(f, ROTA_MARCAS) as { militarIds: string[] }).militarIds).toEqual(['m-bravo', 'm-dantas', 'm-zulu']);
    // nada bloqueia: o clique na linha escala
    await userEvent.click(zulu);
    await waitFor(() => expect(chamadasA(f, 'POST /api/escalas/e1/alocacoes')).toBe(1));
  });

  it('com a rota das marcas falhando, a lista aparece normal, sem etiqueta e sem mensagem', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
      [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: CANDIDATOS },
      [ROTA_MARCAS]: { status: 500, corpo: { erro: 'Erro interno.' } },
    });
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    expect(await within(dialogo).findByRole('button', { name: /ZULU/ })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(within(dialogo).queryByRole('img')).toBeNull();
    expect(within(dialogo).queryByRole('alert')).toBeNull();
  });
});

// ---- Trocar ----
const TROCAS: OpcoesDeTroca = {
  livres: { aptos: [{ militarId: 'm-livre', posto: 'SD', nomeGuerra: 'CHARLIE', matricula: '100003-3', equipe: 'Alfa', jornada: 'pronto', servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }] }], emChoque: [], fora: [], acumular: [] },
  escalados: [{ militarId: 'm-bravo', posto: 'SD', nomeGuerra: 'BRAVO', matricula: '100002-2', alocacoes: [{ alocacaoId: 'a-b1', onde: 'Ordinário, 20h–08h, Motorista do ABT', permuta: false }] }],
  vagas: [],
};
const ESCALA_E_ORD: EscalaDoMes = { ...ESCALA, escalaId: 'e-ord', nome: 'Ordinário', dias: [] };

describe('Trocar', () => {
  it('quem tem nota aberta leva a etiqueta ao lado do nome; escolher a pessoa continua levando à confirmação', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: GRADE },
      [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${DIA}`]: { status: 200, corpo: PAINEL },
      'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: TROCAS },
      'GET /api/escalas/e-ord/mes/2026-12': { status: 200, corpo: ESCALA_E_ORD },
      [ROTA_MARCAS]: { status: 200, corpo: { 'm-livre': { abertas: 1, primeira: 'Entregar a CNH', prazo: null }, 'm-bravo': { abertas: 2, primeira: 'Pedir o atestado', prazo: null } } },
    });
    abrir(`/grade?mes=${MES}&militar=m-CABO&dia=${DIA}`);
    const servico = await screen.findByRole('listitem', { name: 'Pronto A, 08h–20h' });
    await userEvent.click(within(servico).getByRole('button', { name: 'Trocar' }));
    const d = await screen.findByRole('dialog', { name: 'Trocar' });
    const charlie = await within(d).findByRole('button', { name: /CHARLIE/ });
    await waitFor(() => expect(within(charlie.closest('li')!).getByRole('button', { name: 'Nota aberta: Entregar a CNH' })).toBeInTheDocument());
    // tocar na etiqueta mostra o texto da primeira nota embaixo do nome e não leva à confirmação
    await userEvent.click(within(charlie.closest('li')!).getByRole('button', { name: 'Nota aberta: Entregar a CNH' }));
    expect(within(charlie.closest('li')!).getByText('Entregar a CNH', { selector: '[data-texto-da-nota] span' })).toBeInTheDocument();
    expect(charlie.closest('li')).toHaveAttribute('data-faixa-de-nota');
    expect(screen.queryByText(/Confirmar|Trocar mesmo/)).toBeNull();
    // um GET de marcas por lista: a Grade pergunta a dela e o Trocar a dele
    expect(chamadasA(f, ROTA_MARCAS)).toBeGreaterThanOrEqual(2);
    await userEvent.click(charlie);
    expect(within(d).getByText('Trocar CABO por CHARLIE?')).toBeInTheDocument();
  });
});


// ---- 6.239: as sobras ----
type Chamada = Parameters<typeof fetch>;
/** Uma API falsa em que a rota das marcas responde conforme o pedido (só os ids pedidos que têm marca) e o resto vai para `base`. `falha(ids)` devolve 500 para a parte que ele escolher. */
function marcasConformeOPedido(todas: MarcasDeNota, base?: ReturnType<typeof simularApi>, falha?: (ids: string[]) => boolean) {
  const f = vi.fn(async (entrada: Chamada[0], init?: Chamada[1]) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (new URL(url, 'http://localhost').pathname === '/api/notas/marcas') {
      const ids = (JSON.parse(String(init?.body)) as { militarIds: string[] }).militarIds;
      if (falha?.(ids)) return new Response(JSON.stringify({ erro: 'Erro interno.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify(Object.fromEntries(ids.filter((id) => todas[id]).map((id) => [id, todas[id]]))), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return base ? base(entrada, init) : new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', f);
  return f;
}
const corposDe = (f: ReturnType<typeof marcasConformeOPedido>) =>
  f.mock.calls.filter(([e, init]) => init?.method === 'POST' && String(e).endsWith('/api/notas/marcas')).map(([, init]) => (JSON.parse(String(init?.body)) as { militarIds: string[] }).militarIds);
const IDS = (n: number) => Array.from({ length: n }, (_, i) => `m-${String(i).padStart(5, '0')}`);
const todasAsMarcas = (ids: string[]): MarcasDeNota => Object.fromEntries(ids.map((id) => [id, marca({ primeira: `Nota de ${id}` })]));

function Lista({ ids }: { ids: string[] }) {
  const marcas = useMarcasDeNota(ids);
  return <ul>{Object.entries(marcas).map(([id, m]) => <li key={id} data-marcado={id}>{m.primeira}</li>)}</ul>;
}
const comCliente = (ids: string[]) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Lista ids={ids} /></QueryClientProvider>;
const marcados = () => [...document.querySelectorAll('[data-marcado]')].map((e) => e.getAttribute('data-marcado'));

describe('o pedido das marcas em partes (6.239)', () => {
  it('4500 ids viram 3 pedidos (2000, 2000 e 500) e as marcas das três partes aparecem', async () => {
    const ids = IDS(4500);
    const f = marcasConformeOPedido(todasAsMarcas(ids));
    render(comCliente(ids));
    await waitFor(() => expect(marcados()).toHaveLength(4500));
    expect(corposDe(f).map((c) => c.length).sort((a, b) => b - a)).toEqual([2000, 2000, 500]);
    // cada id vai em um pedido só
    expect(new Set(corposDe(f).flat()).size).toBe(4500);
  });

  it('uma parte com erro: as marcas das outras aparecem, a que falhou fica sem etiqueta e sem mensagem', async () => {
    const ids = IDS(4500);
    const f = marcasConformeOPedido(todasAsMarcas(ids), undefined, (c) => c[0] === ids[2000]);
    render(comCliente(ids));
    await waitFor(() => expect(marcados()).toHaveLength(2500));
    expect(marcados()).toContain(ids[0]);
    expect(marcados()).toContain(ids[4499]);
    expect(marcados()).not.toContain(ids[2000]);
    expect(f).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('ids repetidos saem antes do pedido: [A, A, B] vai como { militarIds: [A, B] }', async () => {
    const f = marcasConformeOPedido(todasAsMarcas(['m-A', 'm-B']));
    render(comCliente(['m-B', 'm-A', 'm-A']));
    await waitFor(() => expect(marcados()).toEqual(['m-A', 'm-B']));
    expect(f).toHaveBeenCalledTimes(1);
    expect(corposDe(f)).toEqual([['m-A', 'm-B']]);
  });

  it('os mesmos ids, em outra ordem ou com repetição, vêm do cache: nenhum pedido novo', async () => {
    const f = marcasConformeOPedido(todasAsMarcas(['m-A', 'm-B']));
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tela = (ids: string[]) => <QueryClientProvider client={cliente}><Lista ids={ids} /></QueryClientProvider>;
    const { rerender } = render(tela(['m-A', 'm-B']));
    await waitFor(() => expect(marcados()).toHaveLength(2));
    rerender(tela(['m-B', 'm-A', 'm-B']));
    await new Promise((r) => setTimeout(r, 30));
    expect(marcados()).toHaveLength(2);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('as partes do pedido (6.239)', () => {
  it('ordena e tira os repetidos antes de cortar: 4500 ids embaralhados, com uma repetição na fronteira, dão as partes da lista ordenada', () => {
    const ordenados = IDS(4500);
    // embaralhado de forma fixa (passo coprimo com 4500); o id 1999 (último da 1ª parte) e o 2000 (primeiro da 2ª) vêm repetidos
    const embaralhados = Array.from({ length: 4500 }, (_, i) => ordenados[(i * 7) % 4500]!);
    const entrada = [...embaralhados, ordenados[1999]!, ordenados[2000]!, ordenados[1999]!];
    const partes = partesDeMarcas(entrada);
    expect(partes.map((p) => p.length)).toEqual([2000, 2000, 500]);
    expect(partes.flat()).toEqual(ordenados);
    expect(partes[0]!.at(-1)).toBe(ordenados[1999]);
    expect(partes[1]![0]).toBe(ordenados[2000]);
  });
});

describe('os achados da busca da Grade (6.239)', () => {
  const ROTA_BUSCA = `GET /api/unidades/u-1sb/grade/${MES}/busca`;
  it('o militar de fora do mês que tem nota aparece com a etiqueta; a lista do mês não é pedida de novo', async () => {
    const ZULU = linha('ZULU', '100099-9');
    const base = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA_GRADE]: { status: 200, corpo: GRADE }, [ROTA_BUSCA]: { status: 200, corpo: [ZULU] } });
    const f = marcasConformeOPedido({ ...MARCAS, 'm-ZULU': { abertas: 1, primeira: 'Pedir o atestado', prazo: null } }, base);
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('[data-marca-de-nota]')).not.toBeNull());
    await userEvent.type(screen.getByLabelText('Buscar militar'), 'zulu');
    const etiqueta = await waitFor(() => {
      const b = linhaDe('ZULU')?.querySelector<HTMLElement>('[data-marca-de-nota]');
      expect(b).toBeTruthy();
      return b!;
    });
    expect(etiqueta).toHaveAttribute('title', 'Pedir o atestado');
    // a lista do mês (3 ids) foi pedida uma vez só; os achados vão num pedido pequeno, só com eles
    expect(corposDe(f).filter((c) => c.length === 3)).toHaveLength(1);
    expect(corposDe(f).at(-1)).toEqual(['m-ZULU']);
  });
});

describe('o botão da linha, o nome comprido e o Em lote na Grade (6.239)', () => {
  it('o nome do botão diz a nota, com o "+N" e o prazo vencido', async () => {
    gradeApi({ status: 200, corpo: { 'm-SOLDADO': { abertas: 2, primeira: 'Entregar a CNH', prazo: null } } });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('[data-marca-de-nota]')).not.toBeNull());
    const botao = within(linhaDe('SOLDADO').querySelector('th')!).getByRole('button');
    expect(botao.getAttribute('aria-label')).toMatch(/, nota aberta: Entregar a CNH · \+1 nota$/);
    // quem não tem nota segue com o nome de antes
    expect(within(linhaDe('CABO').querySelector('th')!).getByRole('button')).toHaveAccessibleName('Abrir a ficha de SD CABO');
  });

  it('nome de guerra de 30 caracteres: a etiqueta fica à vista, sem encolher, e o nome corta', async () => {
    const NOME = 'SARGENTO-ALMEIDA-DO-NASCIMENTO'.slice(0, 30);
    expect(NOME).toHaveLength(30);
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha(NOME, '100001-1')] }] } },
      [ROTA_MARCAS]: { status: 200, corpo: { [`m-${NOME}`]: { abertas: 1, primeira: 'Entregar a CNH', prazo: null } } },
    });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: new RegExp(NOME) });
    const etiqueta = await waitFor(() => {
      const b = linhaDe(NOME).querySelector<HTMLElement>('[data-marca-de-nota]');
      expect(b).not.toBeNull();
      return b!;
    });
    const nome = within(linhaDe(NOME)).getByText(NOME);
    expect(nome.className).toContain('min-w-0');
    expect(nome.className).toContain('truncate');
    expect(etiqueta.className).toContain('shrink-0');
    // cortado com reticências, o nome inteiro fica na dica
    expect(nome).toHaveAttribute('title', NOME);
    // a etiqueta vem depois do nome (no canto): o nome é quem corta
    expect(nome.compareDocumentPosition(etiqueta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('com o Em lote ligado, a linha de quem tem nota mantém a etiqueta', async () => {
    gradeApi({ status: 200, corpo: MARCAS }, { 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] }, 'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] } });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await userEvent.click(await screen.findByRole('button', { name: 'Em lote' }));
    await screen.findByRole('region', { name: 'Lote' });
    expect(screen.getByRole('button', { name: 'Em lote' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('[data-marca-de-nota]')).not.toBeNull());
    expect(linhaDe('CABO').querySelector('[data-marca-de-nota]')).toBeNull();
  });
});

describe('escrever uma nota na janela da Grade (6.239)', () => {
  it('invalida as marcas: um novo pedido, para a etiqueta acompanhar', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('ALENCAR', '100001-1', { militarId: 'm1' })] }] } },
      [ROTA_MARCAS]: { status: 200, corpo: {} },
      'GET /api/militares/m1': { status: 200, corpo: FICHA },
      'GET /api/militares/m1/notas': { status: 200, corpo: [] },
      'GET /api/militares/m1/notas/sugestoes': { status: 200, corpo: { pessoas: [], unidades: [] } },
      'POST /api/militares/m1/notas': { status: 201, corpo: { id: 'n9', semDestinatarios: [] } },
      'GET /api/postos': { status: 200, corpo: [] },
      'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [] },
      'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [] },
    });
    abrir(`/grade?mes=${MES}&ficha=m1`);
    const janela = await screen.findByRole('dialog', { name: 'Ficha do militar' });
    await waitFor(() => expect(chamadasA(f, ROTA_MARCAS)).toBe(1));
    await userEvent.click(await within(janela).findByRole('button', { name: /Escrever nota/ }));
    const escrever = await screen.findByRole('dialog', { name: /Escrever nota/ });
    await userEvent.type(within(escrever).getByRole('textbox', { name: /Nota|Texto|O que/i }), 'Lembrar do exame');
    await userEvent.click(within(escrever).getByRole('button', { name: /^(Gravar|Salvar|Escrever)/ }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/militares/m1/notas')).toBe(1));
    await waitFor(() => expect(chamadasA(f, ROTA_MARCAS)).toBe(2));
  });
});

describe('a etiqueta no canto da Grade (6.248)', () => {
  const comMotorista = () =>
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('TAVARES', '100004-4', { motorista: true, cnh: ['D'] })] }] } },
      [ROTA_MARCAS]: { status: 200, corpo: { 'm-TAVARES': { abertas: 3, primeira: 'Entregar a cópia da CNH', prazo: '2026-12-15' } } },
    });

  it('vem antes da marca de motorista, no mesmo canto', async () => {
    comMotorista();
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /TAVARES/ });
    const etiqueta = await waitFor(() => {
      const e = linhaDe('TAVARES').querySelector<HTMLElement>('[data-marca-de-nota]');
      expect(e).not.toBeNull();
      return e!;
    });
    const motorista = linhaDe('TAVARES').querySelector<HTMLElement>('[data-marca-de-motorista]')!;
    expect(etiqueta.compareDocumentPosition(motorista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(etiqueta.parentElement).toBe(motorista.parentElement);
    expect(etiqueta).toHaveTextContent('3');
  });

  it('no celular em tela cheia: a etiqueta cai para 15 px e o canto empilha a etiqueta em cima da marca de motorista', async () => {
    comMotorista();
    abrir(`/grade?mes=${MES}&cheia=true`);
    await screen.findByRole('rowheader', { name: /TAVARES/ });
    const etiqueta = await waitFor(() => {
      const e = linhaDe('TAVARES').querySelector<HTMLElement>('[data-marca-de-nota]');
      expect(e).not.toBeNull();
      return e!;
    });
    expect(etiqueta.className).toContain('max-md:h-[15px]');
    expect(etiqueta.className).toContain('max-md:text-[11px]');
    expect(etiqueta.closest('[data-canto]')!.className).toContain('max-md:flex-col');
    // fora da tela cheia a etiqueta tem os 18 px de sempre
    expect(etiqueta.className).toContain('h-[18px]');
  });
});
