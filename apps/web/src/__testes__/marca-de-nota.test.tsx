import type { EscalaDoMes, GradeDoMes, LinhaDaGrade, LinhaEscala, MarcaDeNota as Marca, MarcasDeNota, NotaDoMilitar, OpcoesDeTroca, PainelDoDia, BlocoDaGrade } from 'contratos';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { partesDeMarcas } from '@/api/notas';
import { dicaDaNota, FAIXA_DE_NOTA, FAIXA_DE_NOTA_NA_LISTA, FAIXA_DE_NOTA_NO_CARTAO, NotaNaLista, useMarcasDeNota } from '@/componentes/militares/MarcaDeNota';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { apiDaFicha, FICHA } from './apoio-ficha';
import { fixarHoje } from './relogio-fixo';

// 6.237: a marca de quem tem nota aberta (Grade, Escolher militar, Trocar) e o quadro de notas na janela da Grade; 6.248/6.249: a faixa vinho no lugar da bolinha (só a nota das Escalas), sem etiqueta nem número, e a primeira nota à vista nas listas. Dados fictícios (D7); hoje fixo em 16/12/2026.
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

describe('a linha da nota nas listas (6.249)', () => {
  it('sem marca não desenha nada', () => {
    const { container } = render(<NotaNaLista marca={undefined} hoje={HOJE} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('uma nota sem prazo: o ícone e o texto, sem "+N" nem aviso de prazo', () => {
    const { container } = render(<NotaNaLista marca={marca()} hoje={HOJE} />);
    const linha = container.querySelector('[data-nota-na-lista]')!;
    expect(linha).toHaveTextContent('Entregar a CNH');
    expect(linha.querySelector('svg')).not.toBeNull();
    expect(linha.querySelector('b')).toBeNull();
    expect(linha.querySelector('[data-vencida]')).toBeNull();
    // o texto corta com reticências em vez de quebrar a linha
    expect(within(linha as HTMLElement).getByText('Entregar a CNH').className).toContain('truncate');
  });
  it('mais notas: o "+N" em negrito, sem contar a primeira', () => {
    const { container } = render(<NotaNaLista marca={marca({ abertas: 3 })} hoje={HOJE} />);
    const mais = container.querySelector('b')!;
    expect(mais).toHaveTextContent('+2');
    expect(mais.className).toContain('font-semibold');
  });
  it('prazo vencido (antes de hoje): "prazo venceu em dd/mm" em tom de pendência; no dia do prazo e depois dele, nada', () => {
    const { container, rerender } = render(<NotaNaLista marca={marca({ prazo: '2026-12-10' })} hoje={HOJE} />);
    const venc = container.querySelector('[data-vencida]')!;
    expect(venc).toHaveTextContent('prazo venceu em 10/12');
    expect(venc.className).toContain('text-pendencia');
    rerender(<NotaNaLista marca={marca({ prazo: HOJE })} hoje={HOJE} />);
    expect(container.querySelector('[data-vencida]')).toBeNull();
    rerender(<NotaNaLista marca={marca({ prazo: '2026-12-20' })} hoje={HOJE} />);
    expect(container.querySelector('[data-vencida]')).toBeNull();
  });
  it('as medidas da prancha: a faixa de 5 px, vinho chapado, com folga de 3 px na Grade e de 6 px nas listas; sem etiqueta nem número', () => {
    for (const faixa of [FAIXA_DE_NOTA, FAIXA_DE_NOTA_NA_LISTA]) {
      expect(faixa).toContain('before:w-[5px]');
      // `vinho-texto`: o vinho no tema claro e o rosa claro no escuro (o vinho cheio some sobre o painel escuro)
      expect(faixa).toContain('before:bg-vinho-texto');
      expect(faixa).toContain('before:left-0');
      expect(faixa).toContain('before:rounded-r-[3px]');
    }
    expect(FAIXA_DE_NOTA).toContain('before:top-[3px]');
    expect(FAIXA_DE_NOTA).toContain('before:bottom-[3px]');
    expect(FAIXA_DE_NOTA_NA_LISTA).toContain('before:top-1.5');
    expect(FAIXA_DE_NOTA_NA_LISTA).toContain('before:bottom-1.5');
  });
  it('a faixa do cartão (6.253) é a borda esquerda dele: 5 px de vinho-texto da altura toda, cortada pelo raio, e o texto recua para 15 px', () => {
    expect(FAIXA_DE_NOTA_NO_CARTAO).toContain('before:inset-y-0');
    expect(FAIXA_DE_NOTA_NO_CARTAO).toContain('before:left-0');
    expect(FAIXA_DE_NOTA_NO_CARTAO).toContain('before:w-[5px]');
    expect(FAIXA_DE_NOTA_NO_CARTAO).toContain('before:bg-vinho-texto');
    expect(FAIXA_DE_NOTA_NO_CARTAO).toContain('overflow-hidden');
    expect(FAIXA_DE_NOTA_NO_CARTAO).toContain('pl-[15px]');
  });
  it('dentro do cartão (noCartao), a nota vem depois de um fio e é um span (um p não cabe dentro do botão)', () => {
    const { container } = render(<NotaNaLista marca={marca()} hoje={HOJE} noCartao />);
    const linha = container.querySelector('[data-nota-na-lista]')!;
    expect(linha.tagName).toBe('SPAN');
    expect(linha.className).toContain('border-t');
    const solta = render(<NotaNaLista marca={marca()} hoje={HOJE} />);
    expect(solta.container.querySelector('[data-nota-na-lista]')!.className).not.toContain('border-t');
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
  it('a linha de quem tem nota aberta leva só a faixa vinho na borda da placa, sem etiqueta nem número; as outras não', async () => {
    const f = gradeApi();
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('th [data-faixa-de-nota]')).not.toBeNull());
    const faixa = linhaDe('SOLDADO').querySelector<HTMLElement>('th [data-faixa-de-nota]')!;
    expect(faixa.className).toContain('before:bg-vinho-texto');
    expect(faixa.className).toContain('before:w-[5px]');
    // a faixa é a única marca: nada de etiqueta, número ou ícone de nota
    expect(document.querySelector('[data-marca-de-nota]')).toBeNull();
    expect(linhaDe('SOLDADO').querySelector('[data-canto] svg[class*="lucide-sticky-note"]')).toBeNull();
    expect(linhaDe('CABO').querySelector('[data-faixa-de-nota]')).toBeNull();
    expect(linhaDe('BRAVO').querySelector('[data-faixa-de-nota]')).toBeNull();
    // o botão da ficha diz que há nota
    expect(within(linhaDe('SOLDADO').querySelector('th')!).getByRole('button')).toHaveAccessibleName('Abrir a ficha de SD SOLDADO, nota aberta: Conferir o atestado (prazo vencido em 10/12) · +1 nota');
    // uma consulta só, com todas as linhas da Grade
    expect(chamadasA(f, ROTA_MARCAS)).toBe(1);
    expect((corpoEnviado(f, ROTA_MARCAS) as { militarIds: string[] }).militarIds).toEqual(['m-BRAVO', 'm-CABO', 'm-SOLDADO']);
  });

  it('com a rota das marcas respondendo 500, a Grade aparece sem faixa e sem mensagem de erro', async () => {
    const f = gradeApi({ status: 500, corpo: { erro: 'Erro interno.' } });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await waitFor(() => expect(chamadasA(f, ROTA_MARCAS)).toBe(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(document.querySelector('[data-faixa-de-nota]')).toBeNull();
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
    expect(document.querySelector('[data-faixa-de-nota]')).toBeNull();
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

  it('escrever ou encerrar uma nota invalida as marcas: a faixa acompanha sem recarregar a página', async () => {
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
  it('quem tem nota aberta leva a faixa e a primeira nota à vista (também em choque); clicar na linha continua escalando', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
      [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: CANDIDATOS },
      [ROTA_MARCAS]: { status: 200, corpo: { 'm-zulu': { abertas: 1, primeira: 'Entregar a CNH', prazo: null }, 'm-bravo': { abertas: 3, primeira: 'Pedir o atestado', prazo: '2026-12-10' } } },
      'POST /api/escalas/e1/alocacoes': { status: 201, corpo: { id: 'a-novo' } },
    });
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    const zulu = await within(dialogo).findByRole('button', { name: /ZULU/ });
    // 6.253: a nota está DENTRO do botão do cartão, depois do fio, e a faixa é a borda esquerda do cartão (e não do item da lista)
    await waitFor(() => expect(zulu.querySelector('[data-nota-na-lista]')).toHaveTextContent('Entregar a CNH'));
    expect(zulu).toHaveAttribute('data-faixa-de-nota');
    expect(zulu.className).toContain('before:bg-vinho-texto');
    expect(zulu.querySelector('[data-nota-na-lista]')!.className).toContain('border-t');
    const itemZulu = zulu.closest('li')!;
    expect(itemZulu).not.toHaveAttribute('data-faixa-de-nota');
    expect(itemZulu.className).not.toContain('before:');
    expect(within(itemZulu).queryByRole('button', { name: /Nota aberta/ })).toBeNull();
    expect(itemZulu.querySelector('[data-vencida]')).toBeNull();
    // o cartão sem nota fica idêntico ao de hoje: as mesmas classes, menos a faixa, e nada a mais dentro
    const dantas = await within(dialogo).findByRole('button', { name: /DANTAS/ });
    expect(dantas.querySelector('[data-nota-na-lista]')).toBeNull();
    expect(dantas).not.toHaveAttribute('data-faixa-de-nota');
    expect(dantas.className).toBe(zulu.className.replace(FAIXA_DE_NOTA_NO_CARTAO, '').trim().replace(/\s+/g, ' '));
    expect(dantas.className).not.toContain('before:');
    expect(dantas.parentElement!.className).toBe(itemZulu.className);
    // quem está em choque também: a primeira nota, o prazo vencido e o "+2", dentro da placa; a faixa é a borda dela
    await userEvent.click(within(dialogo).getByRole('tab', { name: /^Em choque/ }));
    const bravo = within(dialogo).getByText('BRAVO').closest('li')!;
    expect(bravo).toHaveAttribute('data-faixa-de-nota');
    expect(bravo.className).not.toContain('pl-3');
    const placaBravo = bravo.querySelector('[data-placa]')!;
    expect(placaBravo.className).toContain('[&>[data-faixa-servico]]:bg-vinho-texto');
    const linhaBravo = placaBravo.querySelector('[data-nota-na-lista]')!;
    expect(linhaBravo).toHaveTextContent('Pedir o atestado');
    expect(linhaBravo.querySelector('[data-vencida]')).toHaveTextContent('prazo venceu em 10/12');
    expect(linhaBravo.querySelector('b')).toHaveTextContent('+2');
    // uma consulta para a lista toda
    expect(chamadasA(f, ROTA_MARCAS)).toBe(1);
    expect((corpoEnviado(f, ROTA_MARCAS) as { militarIds: string[] }).militarIds).toEqual(['m-bravo', 'm-dantas', 'm-zulu']);
    // a etiqueta do serviço (6.260) é irmã do cartão, posicionada no meio da altura dele (top-1/2): o item é o contêiner relativo
    expect(itemZulu.className).toContain('relative');
    // nada bloqueia: clicar na própria nota é clicar no cartão, e escala
    await userEvent.click(within(dialogo).getByRole('tab', { name: /^Da unidade/ }));
    await userEvent.click((await within(dialogo).findByRole('button', { name: /ZULU/ })).querySelector('[data-nota-na-lista]')!);
    await waitFor(() => expect(chamadasA(f, 'POST /api/escalas/e1/alocacoes')).toBe(1));
  });

  it('com a rota das marcas falhando, a lista aparece normal, sem faixa e sem mensagem', async () => {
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
    expect(dialogo.querySelector('[data-faixa-de-nota], [data-nota-na-lista]')).toBeNull();
    expect(within(dialogo).queryByRole('alert')).toBeNull();
  });
});

// ---- Trocar ----
const TROCAS: OpcoesDeTroca = {
  livres: { aptos: [{ militarId: 'm-livre', posto: 'SD', nomeGuerra: 'CHARLIE', matricula: '100003-3', equipe: 'Alfa', jornada: 'pronto', servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }] }], emChoque: [], fora: [], acumular: [] },
  escalados: [{ militarId: 'm-bravo', posto: 'SD', nomeGuerra: 'BRAVO', matricula: '100002-2', alocacoes: [{ alocacaoId: 'a-b1', onde: 'Ordinário, 20h às 8h, Motorista do ABT', permuta: false }] }],
  vagas: [],
};
const ESCALA_E_ORD: EscalaDoMes = { ...ESCALA, escalaId: 'e-ord', nome: 'Ordinário', dias: [] };

describe('Trocar', () => {
  it('quem tem nota aberta leva a faixa e a primeira nota à vista; escolher a pessoa continua levando à confirmação', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: GRADE },
      [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${DIA}`]: { status: 200, corpo: PAINEL },
      'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: TROCAS },
      'GET /api/escalas/e-ord/mes/2026-12': { status: 200, corpo: ESCALA_E_ORD },
      [ROTA_MARCAS]: { status: 200, corpo: { 'm-livre': { abertas: 1, primeira: 'Entregar a CNH', prazo: null }, 'm-bravo': { abertas: 2, primeira: 'Pedir o atestado', prazo: null } } },
    });
    abrir(`/grade?mes=${MES}&militar=m-CABO&dia=${DIA}`);
    const servico = await screen.findByRole('listitem', { name: 'Pronto A, 8h às 20h' });
    await userEvent.click(within(servico).getByRole('button', { name: 'Trocar' }));
    const d = await screen.findByRole('dialog', { name: 'Trocar' });
    const charlie = await within(d).findByRole('button', { name: /CHARLIE/ });
    const itemCharlie = charlie.closest('li')!;
    // 6.253: a nota e a faixa são do cartão (o botão), e não do item da lista
    await waitFor(() => expect(charlie.querySelector('[data-nota-na-lista]')).toHaveTextContent('Entregar a CNH'));
    expect(charlie).toHaveAttribute('data-faixa-de-nota');
    expect(charlie.className).toContain('before:bg-vinho-texto');
    expect(itemCharlie).not.toHaveAttribute('data-faixa-de-nota');
    expect(within(itemCharlie).queryByRole('button', { name: /Nota aberta/ })).toBeNull();
    // os já escalados também: a faixa e a nota embaixo do nome
    await userEvent.click(within(d).getByRole('tab', { name: /^Já escalados neste dia/ }));
    const itemBravo = (await within(d).findByText(/SD BRAVO/)).closest('li')!;
    expect(itemBravo).toHaveAttribute('data-faixa-de-nota');
    expect(itemBravo.querySelector('[data-nota-na-lista]')).toHaveTextContent('Pedir o atestado');
    // um GET de marcas por lista: a Grade pergunta a dela e o Trocar a dele
    expect(chamadasA(f, ROTA_MARCAS)).toBeGreaterThanOrEqual(2);
    await userEvent.click(within(d).getByRole('tab', { name: /^Da unidade/ }));
    await userEvent.click(await within(d).findByRole('button', { name: /CHARLIE/ }));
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
  it('o militar de fora do mês que tem nota aparece com a faixa; a lista do mês não é pedida de novo', async () => {
    const ZULU = linha('ZULU', '100099-9');
    const base = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA_GRADE]: { status: 200, corpo: GRADE }, [ROTA_BUSCA]: { status: 200, corpo: [ZULU] } });
    const f = marcasConformeOPedido({ ...MARCAS, 'm-ZULU': { abertas: 1, primeira: 'Pedir o atestado', prazo: null } }, base);
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('th [data-faixa-de-nota]')).not.toBeNull());
    await userEvent.type(screen.getByLabelText('Buscar militar'), 'zulu');
    await waitFor(() => expect(linhaDe('ZULU')?.querySelector('th [data-faixa-de-nota]')).toBeTruthy());
    expect(linhaDe('ZULU').querySelector('th')!.querySelector('button')!.getAttribute('aria-label')).toMatch(/, nota aberta: Pedir o atestado$/);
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
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('th [data-faixa-de-nota]')).not.toBeNull());
    const botao = within(linhaDe('SOLDADO').querySelector('th')!).getByRole('button');
    expect(botao.getAttribute('aria-label')).toMatch(/, nota aberta: Entregar a CNH · \+1 nota$/);
    // quem não tem nota segue com o nome de antes
    expect(within(linhaDe('CABO').querySelector('th')!).getByRole('button')).toHaveAccessibleName('Abrir a ficha de SD CABO');
  });

  it('nome de guerra de 30 caracteres: a faixa fica à vista e o nome corta sem ela tomar lugar', async () => {
    const NOME = 'SARGENTO-ALMEIDA-DO-NASCIMENTO'.slice(0, 30);
    expect(NOME).toHaveLength(30);
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha(NOME, '100001-1')] }] } },
      [ROTA_MARCAS]: { status: 200, corpo: { [`m-${NOME}`]: { abertas: 1, primeira: 'Entregar a CNH', prazo: null } } },
    });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: new RegExp(NOME) });
    await waitFor(() => expect(linhaDe(NOME).querySelector('th [data-faixa-de-nota]')).not.toBeNull());
    const nome = within(linhaDe(NOME)).getByText(NOME);
    expect(nome.className).toContain('min-w-0');
    expect(nome.className).toContain('truncate');
    // cortado com reticências, o nome inteiro fica na dica
    expect(nome).toHaveAttribute('title', NOME);
    // a faixa é um traço na borda (pseudo-elemento): o canto só tem o ícone da ficha, nada da nota
    expect([...linhaDe(NOME).querySelector('[data-canto]')!.children].map((e) => e.hasAttribute('data-icone-da-ficha'))).toEqual([true]);
  });

  it('com o Em lote ligado, a linha de quem tem nota mantém a faixa', async () => {
    gradeApi({ status: 200, corpo: MARCAS }, { 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] }, 'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] } });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /SOLDADO/ });
    await userEvent.click(await screen.findByRole('button', { name: 'Em lote' }));
    await screen.findByRole('region', { name: 'Lote' });
    expect(screen.getByRole('button', { name: 'Em lote' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(linhaDe('SOLDADO').querySelector('th [data-faixa-de-nota]')).not.toBeNull());
    expect(linhaDe('CABO').querySelector('[data-faixa-de-nota]')).toBeNull();
  });
});

describe('escrever uma nota na janela da Grade (6.239)', () => {
  it('invalida as marcas: um novo pedido, para a faixa acompanhar', async () => {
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

describe('a faixa no canto da Grade (6.249)', () => {
  const comMotorista = () =>
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('TAVARES', '100004-4', { motorista: true, cnh: ['D'] })] }] } },
      [ROTA_MARCAS]: { status: 200, corpo: { 'm-TAVARES': { abertas: 3, primeira: 'Entregar a cópia da CNH', prazo: '2026-12-15' } } },
    });

  it('quem é motorista e tem nota: a faixa na borda e só a marca de motorista no canto', async () => {
    comMotorista();
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('rowheader', { name: /TAVARES/ });
    await waitFor(() => expect(linhaDe('TAVARES').querySelector('th [data-faixa-de-nota]')).not.toBeNull());
    const canto = linhaDe('TAVARES').querySelector('[data-canto]')!;
    expect(canto.querySelector('[data-marca-de-motorista]')).not.toBeNull();
    expect(canto.querySelector('[data-marca-de-nota]')).toBeNull();
  });

  it('no celular em tela cheia (a coluna de 112 px) a faixa continua à vista, com as mesmas medidas', async () => {
    comMotorista();
    abrir(`/grade?mes=${MES}&cheia=true`);
    await screen.findByRole('rowheader', { name: /TAVARES/ });
    const faixa = await waitFor(() => {
      const e = linhaDe('TAVARES').querySelector<HTMLElement>('th [data-faixa-de-nota]');
      expect(e).not.toBeNull();
      return e!;
    });
    expect(faixa.className).toContain('before:bg-vinho-texto');
    expect(faixa.className).toContain('before:w-[5px]');
    expect(faixa.className).not.toContain('max-md:before:hidden');
    expect(document.querySelector('[data-marca-de-nota]')).toBeNull();
  });
});
