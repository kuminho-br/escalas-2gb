import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFRawStream, type PDFRef } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { LinhaDoResumo } from '../src/documentos/resumo-por-militar.ts';
import { desenharFolhas, type Assinatura, type BlocoDaFolha, type TabelaDaParte, type DiaNaFolha, type FioNaFolha, type FundoNaFolha, type GuarnicaoNaFolha, type IconeNaFolha, type LinhaDaGuarnicao, type MarcaNaFolha, type TextoNaFolha } from '../src/documentos/folha.ts';

// 6.161, Task 2: a folha A4 do documento, desenhada com o pdf-lib, sem banco. Os textos desenhados vão para um registro (página, texto, posição): é por ele que o teste lê a folha. Nomes fictícios.
const CABECALHO_PUBLICADA = { linhaDaUnidade: '1ª SB / 2º GB · Caruaru · DInter 1', estado: { previa: false as const, em: '28/11/2026' } };
const CABECALHO_PREVIA = (aviso = true) => ({ linhaDaUnidade: '1ª SB / 2º GB · Caruaru · DInter 1', estado: { previa: true as const, sigla: '1ª SB', aviso } });
const RODAPE = { geradoEm: '09/12/2026 às 14:32', por: '2º SGT FICTICIO' };
const ASSINATURA = { nome: null, posto: null, cargo: 'Comandante da 1ª SB' };

const linha = (funcao: string, nome = 'ALMEIDA', guarnicao = '', servico = '') => ({ guarnicao, funcao, posto: 'SD', nome, matricula: '102300-0', servico });
const dias = (n: number, linhas = 4): DiaNaFolha[] =>
  Array.from({ length: n }, (_, i) => ({
    dia: (i % 31) + 1, semana: 'terça', feriado: i === 24 ? 'Natal' : null, cinza: i % 7 === 5,
    turnos: [{ turno: '1º turno · 7h às 19h', linhas: Array.from({ length: linhas }, (_, k) => linha(['Chefe', 'Motorista', 'Socorrista', 'Auxiliar'][k % 4]!, `NOME${i}X${k}`)) }],
  }));

async function desenhar(blocos: BlocoDaFolha[], previa = false, o: { aviso?: boolean; assinatura?: Assinatura | null } = {}) {
  const registro: TextoNaFolha[] = [];
  const fios: FioNaFolha[] = [];
  const icones: IconeNaFolha[] = [];
  const marcas: MarcaNaFolha[] = [];
  const cabecalho = previa ? CABECALHO_PREVIA(o.aviso ?? true) : CABECALHO_PUBLICADA;
  const assinatura = o.assinatura === undefined ? ASSINATURA : o.assinatura;
  const pdf = await desenharFolhas({ cabecalho, titulo: 'Escala Defensoria Pública Caruaru', subtitulo: 'Dezembro de 2026 · 21 dias com escalados', blocos, assinatura, rodape: RODAPE }, { registro, fios, icones, marcas });
  return { pdf, registro, fios, icones, marcas, doc: await PDFDocument.load(pdf) };
}
const textosDaPagina = (r: TextoNaFolha[], p: number) => r.filter((t) => t.pagina === p).map((t) => t.texto);
// o efetivo do dia (6.161.3): a linha ocupada, a vaga e a guarnição com a sigla da viatura
const ocupada = (funcao: string, nome: string, extra: Partial<Extract<LinhaDaGuarnicao, { vaga: false }>> = {}): LinhaDaGuarnicao =>
  ({ funcao, vaga: false, posto: 'SD', nome, matricula: '102300-0', servico: 'Pronto', saiu: null, ...extra });
const vaga = (funcao: string): LinhaDaGuarnicao => ({ funcao, vaga: true });
// 6.181: a vaga aberta por quem saiu por afastamento (a linha "(vago)" e, embaixo, a de quem saiu)
const vago = (funcao: string, nome: string, extra: Partial<{ posto: string; matricula: string; motivo: string }> = {}): LinhaDaGuarnicao =>
  ({ funcao, vaga: true, saiuPorAfastamento: { posto: '3º SGT', nome, matricula: '102633-7', motivo: 'Curso', ...extra } });
const guarnicao = (nome: string, linhas: LinhaDaGuarnicao[], extra: Partial<GuarnicaoNaFolha> = {}): GuarnicaoNaFolha => ({ nome, viatura: 'ABT', horario: null, linhas, ...extra });
const rgb255 = (c: { red: number; green: number; blue: number }) => [c.red, c.green, c.blue].map((x) => Math.round(x * 255));

describe('a folha A4 do documento', () => {
  it('é A4 em retrato, e o PDF começa com %PDF', async () => {
    const { pdf, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(3) }]);
    expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(841.89, 1);
  });

  it('40 dias de 4 linhas passam de uma folha, sem partir dia nenhum; o título e o cabeçalho da tabela se repetem, com "· continuação"', async () => {
    const { registro, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 40; i++) {
      const paginas = new Set(registro.filter((t) => t.texto.startsWith(`NOME${i}X`)).map((t) => t.pagina));
      expect(paginas.size, `o dia ${i} ficou partido`).toBe(1);
    }
    for (let p = 1; p < doc.getPageCount(); p++) {
      const textos = textosDaPagina(registro, p);
      // como no mockup: o título se repete, e a linha de baixo diz "· continuação"
      expect(textos).toContain('Escala Defensoria Pública Caruaru');
      expect(textos).toContain('· continuação');
      expect(textos).toContain('Matrícula');
      expect(textos).toContain('Corpo de Bombeiros Militar de Pernambuco');
    }
  });

  it('o rodapé "Página p de N" e quem gerou estão em toda página', async () => {
    const { registro, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }]);
    const n = doc.getPageCount();
    for (let p = 0; p < n; p++) {
      expect(textosDaPagina(registro, p)).toContain(`Página ${p + 1} de ${n}`);
      // a data e a hora vão em negrito, como no mockup: são três trechos na mesma linha
      expect(textosDaPagina(registro, p).join('|')).toContain('Gerado pelo Sistema Nexus em |09/12/2026 às 14:32|, por 2º SGT FICTICIO');
    }
  });

  // 9.3: o pé leva o símbolo do Nexus, pequeno e numa cor só, antes da frase
  it('o pé de cada folha leva o símbolo do Nexus em uma cor só, e a frase começa depois dele', async () => {
    const { registro, doc, marcas } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }]);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(marcas.map((m) => m.pagina)).toEqual(Array.from({ length: doc.getPageCount() }, (_, p) => p));
    for (const m of marcas) {
      expect(rgb255(m.cor)).toEqual([51, 51, 51]);
      const frase = registro.find((t) => t.pagina === m.pagina && t.texto === 'Gerado pelo Sistema Nexus em ')!;
      expect(frase.x).toBeGreaterThan(m.x + m.lado);
      // o símbolo fica na mesma linha da frase, na altura dela
      expect(Math.abs(m.y - frase.y)).toBeLessThan(m.lado);
    }
  });

  it('a prévia desenha o carimbo, a marca d\'água em toda página e o aviso; a publicada, não', async () => {
    const previa = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }], true);
    for (let p = 0; p < previa.doc.getPageCount(); p++) expect(textosDaPagina(previa.registro, p)).toContain('PRÉVIA');
    const todos = previa.registro.map((t) => t.texto).join(' ');
    expect(todos).toContain('Prévia');
    expect(todos).toContain('Esta escala ainda pode mudar até o dia do serviço. Só quem é da 1ª SB ou das unidades de baixo recebe esta versão.');
    const publicada = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(3) }]);
    const textos = publicada.registro.map((t) => t.texto);
    expect(textos).not.toContain('PRÉVIA');
    expect(textos.join(' ')).not.toContain('Esta escala ainda pode mudar');
    expect(textos).toContain('Publicada');
    expect(textos).toContain('em 28/11/2026');
  });

  it('acentos e símbolos saem como são; o que está fora da fonte (o emoji) vira "?" e o desenho não quebra', async () => {
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [linha('Chefe', 'CONCEIÇÃO 🚒')] }] }] }]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toContain('CONCEIÇÃO ?');
    expect(textos).toContain('1º turno · 7h às 19h');
  });

  it('o nome que não cabe na coluna é cortado com "…"', async () => {
    const comprido = 'NOMEDEGUERRAMUITOMUITOMUITOCOMPRIDODEMAISPARAACOLUNA';
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [linha('Chefe', comprido)] }] }] }]);
    const nome = registro.find((t) => t.texto.startsWith('NOMEDEGUERRA'))!;
    expect(nome.texto.endsWith('…')).toBe(true);
    const matricula = registro.find((t) => t.texto === '102300-0')!;
    expect(nome.x + nome.largura).toBeLessThan(matricula.x);
  });

  it('a função com o nome da guarnição ("ABT-01 · Socorrista") cabe inteira: a coluna da função cresce e o nome cede', async () => {
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [linha('ABT-01 · Socorrista', 'ALMEIDA')] }] }] }]);
    const funcao = registro.find((t) => t.texto.startsWith('ABT-01'))!;
    expect(funcao.texto).toBe('ABT-01 · Socorrista');
    const posto = registro.find((t) => t.texto === 'SD' && Math.abs(t.y - funcao.y) < 1)!;
    expect(funcao.x + funcao.largura).toBeLessThan(posto.x);
  });

  it('o dia que não cabe nem numa folha inteira continua na seguinte, com "(cont.)", e nada passa do pé da folha (revisão final, achado 3)', async () => {
    const { registro, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(1, 70) }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    const linhas = registro.filter((t) => t.texto.startsWith('NOME0X'));
    expect(linhas).toHaveLength(70);
    for (const t of linhas) expect(t.y, t.texto).toBeGreaterThanOrEqual(50);
    expect(registro.filter((t) => t.pagina === 1).map((t) => t.texto)).toContain('Terça (cont.)');
  });

  it('entre dois turnos do mesmo dia, o fio é cinza médio e mais grosso que o das linhas; num dia de um turno só, não há esse fio (6.161.2)', async () => {
    const turno = (nome: string, k: number) => ({ turno: nome, linhas: [linha('Chefe', `T${k}A`), linha('Motorista', `T${k}B`)] });
    const { registro, fios } = await desenhar([{ tipo: 'tabela-do-mes', dias: [
      { dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [turno('1º turno · 0h às 8h', 1), turno('2º turno · 8h às 16h', 2), turno('3º turno · 16h às 0h', 3)] },
      { dia: 2, semana: 'quarta', feriado: null, cinza: false, turnos: [turno('1º turno · 8h às 20h', 4)] },
    ] }]);
    const grossos = fios.filter((f) => f.espessura === 1.5 * 0.75);
    expect(grossos).toHaveLength(2); // só os dois do 1º dia
    for (const f of grossos) expect([f.cor.red, f.cor.green, f.cor.blue].map((c) => Math.round(c * 255))).toEqual([140, 140, 140]);
    const yTurno = (n: string) => registro.find((t) => t.texto.startsWith(n))!.y;
    expect(grossos.every((f) => f.y < yTurno('1º turno · 0h') && f.y > yTurno('3º turno'))).toBe(true);
  });

  it('o dia partido entre folhas não leva o fio grosso no pé nem no topo da folha (6.161.2)', async () => {
    const turno = (nome: string, k: number) => ({ turno: nome, linhas: Array.from({ length: 35 }, (_, i) => linha('Chefe', `P${k}X${i}`)) });
    const { registro, fios, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [turno('1º turno · 0h às 12h', 1), turno('2º turno · 12h às 0h', 2)] }] }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    const grossos = fios.filter((f) => f.espessura === 1.5 * 0.75);
    expect(grossos.length).toBeGreaterThan(0);
    for (const f of grossos) {
      expect(f.y).toBeGreaterThanOrEqual(50);
      const linhasDaPagina = registro.filter((t) => t.pagina === f.pagina && /^P\dX/.test(t.texto)).map((t) => t.y);
      expect(f.y).toBeLessThan(Math.max(...linhasDaPagina));
      expect(f.y).toBeGreaterThan(Math.min(...linhasDaPagina));
    }
  });

  it('o dia vazio sai com o traço; o efetivo do dia também desenha, e não há a lista dos militares (6.161.2)', async () => {
    const { registro } = await desenhar([
      { tipo: 'tabela-do-mes', dias: [{ dia: 2, semana: 'quarta', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [{ guarnicao: '', funcao: 'Chefe', posto: '', nome: '', matricula: '', servico: '' }] }] }] },
      { tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [guarnicao('ABT-01', [ocupada('Chefe', 'BARRETO'), vaga('Socorrista')])] },
    ]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toContain('—');
    expect(textos).toEqual(expect.arrayContaining(['Turno A', '8h às 20h', 'ABT-01', 'vaga', 'Comandante da 1ª SB']));
    expect(textos).not.toContain('Militares da escala');
  });

  it('o turno é uma tabela da largura da folha: os títulos das colunas, a guarnição com a plaquinha e o horário próprio (6.161.3)', async () => {
    const { registro } = await desenhar([{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [
      guarnicao('Incêndio', [ocupada('Chefe', 'BARRETO'), ocupada('Motorista', 'MORAES')]),
      guarnicao('PE-Seguro', [ocupada('Socorrista', 'XAVIER')], { viatura: 'AR', horario: '8h às 16h' }),
    ] }]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toEqual(expect.arrayContaining(['Guarnição', 'Função', 'Grad.', 'Nome', 'Matrícula', 'Serviço', '8h às 16h']));
    expect(textos).not.toContain('ATIVADA');
    expect(textos).not.toContain('NÃO ATIVADA');
    const nome = registro.find((t) => t.texto === 'Incêndio')!;
    const sigla = registro.find((t) => t.texto === 'ABT')!;
    const funcao = registro.find((t) => t.texto === 'Chefe')!;
    expect(sigla.x + sigla.largura).toBeLessThan(funcao.x);
    expect(sigla.y).toBeLessThan(nome.y);
    // a tabela vai até a borda direita: a coluna Serviço fica no fim da folha
    expect(registro.find((t) => t.texto === 'Serviço')!.x).toBeGreaterThan(470);
  });

  it('nada é cortado: o nome e a função longos quebram a linha (6.161.3)', async () => {
    const funcaoLonga = 'Auxiliar de Linha de Combate a Incêndio';
    const nomeLongo = 'LUIZ FERNANDO DE ALBUQUERQUE CAVALCANTI';
    const { registro } = await desenhar([{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [guarnicao('Resgate', [ocupada(funcaoLonga, nomeLongo), ocupada('Chefe', 'BARRETO')])] }]);
    expect(registro.filter((t) => t.texto.endsWith('…'))).toEqual([]);
    const pedacos = (inteiro: string) => {
      const primeiro = registro.find((t) => inteiro.startsWith(t.texto) && t.texto.length > 1)!;
      return registro.filter((t) => Math.abs(t.x - primeiro.x) < 0.01 && inteiro.includes(t.texto)).sort((a, b) => b.y - a.y);
    };
    const daFuncao = pedacos(funcaoLonga);
    expect(daFuncao.length).toBeGreaterThan(1);
    expect(daFuncao.map((t) => t.texto).join(' ')).toBe(funcaoLonga);
    expect(pedacos(nomeLongo).map((t) => t.texto).join(' ')).toBe(nomeLongo);
    // a linha cresce: a seguinte começa abaixo do último pedaço
    expect(registro.find((t) => t.texto === 'BARRETO')!.y).toBeLessThan(daFuncao.at(-1)!.y);
  });

  it('a permuta: entrou por permuta ao lado do nome e, embaixo, saiu com o nome riscado (6.161.3)', async () => {
    const { registro, fios } = await desenhar([{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [
      guarnicao('Incêndio', [ocupada('Motorista', 'MORAES', { saiu: { posto: '3º SGT', nome: 'VIEIRA', matricula: '102448-8' } }), ocupada('Chefe', 'BARRETO')]),
    ] }]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toEqual(expect.arrayContaining(['entrou por permuta', 'saiu', 'VIEIRA', '3º SGT', '102448-8']));
    const moraes = registro.find((t) => t.texto === 'MORAES')!;
    const entrou = registro.find((t) => t.texto === 'entrou por permuta')!;
    expect(entrou.x).toBeGreaterThan(moraes.x + moraes.largura);
    expect(Math.abs(entrou.y - moraes.y)).toBeLessThan(1);
    const vieira = registro.find((t) => t.texto === 'VIEIRA')!;
    expect(vieira.y).toBeLessThan(moraes.y);
    expect(vieira.y).toBeGreaterThan(registro.find((t) => t.texto === 'BARRETO')!.y);
    const risco = fios.find((f) => f.espessura === 0.75 && Math.abs(f.x1 - vieira.x) < 0.01 && Math.abs(f.x2 - (vieira.x + vieira.largura)) < 0.01);
    expect(risco).toBeDefined();
    expect(risco!.y).toBeGreaterThan(vieira.y);
    expect(risco!.y).toBeLessThan(vieira.y + vieira.tamanho * 0.6);
  });

  // 6.196 (item 201): o número do SEI da permuta vai entre parênteses, só no PDF (o número é fictício)
  const comSei = (sei: string | null) =>
    desenhar([{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [
      guarnicao('Incêndio', [ocupada('Motorista', 'MORAES', { saiu: { posto: '3º SGT', nome: 'VIEIRA', matricula: '102448-8', sei } }), ocupada('Chefe', 'BARRETO')]),
    ] }]);

  it('a permuta com o número do SEI diz "entrou por permuta (número)"; sem o número, como antes (6.196, Review Focus 5)', async () => {
    const textos = (await comSei('12/2026')).registro.map((t) => t.texto);
    expect(textos).toContain('entrou por permuta (12/2026)');
    for (const sei of [null, '']) {
      const semNumero = (await comSei(sei)).registro.map((t) => t.texto);
      expect(semNumero).toContain('entrou por permuta');
      expect(semNumero.join('|')).not.toContain('(');
    }
  });

  it('o número do SEI comprido quebra a linha dentro da coluna do nome, sem cobrir o nome nem a linha de quem saiu (6.196, Review Focus 4)', async () => {
    const sei = '9999999999.000000/2026-00-ANEXO-FICTICIO-ABCDEFGHIJKLMNOPQRS';
    expect(sei).toHaveLength(60);
    const { registro } = await comSei(sei);
    const nome = registro.find((t) => t.texto === 'MORAES')!;
    const inicio = registro.findIndex((t) => t.texto.startsWith('entrou por permuta'));
    // os pedaços da frase: o mesmo corpo de letra e a mesma coluna do nome, um embaixo do outro
    const pedacos = registro.filter((t, i) => i >= inicio && t.tamanho === registro[inicio]!.tamanho && Math.abs(t.x - nome.x) < 0.01);
    expect(pedacos.length).toBeGreaterThan(1);
    expect(pedacos.map((t) => t.texto).join('').replaceAll(' ', '')).toBe(`entrou por permuta (${sei})`.replaceAll(' ', ''));
    const matricula = registro.find((t) => t.texto === 'Matrícula')!;
    for (const p of pedacos) expect(p.x + p.largura).toBeLessThan(matricula.x);
    const ys = [nome.y, ...pedacos.map((t) => t.y), registro.find((t) => t.texto === 'VIEIRA')!.y];
    for (let i = 1; i < ys.length; i++) expect(ys[i - 1]! - ys[i]!, `linha ${i}`).toBeGreaterThan(registro[inicio]!.tamanho);
  });

  // 6.181 (item 190): o afastado que manteve o serviço sai como numa permuta: em cima, a função "(vago)"; embaixo, a seta vermelha para baixo, "saiu", o nome riscado e o motivo
  describe('quem saiu por afastamento (6.181)', () => {
    const turno = (guarnicoes: GuarnicaoNaFolha[]): BlocoDaFolha[] => [{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes }];
    const normais = (prefixo: string, n: number) => Array.from({ length: n }, (_, k) => ocupada('Chefe', `${prefixo}${k}`));
    const FIO_DA_LINHA = '228,228,228';

    it('o texto: "(vago)" em itálico cinza na função, a graduação em cinza, "saiu", o nome no cinza da permuta, o motivo entre parênteses em cinza e a matrícula', async () => {
      const { registro } = await desenhar(turno([guarnicao('Resgate', [vago('Chefe', 'MEDEIROS'), ocupada('Motorista', 'TAVARES')])]));
      const v = registro.find((t) => t.texto === '(vago)')!;
      expect(v.italico).toBe(true);
      expect(rgb255(v.cor)).toEqual([138, 138, 138]);
      const saiu = registro.find((t) => t.texto === 'saiu')!;
      expect(rgb255(saiu.cor)).toEqual([68, 68, 68]);
      const nome = registro.find((t) => t.texto === 'MEDEIROS')!;
      expect(rgb255(nome.cor)).toEqual([102, 102, 102]);
      const motivo = registro.find((t) => t.texto === '(Curso)')!;
      expect(rgb255(motivo.cor)).toEqual([85, 85, 85]);
      // o motivo vem depois do nome, na mesma linha
      expect(motivo.x).toBeGreaterThanOrEqual(nome.x + nome.largura);
      expect(Math.abs(motivo.y - nome.y)).toBeLessThan(1);
      // a linha de quem saiu fica abaixo da função, com a graduação e a matrícula nas colunas delas
      expect(saiu.y).toBeLessThan(v.y);
      expect(rgb255(registro.find((t) => t.texto === '3º SGT')!.cor)).toEqual([68, 68, 68]);
      expect(rgb255(registro.find((t) => t.texto === '102633-7')!.cor)).toEqual([68, 68, 68]);
      // quem está de serviço continua como é
      expect(registro.find((t) => t.texto === 'TAVARES')!.italico).toBe(false);
    });

    it('o nome sai riscado em vinho (1,5 px), e o motivo sem risco', async () => {
      const { registro, fios } = await desenhar(turno([guarnicao('Resgate', [vago('Chefe', 'MEDEIROS')])]));
      const nome = registro.find((t) => t.texto === 'MEDEIROS')!;
      const risco = fios.find((f) => Math.abs(f.espessura - 1.5 * 0.75) < 1e-6 && rgb255(f.cor).join() === '142,27,27' && Math.abs(f.x1 - nome.x) < 0.01 && Math.abs(f.x2 - (nome.x + nome.largura)) < 0.01);
      expect(risco).toBeDefined();
      expect(risco!.y).toBeGreaterThan(nome.y);
      expect(risco!.y).toBeLessThan(nome.y + nome.tamanho * 0.6);
      const motivo = registro.find((t) => t.texto === '(Curso)')!;
      expect(fios.some((f) => rgb255(f.cor).join() === '142,27,27' && f.x1 < motivo.x + motivo.largura && f.x2 > motivo.x && Math.abs(f.y - motivo.y) < motivo.tamanho)).toBe(false);
    });

    it('a seta é vermelha (#B3261E), aponta para baixo (o ícone "saida") e fica na coluna do nome, antes do "saiu"', async () => {
      const { registro, icones } = await desenhar(turno([guarnicao('Resgate', [vago('Chefe', 'MEDEIROS')])]));
      expect(icones).toHaveLength(1);
      expect(icones[0]).toMatchObject({ tipo: 'saida', pagina: 0 });
      expect(rgb255(icones[0]!.cor)).toEqual([179, 38, 30]);
      const saiu = registro.find((t) => t.texto === 'saiu')!;
      expect(icones[0]!.x).toBeLessThan(saiu.x);
    });

    it('a permuta e o afastado no mesmo documento: a permuta com o ícone de troca em vinho e o afastado com a seta vermelha', async () => {
      const { registro, icones } = await desenhar(turno([guarnicao('Resgate', [vago('Chefe', 'MEDEIROS'), ocupada('Resgatista', 'FONSECA', { saiu: { posto: 'SD', nome: 'BRANDÃO', matricula: '102781-1' } })])]));
      expect(icones.map((i) => [i.tipo, rgb255(i.cor).join()]).sort()).toEqual([['saida', '179,38,30'], ['troca', '142,27,27']]);
      expect(registro.map((t) => t.texto)).toEqual(expect.arrayContaining(['entrou por permuta', '(vago)', 'BRANDÃO', 'MEDEIROS']));
    });

    it('a linha "(vago)" não tem o fio de baixo, e a de quem saiu tem', async () => {
      const { registro, fios } = await desenhar(turno([guarnicao('Resgate', [vago('Chefe', 'MEDEIROS'), ocupada('Motorista', 'TAVARES')])]));
      const v = registro.find((t) => t.texto === '(vago)')!;
      const saiu = registro.find((t) => t.texto === 'saiu')!;
      const tavares = registro.find((t) => t.texto === 'TAVARES')!;
      const fiosDaLinha = fios.filter((f) => f.espessura === 0.75 && rgb255(f.cor).join() === FIO_DA_LINHA);
      // entre o "(vago)" e o "saiu": nenhum fio
      expect(fiosDaLinha.filter((f) => f.y < v.y && f.y > saiu.y)).toEqual([]);
      // embaixo do "saiu" (antes da linha seguinte): um fio
      expect(fiosDaLinha.filter((f) => f.y < saiu.y && f.y > tavares.y + tavares.tamanho)).toHaveLength(1);
    });

    it('o "(vago)" e a linha de quem saiu não se separam na quebra, em nenhuma posição da folha', async () => {
      for (let antes = 36; antes <= 52; antes++) {
        const { registro } = await desenhar(turno([guarnicao('ABT-01', [...normais('N', antes), vago('Chefe', 'MEDEIROS'), ...normais('M', 30)])]));
        const v = registro.find((t) => t.texto === '(vago)')!;
        const saiu = registro.find((t) => t.texto === 'saiu')!;
        expect(saiu.pagina, `${antes} linhas antes do "(vago)"`).toBe(v.pagina);
      }
    });

    it('o nome longo quebra e o motivo nunca se sobrepõe ao nome: vem ao lado, se couber, ou na linha de baixo', async () => {
      const nomeLongo = 'LUIZ FERNANDO DE ALBUQUERQUE CAVALCANTI NETO';
      const { registro } = await desenhar(turno([guarnicao('Resgate', [vago('Chefe', nomeLongo, { motivo: 'Licença para tratamento de saúde' })])]));
      const pedacos = registro.filter((t) => nomeLongo.includes(t.texto) && t.texto.length > 2);
      expect(pedacos.map((t) => t.texto).join(' ')).toBe(nomeLongo);
      const motivo = registro.filter((t) => 'Licença para tratamento de saúde'.includes(t.texto.replace(/[()]/g, '')) && t.texto.length > 2 && !nomeLongo.includes(t.texto));
      expect(motivo.map((t) => t.texto.replace(/[()]/g, '')).join(' ')).toBe('Licença para tratamento de saúde');
      expect(registro.find((t) => t.texto.startsWith('(Licença'))).toBeDefined();
      for (const m of motivo) for (const n of pedacos) expect(Math.abs(m.y - n.y) > 1 || m.x >= n.x + n.largura - 0.01 || n.x >= m.x + m.largura - 0.01).toBe(true);
    });
  });

  it('o fio de 2 px entre as guarnições, e não antes da primeira (6.161.3)', async () => {
    const { fios } = await desenhar([{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [
      guarnicao('Incêndio', [ocupada('Chefe', 'BARRETO')]), guarnicao('Resgate', [ocupada('Chefe', 'MEDEIROS')]), guarnicao('Salvamento', [vaga('Chefe')]),
    ] }]);
    const pretos = fios.filter((f) => f.espessura === 2 * 0.75 && rgb255(f.cor).join() === '17,17,17');
    expect(pretos).toHaveLength(2);
  });

  it('a vaga sai em itálico cinza (6.161.3)', async () => {
    const { registro } = await desenhar([{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [guarnicao('Resgate', [ocupada('Chefe', 'MEDEIROS'), vaga('Resgatista')])] }]);
    const v = registro.find((t) => t.texto === 'vaga')!;
    expect(v.italico).toBe(true);
    expect(rgb255(v.cor)).toEqual([154, 154, 154]);
    expect(registro.find((t) => t.texto === 'MEDEIROS')!.italico).toBe(false);
  });

  it('a assinatura sem a função (cargo null) desenha só a primeira linha, e a de cima fica onde estava (6.161.1)', async () => {
    const blocos: BlocoDaFolha[] = [{ tipo: 'tabela-do-mes', dias: dias(2) }];
    const com = await desenhar(blocos, false, { assinatura: { nome: 'JOAO DA SILVA ASSINA', posto: 'SD', cargo: 'Comandante da 1ª SB' } });
    const sem = await desenhar(blocos, false, { assinatura: { nome: 'JOAO DA SILVA ASSINA', posto: 'SD', cargo: null } });
    const textos = (r: typeof com) => r.registro.map((t) => t.texto);
    expect(textos(com)).toContain('Comandante da 1ª SB');
    expect(textos(sem)).toContain('JOAO DA SILVA ASSINA · SD');
    expect(textos(sem)).not.toContain('Comandante da 1ª SB');
    // a segunda linha não é desenhada: sem a função, sai exatamente um texto a menos
    expect(sem.registro.length).toBe(com.registro.length - 1);
    const nome = (r: typeof com) => r.registro.find((t) => t.texto === 'JOAO DA SILVA ASSINA · SD')!;
    expect(nome(sem).y).toBe(nome(com).y);
  });

  it('a assinatura sem a função, de qualquer altura de tabela, fica inteira numa folha só: a linha e o nome na mesma folha e acima do rodapé (revisão final, 6.161.1)', async () => {
    const assinatura = { nome: 'JOAO DA SILVA ASSINA', posto: 'SD', cargo: null };
    for (let n = 1; n <= 26; n++) {
      const { registro, fios } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(n, 3) }], false, { assinatura });
      const nome = registro.filter((t) => t.texto === 'JOAO DA SILVA ASSINA · SD');
      expect(nome, `${n} dias: o nome sai uma vez`).toHaveLength(1);
      const linha = fios.filter((f) => f.pagina === nome[0]!.pagina && Math.abs(f.x2 - f.x1 - 300 * 0.75) < 0.5 && f.y > nome[0]!.y);
      expect(linha.length, `${n} dias: a linha da assinatura na mesma folha, acima do nome`).toBe(1);
      // o rodapé começa em 44 px (o fio dele): o nome, com a parte de baixo das letras, fica acima
      expect(nome[0]!.y - 3, `${n} dias: o nome acima do rodapé`).toBeGreaterThan(44 * 0.75);
    }
  });

  it('sem assinatura, o documento termina no último turno (6.161.3)', async () => {
    const blocos: BlocoDaFolha[] = [{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [guarnicao('Resgate', [ocupada('Chefe', 'MEDEIROS')])] }];
    expect((await desenhar(blocos, false, { assinatura: null })).registro.map((t) => t.texto)).not.toContain('Comandante da 1ª SB');
    expect((await desenhar(blocos)).registro.map((t) => t.texto)).toContain('Comandante da 1ª SB');
  });

  it('a prévia sem aviso: o carimbo e a marca d\'água, sem a caixa nem "pode mudar…" (6.161.3)', async () => {
    const blocos: BlocoDaFolha[] = [{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [guarnicao('Resgate', [ocupada('Chefe', 'MEDEIROS')])] }];
    const sem = (await desenhar(blocos, true, { aviso: false })).registro.map((t) => t.texto);
    expect(sem).toEqual(expect.arrayContaining(['Prévia', 'PRÉVIA']));
    expect(sem).not.toContain('pode mudar até o dia do serviço');
    expect(sem.join(' ')).not.toContain('Esta escala ainda pode mudar');
    const com = (await desenhar(blocos, true, { aviso: true })).registro.map((t) => t.texto);
    expect(com).toContain('pode mudar até o dia do serviço');
    expect(com.join(' ')).toContain('Esta escala ainda pode mudar');
  });

  it('um turno que não cabe no resto da folha vai inteiro para a seguinte; o maior que uma folha se parte entre guarnições, com o título e o cabeçalho repetidos (6.161.3)', async () => {
    const guarnicoes = (turno: string, n: number, linhas: number) =>
      Array.from({ length: n }, (_, g) => guarnicao(`G${turno}${g}`, Array.from({ length: linhas }, (_, k) => ocupada('Chefe', `${turno}${g}X${k}`))));
    // o A enche boa parte da 1ª folha; o B não cabe no resto, mas cabe numa folha: vai inteiro para a 2ª
    const um = await desenhar([
      { tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: guarnicoes('A', 5, 6) },
      { tipo: 'turno', titulo: 'Turno B', horario: '20h às 8h', guarnicoes: guarnicoes('B', 3, 6) },
    ]);
    expect(new Set(um.registro.filter((t) => /^B\dX/.test(t.texto)).map((t) => t.pagina))).toEqual(new Set([1]));
    expect(um.registro.filter((t) => t.texto === 'Turno B').map((t) => t.pagina)).toEqual([1]);
    // o C, maior que uma folha, começa onde está e se parte entre as guarnições
    const dois = await desenhar([
      { tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: guarnicoes('A', 1, 3) },
      { tipo: 'turno', titulo: 'Turno C', horario: '8h às 16h', guarnicoes: guarnicoes('C', 12, 6) },
    ]);
    expect(dois.doc.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(dois.registro.find((t) => t.texto === 'Turno C')!.pagina).toBe(0);
    for (let g = 0; g < 12; g++) expect(new Set(dois.registro.filter((t) => t.texto.startsWith(`C${g}X`)).map((t) => t.pagina)).size, `a guarnição ${g} ficou partida`).toBe(1);
    const paginasDoC = new Set(dois.registro.filter((t) => /^C\d+X/.test(t.texto)).map((t) => t.pagina));
    for (const p of paginasDoC) {
      expect(textosDaPagina(dois.registro, p)).toContain('Turno C');
      expect(textosDaPagina(dois.registro, p)).toContain('Guarnição');
    }
    // nada do turno passa do pé da folha (o rodapé fica embaixo do chão)
    const doTurno = [...um.registro, ...dois.registro].filter((x) => /^([ABC]\d+X|G[ABC]\d|Turno |Guarnição$|Chefe$|SD$|102300-0$|Pronto$)/.test(x.texto));
    expect(doTurno.length).toBeGreaterThan(100);
    for (const t of doTurno) expect(t.y, t.texto).toBeGreaterThanOrEqual(50);
  });

  // 6.161.4 (decisão C): a guarnição mais alta que uma folha (só com dados fora do normal) não passa do pé nem parte o que não se parte
  describe('os acabamentos da guarnição mais alta que uma folha (6.161.4)', () => {
    const CHAO = 50;
    const turno = (guarnicoes: GuarnicaoNaFolha[]): BlocoDaFolha[] => [{ tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes }];
    const normais = (prefixo: string, n: number) => Array.from({ length: n }, (_, k) => ocupada('Chefe', `${prefixo}${k}`));

    it('uma linha mais alta que uma folha inteira não leva as outras junto: as que vêm depois passam para a folha seguinte, e nenhuma passa do pé', async () => {
      // o nome de 6000 letras quebra em muitas linhas: a linha é mais alta que a folha
      const gigante = ocupada('Chefe', Array.from({ length: 700 }, (_, i) => `PALAVRA${i}`).join(' '));
      const { registro, doc } = await desenhar(turno([guarnicao('ABT-01', [gigante, ...normais('DEPOIS', 3)])]));
      expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
      const depois = registro.filter((t) => /^DEPOIS\d$/.test(t.texto));
      expect(depois).toHaveLength(3);
      for (const t of depois) expect(t.y, `${t.texto} na folha ${t.pagina}`).toBeGreaterThanOrEqual(CHAO);
      expect(Math.min(...depois.map((t) => t.pagina))).toBeGreaterThanOrEqual(1);
    });

    it('a linha mais alta que o resto da folha, mas que cabe numa folha inteira, vai para a folha seguinte em vez de passar do pé', async () => {
      // varia a altura do que vem antes, para a linha alta cair em todas as posições possíveis na folha
      for (let antes = 14; antes <= 40; antes++) {
        const alta = ocupada('Chefe', Array.from({ length: 80 }, (_, i) => `ALTA${i}`).join(' '));
        const { registro } = await desenhar(turno([guarnicao('ABT-01', [...normais('ANTES', antes), alta, ...normais('DEPOIS', 40)])]));
        const doTurno = registro.filter((t) => /^(ANTES|DEPOIS)\d+$|^ALTA\d+$/.test(t.texto));
        for (const t of doTurno) expect(t.y, `${antes} antes: ${t.texto} na folha ${t.pagina}`).toBeGreaterThanOrEqual(CHAO);
      }
    });

    it('a guarnição partida entre folhas: nada da coluna dela fica fora do fundo cinza de cada pedaço (o nome sempre; a plaquinha e o horário, só se couberem)', async () => {
      let pedacoCurto = 0;
      for (let linhas = 20; linhas <= 100; linhas++) {
        const g = guarnicao('Resgate Salvamento Aquático', normais('X', linhas), { viatura: 'ABT 01', horario: '8h às 16h' });
        const registro: TextoNaFolha[] = [];
        const fundos: FundoNaFolha[] = [];
        const doc = { cabecalho: CABECALHO_PUBLICADA, titulo: 'Escala', subtitulo: 'Dezembro', blocos: turno([g]), assinatura: null, rodape: RODAPE };
        await desenharFolhas(doc, { registro, fios: [], fundos });
        const paginas = new Set(registro.map((t) => t.pagina));
        for (const p of paginas) {
          const fundo = fundos.find((f) => f.pagina === p && f.largura > 80 && f.largura < 140 && f.altura > 5);
          if (!fundo) continue;
          if (fundo.altura < 70) pedacoCurto++;
          const daColuna = registro.filter((t) => t.pagina === p && t.x >= fundo.x && t.x < fundo.x + fundo.largura && /^(Resgate|Salvamento|Aquático|ABT 01|8h às 16h)$/.test(t.texto));
          for (const t of daColuna) {
            expect(t.y, `${linhas} linhas, folha ${p}: ${t.texto} abaixo do fundo`).toBeGreaterThanOrEqual(fundo.y);
            expect(t.y, `${linhas} linhas, folha ${p}: ${t.texto} acima do fundo`).toBeLessThanOrEqual(fundo.y + fundo.altura);
          }
          // o nome vem sempre
          expect(daColuna.some((t) => t.texto === 'Resgate'), `${linhas} linhas, folha ${p}: o nome`).toBe(true);
        }
      }
      // a varredura passou por pedaços mais baixos que a coluna inteira (senão o teste não provaria nada)
      expect(pedacoCurto).toBeGreaterThan(0);
    });

    // revisão final: uma folha de prévia com o aviso tem menos espaço que a conta do turno supõe; a linha que não cabe no resto não pode deixar o título e o cabeçalho do turno sozinhos no fim da folha
    it('com o aviso da prévia na folha, o título e o cabeçalho do turno nunca ficam sozinhos no fim dela', async () => {
      for (let palavras = 40; palavras <= 400; palavras += 6) {
        const alta = ocupada('Chefe', Array.from({ length: palavras }, (_, i) => `ALTA${i}`).join(' '));
        const { registro } = await desenhar(turno([guarnicao('ABT-01', [alta, ...normais('DEPOIS', 80)])]), true, { aviso: true });
        const naPrimeira = registro.filter((t) => t.pagina === 0);
        expect(naPrimeira.some((t) => t.texto === 'Turno A'), `${palavras} palavras`).toBe(true);
        expect(naPrimeira.some((t) => /^(ALTA|DEPOIS)/.test(t.texto)), `${palavras} palavras: o título do turno ficou sem linha embaixo`).toBe(true);
      }
    });

    it('a linha "entrou por permuta" e a linha "saiu" não se separam na quebra, em nenhuma posição da folha', async () => {
      for (let antes = 36; antes <= 52; antes++) {
        const permuta = ocupada('Motorista', 'LIMA', { saiu: { posto: 'CB', nome: 'MOURA', matricula: '102301-1' } });
        const { registro } = await desenhar(turno([guarnicao('ABT-01', [...normais('N', antes), permuta, ...normais('M', 30)])]));
        const entrou = registro.find((t) => t.texto === 'entrou por permuta')!;
        const saiu = registro.find((t) => t.texto === 'saiu')!;
        expect(saiu.pagina, `${antes} linhas antes da permuta`).toBe(entrou.pagina);
      }
    });
  });

  // 6.161.4 (decisão D): os dois textos sem largura garantida são cortados com "…" na largura que têm
  it('a assinatura com um nome muito longo e o "por" do rodapé muito longo terminam em "…" e cabem na largura', async () => {
    const nome = 'ANTONIO CARLOS DE ALBUQUERQUE CAVALCANTI '.repeat(3).trim();
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(2) }], false, { assinatura: { nome, posto: 'MAJ BM', cargo: 'Comandante da 1ª SB' } });
    const assinatura = registro.find((t) => t.texto.startsWith('ANTONIO CARLOS') && t.texto.endsWith('…'))!;
    expect(assinatura, 'o nome da assinatura cortado').toBeDefined();
    expect(assinatura.largura).toBeLessThanOrEqual(515.28);
    // o rodapé: o "por" de 120 letras
    const doc = { cabecalho: CABECALHO_PUBLICADA, titulo: 'Escala', subtitulo: 'Dezembro', blocos: [{ tipo: 'tabela-do-mes' as const, dias: dias(2) }], assinatura: null, rodape: { geradoEm: '09/12/2026 às 14:32', por: 'MARIA DAS GRACAS '.repeat(8).trim() } };
    const registro2: TextoNaFolha[] = [];
    await desenharFolhas(doc, { registro: registro2, fios: [] });
    const por = registro2.find((t) => t.texto.startsWith(', por MARIA') )!;
    expect(por.texto.endsWith('…')).toBe(true);
    const pagina = registro2.find((t) => /^Página 1 de/.test(t.texto))!;
    expect(por.x + por.largura, 'o "por" não chega ao "Página 1 de 1"').toBeLessThanOrEqual(pagina.x);
  });
});

// 6.173: o resumo por militar depois da tabela do mês. As medidas são as do mockup `resumo-por-militar` (classes `rm-*`), de px para pt.
describe('o resumo por militar na folha (6.173)', () => {
  const PX = 0.75;
  const ESQUERDA = 40;
  const DIREITA = 595.28 - 40;
  const LARGURA = DIREITA - ESQUERDA;
  const militar = (nome: string, n: number, servicos: { dia: number; turno: string }[] = [{ dia: 2, turno: '1º' }], posto = '3º Sgt'): LinhaDoResumo => ({ posto, nome, matricula: `10${String(2000 + n)}-${n % 10}`, servicos });
  /** n serviços em dias e turnos que se alternam (01 1º, 02 2º, 03 1º…). */
  const muitos = (n: number) => Array.from({ length: n }, (_, i) => ({ dia: (i % 28) + 1, turno: i % 2 ? '2º' : '1º' }));
  const resumo = (linhas: LinhaDoResumo[]): BlocoDaFolha => ({ tipo: 'resumo', linhas });
  const tabela = (n: number): BlocoDaFolha => ({ tipo: 'tabela-do-mes', dias: dias(n) });
  async function renderizar(blocos: BlocoDaFolha[], o: { previa?: boolean } = {}) {
    const registro: TextoNaFolha[] = [];
    const fios: FioNaFolha[] = [];
    const fundos: FundoNaFolha[] = [];
    const pdf = await desenharFolhas(
      { cabecalho: o.previa ? CABECALHO_PREVIA() : CABECALHO_PUBLICADA, titulo: 'Escala JES', subtitulo: 'Dezembro de 2026 · 3 dias com escalados', blocos, assinatura: ASSINATURA, rodape: RODAPE },
      { registro, fios, fundos },
    );
    return { registro, fios, fundos, doc: await PDFDocument.load(pdf) };
  }
  const texto = (r: TextoNaFolha[], t: string) => r.find((x) => x.texto === t)!;
  const doFio = (f: FioNaFolha) => rgb255(f.cor).join(',');
  /** Os fios que fecham as linhas dos militares (cinza #DADADA), de cima para baixo, numa folha. */
  const fiosDasLinhas = (fios: FioNaFolha[], pagina: number) => fios.filter((f) => f.pagina === pagina && doFio(f) === '218,218,218').sort((a, b) => b.y - a.y);
  /** O que o rodapé desenha (abaixo do chão do conteúdo, y < 30): fica fora das contas do que passa do pé. */
  const doCorpo = (r: TextoNaFolha[]) => r.filter((t) => t.y >= 30);

  it('depois da tabela: o título com a quantidade e a ordem, os quatro títulos das colunas e uma linha por militar, com o posto em maiúsculas', async () => {
    const { registro } = await renderizar([tabela(2), resumo([militar('BARRETO', 1, [{ dia: 2, turno: '1º' }, { dia: 14, turno: '2º' }], '2º Sgt'), militar('LIMA', 2), militar('PINTO', 3)])]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toEqual(expect.arrayContaining(['Resumo por militar', '3 militares, por antiguidade', 'Militar', 'Matrícula', 'Total', 'Dias e turnos', '2º SGT', 'BARRETO', 'LIMA', 'PINTO']));
    expect(textos).not.toContain('2º Sgt');
    // é depois da tabela (a última linha dela) e as linhas seguem a ordem recebida, de cima para baixo
    const doMes = registro.filter((t) => /^NOME\dX\d$/.test(t.texto));
    const fim = doMes.reduce((a, b) => (a.pagina > b.pagina || (a.pagina === b.pagina && a.y < b.y) ? a : b));
    const titulo = texto(registro, 'Resumo por militar');
    expect(titulo.pagina > fim.pagina || (titulo.pagina === fim.pagina && titulo.y < fim.y)).toBe(true);
    const ordem = ['BARRETO', 'LIMA', 'PINTO'].map((n) => texto(registro, n).y);
    expect(ordem[0]).toBeGreaterThan(ordem[1]!);
    expect(ordem[1]).toBeGreaterThan(ordem[2]!);
  });

  it('com um militar só, o título diz "1 militar, por antiguidade"', async () => {
    const um = await renderizar([resumo([militar('BARRETO', 1)])]);
    expect(um.registro.map((t) => t.texto)).toContain('1 militar, por antiguidade');
    expect(um.registro.map((t) => t.texto)).not.toContain('1 militares, por antiguidade');
  });

  it('o título tem 16 px em negrito e, ao lado, 11,5 px cinza; o fio de baixo é preto de 2 px, e o cabeçalho das colunas, 10 px cinza #777 com o fio de 1 px', async () => {
    const { registro, fios } = await renderizar([resumo([militar('BARRETO', 1)])]);
    const titulo = texto(registro, 'Resumo por militar');
    const quantos = texto(registro, '1 militar, por antiguidade');
    expect([titulo.tamanho, quantos.tamanho]).toEqual([16 * PX, 11.5 * PX]);
    expect(quantos.y).toBeCloseTo(titulo.y, 5);
    expect(quantos.x - (titulo.x + titulo.largura)).toBeCloseTo(10 * PX, 1);
    expect(rgb255(quantos.cor)).toEqual([85, 85, 85]);
    const fioDoTitulo = fios.find((f) => f.espessura === 2 * PX && doFio(f) === '17,17,17' && f.y < titulo.y && f.y > titulo.y - 12)!;
    expect(fioDoTitulo, 'o fio preto de 2 px embaixo do título').toBeDefined();
    for (const c of ['Militar', 'Matrícula', 'Total', 'Dias e turnos']) {
      const t = texto(registro, c);
      expect([t.tamanho, rgb255(t.cor).join(',')]).toEqual([10 * PX, '119,119,119']);
    }
    const cabecalho = texto(registro, 'Total');
    expect(fios.some((f) => f.espessura === 1 * PX && doFio(f) === '17,17,17' && f.y < cabecalho.y && f.y > cabecalho.y - 12)).toBe(true);
  });

  it('o militar fica alinhado à direita: o nome de cada um termina no mesmo x, o posto vem antes dele e a coluna tem a largura do nome mais longo', async () => {
    const { registro } = await renderizar([resumo([militar('BARRETO', 1), militar('LIMA', 2), militar('LUIZ FERNANDO', 3, [{ dia: 5, turno: '1º' }], '2º Sgt')])]);
    const fins = ['BARRETO', 'LIMA', 'LUIZ FERNANDO'].map((n) => texto(registro, n).x + texto(registro, n).largura);
    expect(Math.max(...fins) - Math.min(...fins)).toBeLessThan(0.01);
    // o posto e o nome mais longos encostam na esquerda da coluna (6 px da margem): não sobra espaço
    expect(texto(registro, '2º SGT').x).toBeCloseTo(ESQUERDA + 6 * PX, 1);
    // o posto vem antes do nome, na mesma linha, com um espaço
    const posto = texto(registro, '3º SGT');
    const barreto = texto(registro, 'BARRETO');
    expect(posto.x + posto.largura).toBeLessThan(barreto.x);
    expect(posto.y).toBeCloseTo(barreto.y, 5);
    expect(rgb255(posto.cor)).toEqual([51, 51, 51]);
    // a matrícula começa 8 px depois da coluna do militar
    expect(texto(registro, '102001-1').x - fins[0]!).toBeCloseTo(8 * PX, 1);
  });

  it('o total é o número de serviços, em negrito de 12 px, centralizado na coluna de 24 px sob o título "Total"', async () => {
    const { registro } = await renderizar([resumo([militar('BARRETO', 1, muitos(7)), militar('LIMA', 2, muitos(3))])]);
    const total = texto(registro, 'Total');
    const centro = (t: TextoNaFolha) => t.x + t.largura / 2;
    const sete = texto(registro, '7');
    const tres = texto(registro, '3');
    expect([sete.tamanho, tres.tamanho]).toEqual([12 * PX, 12 * PX]);
    expect(centro(sete)).toBeCloseTo(centro(total), 1);
    expect(centro(tres)).toBeCloseTo(centro(total), 1);
  });

  it('cada serviço é uma etiqueta "02 1º turno": o dia com dois algarismos e em negrito, o turno ao lado em cinza; a primeira começa na coluna "Dias e turnos"', async () => {
    const { registro } = await renderizar([resumo([militar('BARRETO', 1, [{ dia: 2, turno: '1º' }, { dia: 14, turno: '2º' }])])]);
    const coluna = texto(registro, 'Dias e turnos');
    const dia = texto(registro, '02');
    const turno = texto(registro, '1º turno');
    // o dia sai com dois algarismos: nenhuma etiqueta diz "2" (o "2" da coluna Total, mais à esquerda, é o total)
    expect(registro.filter((t) => t.texto === '2' && t.x >= coluna.x)).toEqual([]);
    // o contorno de 1 px e os 6 px de folga: o texto da etiqueta fica 7 px depois da coluna
    expect(dia.x - coluna.x).toBeCloseTo(7 * PX, 1);
    expect(turno.x).toBeGreaterThan(dia.x + dia.largura);
    expect(turno.y).toBeCloseTo(dia.y, 5);
    expect([dia.tamanho, turno.tamanho]).toEqual([11 * PX, 11 * PX]);
    expect([rgb255(dia.cor).join(','), rgb255(turno.cor).join(',')]).toEqual(['17,17,17', '68,68,68']);
    // a segunda etiqueta, 5 px depois da primeira (do contorno de uma ao contorno da outra)
    const dia2 = texto(registro, '14');
    expect(texto(registro, '2º turno').x).toBeGreaterThan(dia2.x);
    expect(dia2.x - 7 * PX - (turno.x + turno.largura + 7 * PX)).toBeCloseTo(5 * PX, 1);
  });

  it('o militar com 25 serviços quebra as etiquetas em linhas dentro da coluna, e a linha dele é mais alta pela conta das linhas de etiquetas', async () => {
    const { registro, fios } = await renderizar([resumo([militar('BARRETO', 1), militar('PINTO', 2, muitos(25)), militar('LIMA', 3)])]);
    const turnos = registro.filter((t) => /^[12]º turno$/.test(t.texto));
    expect(turnos).toHaveLength(27);
    // nenhuma etiqueta passa da coluna: o texto termina 7 px antes do contorno, que termina 6 px antes da margem
    for (const t of turnos) expect(t.x + t.largura, t.texto).toBeLessThanOrEqual(DIREITA - 13 * PX + 0.01);
    const linhasDeEtiquetas = new Set(registro.filter((t) => /^\d\d$/.test(t.texto) && t.x > texto(registro, 'Dias e turnos').x - 0.01).map((t) => t.y.toFixed(2)));
    // o BARRETO e o LIMA têm uma linha; o PINTO, mais de uma
    const nLinhas = linhasDeEtiquetas.size - 2;
    expect(nLinhas).toBeGreaterThanOrEqual(2);
    // a altura da linha: 7 px + as linhas de etiquetas (17 px cada, 4 px entre elas) + 7 px + o fio de 1 px
    const fim = fios.filter((f) => doFio(f) === '218,218,218').sort((a, b) => b.y - a.y);
    const cabecalho = fios.find((f) => f.espessura === 1 * PX && doFio(f) === '17,17,17' && f.y < texto(registro, 'Total').y)!;
    const alturas = [cabecalho.y - fim[0]!.y, fim[0]!.y - fim[1]!.y, fim[1]!.y - fim[2]!.y];
    expect(alturas[0]).toBeCloseTo((7 + 17 + 7 + 1) * PX, 1);
    expect(alturas[1]).toBeCloseTo((7 + nLinhas * 17 + (nLinhas - 1) * 4 + 7 + 1) * PX, 1);
    expect(alturas[2]).toBeCloseTo(alturas[0]!, 1);
  });

  it('Review Focus 3: o nome muito longo cresce a coluna até 45% da folha; passando disso, é cortado com "…" e o posto fica inteiro', async () => {
    const comprido = 'ALBUQUERQUE CAVALCANTI DE MENDONCA FILHO NETO JUNIOR SEGUNDO';
    const { registro } = await renderizar([resumo([militar(comprido, 1), militar('LIMA', 2)])]);
    const nome = registro.find((t) => t.texto.startsWith('ALBUQUERQUE'))!;
    expect(nome.texto.endsWith('…')).toBe(true);
    expect(nome.texto.length).toBeLessThan(comprido.length);
    // o nome cortado deixa, no máximo, a folga de uma letra: o posto fica inteiro e encostado na esquerda da coluna
    const posto = texto(registro, '3º SGT');
    expect(posto.x - (ESQUERDA + 6 * PX)).toBeGreaterThanOrEqual(-0.01);
    expect(posto.x - (ESQUERDA + 6 * PX)).toBeLessThan(8);
    // a coluna: da margem de 6 px até o fim do nome; no máximo 45% da largura da folha
    expect(nome.x + nome.largura - (ESQUERDA + 6 * PX)).toBeLessThanOrEqual(0.45 * LARGURA + 0.01);
    expect(nome.x + nome.largura - (ESQUERDA + 6 * PX)).toBeGreaterThan(0.45 * LARGURA - 8);
    // o outro nome termina no mesmo x e a matrícula fica depois, sem encostar
    const lima = texto(registro, 'LIMA');
    expect(lima.x + lima.largura).toBeCloseTo(nome.x + nome.largura, 1);
    expect(texto(registro, '102001-1').x).toBeGreaterThan(nome.x + nome.largura);
  });

  it('um nome que cabe nos 45% não é cortado, e a coluna é só do tamanho dele', async () => {
    const { registro } = await renderizar([resumo([militar('LUIZ FERNANDO DE ALBUQUERQUE', 1, [{ dia: 5, turno: '1º' }], '2º Sgt')])]);
    const nome = registro.find((t) => t.texto.startsWith('LUIZ'))!;
    expect(nome.texto).toBe('LUIZ FERNANDO DE ALBUQUERQUE');
    expect(nome.x + nome.largura - (ESQUERDA + 6 * PX)).toBeLessThan(0.45 * LARGURA);
  });

  it('Review Focus 4: sem nenhum militar escalado não há resumo nem título, e a assinatura vem logo depois da tabela, onde estaria sem o bloco', async () => {
    const sem = await renderizar([tabela(3)]);
    const vazio = await renderizar([tabela(3), resumo([])]);
    expect(vazio.registro.map((t) => t.texto)).not.toContain('Resumo por militar');
    expect(vazio.registro).toEqual(sem.registro);
    expect(vazio.fios).toEqual(sem.fios);
    expect(vazio.doc.getPageCount()).toBe(sem.doc.getPageCount());
  });

  it('o fundo cinza de uma linha sim, outra não, como no mockup: a 2ª e a 4ª de cada folha, de ponta a ponta da folha', async () => {
    const { fundos, fios, registro } = await renderizar([resumo([militar('A', 1), militar('B', 2), militar('C', 3), militar('D', 4)])]);
    const pares = fundos.filter((f) => rgb255(f.cor).join(',') === '245,245,246').sort((a, b) => b.y - a.y);
    expect(pares).toHaveLength(2);
    for (const f of pares) expect([f.x, f.largura]).toEqual([ESQUERDA, LARGURA]);
    const fim = fiosDasLinhas(fios, 0);
    // o fundo vai do fio de uma linha ao fio da outra: cobre a 2ª (entre o 1º e o 2º fio) e a 4ª (entre o 3º e o 4º)
    expect(pares[0]!.y + pares[0]!.altura).toBeCloseTo(fim[0]!.y - 0.5 * PX, 1);
    expect(pares[0]!.y).toBeCloseTo(fim[1]!.y - 0.5 * PX, 1);
    expect(pares[1]!.y + pares[1]!.altura).toBeCloseTo(fim[2]!.y - 0.5 * PX, 1);
    expect(texto(registro, 'B').y).toBeLessThan(pares[0]!.y + pares[0]!.altura);
    expect(texto(registro, 'A').y).toBeGreaterThan(pares[0]!.y + pares[0]!.altura);
  });

  it('o fio entre as linhas é cinza #DADADA de 1 px, de ponta a ponta', async () => {
    const { fios } = await renderizar([resumo([militar('A', 1), militar('B', 2)])]);
    const linhas = fiosDasLinhas(fios, 0);
    expect(linhas).toHaveLength(2);
    for (const f of linhas) expect([f.x1, f.x2, f.espessura]).toEqual([ESQUERDA, DIREITA, 1 * PX]);
  });

  it('a prévia leva o resumo com o carimbo e a marca d\'água em toda folha', async () => {
    const { registro, doc } = await renderizar([tabela(2), resumo([militar('BARRETO', 1), militar('LIMA', 2)])], { previa: true });
    expect(registro.map((t) => t.texto)).toEqual(expect.arrayContaining(['Resumo por militar', '2 militares, por antiguidade', 'Prévia', 'BARRETO']));
    for (let p = 0; p < doc.getPageCount(); p++) expect(textosDaPagina(registro, p)).toContain('PRÉVIA');
  });

  describe('a paginação (Review Focus 5)', () => {
    /** n militares, M01…, cada um com 1 a 4 serviços (e a cada 5º, 12, que passam de uma linha de etiquetas). */
    const grupo = (n: number) => Array.from({ length: n }, (_, k) => militar(`M${String(k + 1).padStart(2, '0')}`, k + 1, muitos(k % 5 === 4 ? 12 : (k % 4) + 1)));

    /** Confere uma folha desenhada: nada passa do pé, a linha não se parte, o título e o cabeçalho não ficam sozinhos e a assinatura vem depois da última linha. Devolve se a assinatura foi para folha nova. */
    function conferir(r: Awaited<ReturnType<typeof renderizar>>, quem: LinhaDoResumo[], rotulo: string): boolean {
      const { registro, fios, doc } = r;
      for (const t of doCorpo(registro)) expect(t.y, `${rotulo}: "${t.texto}" passou do pé`).toBeGreaterThanOrEqual(50 - 0.01);
      const nomes = new Map(quem.map((l) => [l.nome, l.servicos.length]));
      const colunaDosDias = registro.find((t) => t.texto === 'Dias e turnos')!.x;
      let vistos = 0;
      for (let p = 0; p < doc.getPageCount(); p++) {
        const naFolha = registro.filter((t) => t.pagina === p);
        const tituloDoResumo = naFolha.filter((t) => t.texto === 'Resumo por militar');
        const dosNomes = naFolha.filter((t) => nomes.has(t.texto)).sort((a, b) => b.y - a.y);
        // o título e o cabeçalho não ficam sozinhos no pé: se a folha tem o título, tem ao menos uma linha de militar
        if (tituloDoResumo.length) expect(dosNomes.length, `${rotulo}: o título ficou sozinho na folha ${p}`).toBeGreaterThan(0);
        if (!dosNomes.length) continue;
        // a continuação: a segunda folha em diante diz "· continuação" na altura do título, e repete o cabeçalho das colunas
        if (vistos > 0) {
          expect(naFolha.some((t) => t.texto === '· continuação' && Math.abs(t.y - tituloDoResumo[0]!.y) < 0.01), `${rotulo}: a folha ${p} sem a continuação`).toBe(true);
          expect(naFolha.map((t) => t.texto)).toContain('Dias e turnos');
        } else expect(naFolha.some((t) => /militar(es)?, por antiguidade$/.test(t.texto)), `${rotulo}: o título com a quantidade na primeira folha do resumo (folha ${p})`).toBe(true);
        vistos += dosNomes.length;
        // as linhas: cada militar tem o fio dele na folha, e as etiquetas dentro da caixa dele, tantas quanto o total
        const fim = fiosDasLinhas(fios, p);
        expect(fim.length, `${rotulo}: fios e militares da folha ${p}`).toBe(dosNomes.length);
        const cabecalho = fios.find((f) => f.pagina === p && f.espessura === 1 * 0.75 && doFio(f) === '17,17,17' && f.y < naFolha.find((t) => t.texto === 'Dias e turnos')!.y)!;
        dosNomes.forEach((nome, i) => {
          const topo = i === 0 ? cabecalho.y : fim[i - 1]!.y;
          const dias = naFolha.filter((t) => /^\d\d$/.test(t.texto) && t.x > colunaDosDias - 0.01 && t.y < topo && t.y > fim[i]!.y);
          expect(dias.length, `${rotulo}: as etiquetas de ${nome.texto} na folha ${p}`).toBe(nomes.get(nome.texto));
          expect(nome.y, rotulo).toBeLessThan(topo);
          expect(nome.y, rotulo).toBeGreaterThan(fim[i]!.y);
        });
      }
      expect(vistos, `${rotulo}: todos os militares desenhados, uma vez cada`).toBe(quem.length);
      // a assinatura depois da última linha: na mesma folha, abaixo do último fio, ou numa folha seguinte
      const ultimo = registro.filter((t) => nomes.has(t.texto)).reduce((a, b) => (a.pagina > b.pagina || (a.pagina === b.pagina && a.y < b.y) ? a : b));
      const cargo = registro.find((t) => t.texto === 'Comandante da 1ª SB')!;
      const fimDaUltima = fiosDasLinhas(fios, ultimo.pagina).at(-1)!;
      expect(cargo.pagina > ultimo.pagina || (cargo.pagina === ultimo.pagina && cargo.y < fimDaUltima.y), `${rotulo}: a assinatura depois do resumo`).toBe(true);
      expect(cargo.y, `${rotulo}: a assinatura passou do pé`).toBeGreaterThanOrEqual(50 - 0.01);
      return cargo.pagina > ultimo.pagina;
    }

    it('de 1 a 70 militares: nada passa do pé, nenhuma linha se parte, o título não fica sozinho, a continuação aparece e a assinatura vem depois, indo para a folha seguinte quando não cabe', async () => {
      let foiParaAFolhaSeguinte = false;
      let ficouNaMesma = false;
      let folhas = 0;
      for (let n = 1; n <= 70; n++) {
        const quem = grupo(n);
        const r = await renderizar([resumo(quem)]);
        const moveu = conferir(r, quem, `${n} militares`);
        foiParaAFolhaSeguinte ||= moveu;
        ficouNaMesma ||= !moveu;
        folhas = Math.max(folhas, r.doc.getPageCount());
      }
      expect(folhas).toBeGreaterThanOrEqual(3);
      expect(foiParaAFolhaSeguinte, 'algum tamanho obriga a assinatura a ir para a folha seguinte').toBe(true);
      expect(ficouNaMesma).toBe(true);
    }, 120_000);

    it('depois de uma tabela de qualquer tamanho: o título do resumo vai com a primeira linha, nunca sozinho no pé, e abre folha nova (sem o título de continuação) quando a primeira linha não cabe', async () => {
      for (let k = 1; k <= 16; k++) {
        const quem = grupo(4);
        const r = await renderizar([tabela(k), resumo(quem)]);
        conferir(r, quem, `${k} dias na tabela`);
        const titulo = texto(r.registro, 'Resumo por militar');
        const primeiro = texto(r.registro, 'M01');
        expect(titulo.pagina, `${k} dias na tabela: o título e a primeira linha na mesma folha`).toBe(primeiro.pagina);
        // o resumo que abre a folha tem o título "normal" (a quantidade), e não o de continuação
        expect(r.registro.some((t) => t.texto === '4 militares, por antiguidade' && t.pagina === titulo.pagina)).toBe(true);
      }
    }, 120_000);
  });
});

// 6.233: as seções e a nota do relatório da enquete, o rótulo do cabeçalho no lugar de "Publicada"
describe('a seção e a nota do relatório', () => {
  const colunas = [{ titulo: '#', peso: 1, direita: true }, { titulo: 'Militar', peso: 4, negrito: true }];
  const tabela = (n: number, titulo = 'Destaque operacional'): TabelaDaParte => ({ titulo, detalhe: 'votaram 3 de 6', colunas, linhas: Array.from({ length: n }, (_, i) => [String(i + 1), `MIL${titulo.length}X${i}`]), vazio: 'Ninguém para escolher nesta categoria' });
  async function relatorio(blocos: BlocoDaFolha[], estado: { previa: false; em: string; rotulo?: string } = { previa: false, em: '16/12/2026 às 14:05', rotulo: 'Relatório parcial' }) {
    const registro: TextoNaFolha[] = [];
    const pdf = await desenharFolhas({ cabecalho: { linhaDaUnidade: '1ª SB / 2º GB', estado }, titulo: 'Relatório · Destaques', subtitulo: 'Votação · 4 de 7 votaram', blocos, assinatura: null, rodape: RODAPE }, { registro });
    return { registro, doc: await PDFDocument.load(pdf) };
  }
  const textos = (r: TextoNaFolha[], p?: number) => r.filter((t) => p === undefined || t.pagina === p).map((t) => t.texto);

  // 6.278: a tabela dos motoristas do dia começa sempre numa folha nova
  it('com folhaNova, a seção começa na folha seguinte mesmo quando cabia na primeira; sem ela, continua na mesma folha', async () => {
    const turno: BlocoDaFolha = { tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [guarnicao('ABT-01', [ocupada('Chefe', 'ALMEIDA')])] };
    const nova = await relatorio([turno, { tipo: 'parte', titulo: 'Motoristas do dia', folhaNova: true, tabelas: [tabela(2)] }]);
    expect(nova.doc.getPageCount()).toBe(2);
    expect(nova.registro.find((t) => t.texto === 'Motoristas do dia')!.pagina).toBe(1);
    expect(nova.registro.find((t) => t.texto === 'Turno A')!.pagina).toBe(0);
    const junto = await relatorio([turno, { tipo: 'parte', titulo: 'Motoristas do dia', tabelas: [tabela(2)] }]);
    expect(junto.doc.getPageCount()).toBe(1);
  });

  it('com folhaNova e a folha ainda vazia, não sai folha em branco a mais', async () => {
    const { doc, registro } = await relatorio([{ tipo: 'parte', titulo: 'Motoristas do dia', folhaNova: true, tabelas: [tabela(2)] }]);
    expect(doc.getPageCount()).toBe(1);
    expect(registro.find((t) => t.texto === 'Motoristas do dia')!.pagina).toBe(0);
  });

  it('a tabela de folhaNova que não cabe numa folha continua na seguinte, com "· continuação"', async () => {
    const { doc, registro } = await relatorio([{ tipo: 'parte', titulo: 'Motoristas do dia', folhaNova: true, tabelas: [tabela(120)] }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(registro.some((t) => t.texto === '· continuação')).toBe(true);
  });

  it('o cabeçalho diz o rótulo e o texto como está, e não "Publicada em"', async () => {
    const { registro } = await relatorio([{ tipo: 'parte', titulo: 'Ranking total', tabelas: [tabela(2)] }]);
    expect(textos(registro)).toEqual(expect.arrayContaining(['Relatório parcial', '16/12/2026 às 14:05']));
    expect(textos(registro)).not.toContain('Publicada');
  });

  it('a nota leva o título e o texto, no âmbar da prévia ou no cinza', async () => {
    const { registro } = await relatorio([{ tipo: 'nota', titulo: 'Relatório parcial: a votação ainda está aberta.', texto: 'Números de agora.', tom: 'pendencia' }, { tipo: 'nota', titulo: 'Resultado final', texto: 'Acabou.', tom: 'neutro' }]);
    expect(textos(registro)).toEqual(expect.arrayContaining(['Relatório parcial: a votação ainda está aberta.', 'Números de agora.', 'Resultado final', 'Acabou.']));
  });

  it('a tabela sem linhas diz o `vazio` no lugar do cabeçalho e das linhas', async () => {
    const { registro } = await relatorio([{ tipo: 'parte', titulo: 'Ranking total', tabelas: [tabela(0)] }]);
    expect(textos(registro)).toContain('Ninguém para escolher nesta categoria');
    expect(textos(registro)).not.toContain('Militar');
  });

  it('a seção grande passa de uma folha sem partir linha: repete o título "· continuação", o título da tabela e o cabeçalho das colunas', async () => {
    const { registro, doc } = await relatorio([{ tipo: 'parte', titulo: 'Ranking total', quantos: '4 de 7 votaram', tabelas: [tabela(120), tabela(3, 'Destaque administrativo')] }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    for (let p = 1; p < doc.getPageCount(); p++) {
      const da = textos(registro, p);
      expect(da, `folha ${p}`).toEqual(expect.arrayContaining(['Ranking total', '· continuação', 'Militar']));
    }
    // cada linha foi desenhada uma vez só
    for (let i = 0; i < 120; i++) expect(registro.filter((t) => t.texto === `MIL${'Destaque operacional'.length}X${i}`)).toHaveLength(1);
  });

  it('o título da tabela não fica sozinho no pé da folha: vai com o cabeçalho e a primeira linha', async () => {
    for (let n = 30; n <= 60; n++) {
      const { registro } = await relatorio([{ tipo: 'parte', titulo: 'Ranking total', tabelas: [tabela(n), tabela(2, 'Destaque administrativo')] }]);
      const titulo = registro.find((t) => t.texto === 'Destaque administrativo');
      const primeira = registro.find((t) => t.texto === `MIL${'Destaque administrativo'.length}X0`);
      expect(titulo, `${n} linhas`).toBeDefined();
      expect(titulo!.pagina, `${n} linhas: o título e a primeira linha na mesma folha`).toBe(primeira!.pagina);
    }
  }, 120_000);

  it('o texto da célula longa quebra na coluna e a linha cresce, sem cortar', async () => {
    const longo = 'Soldado com um nome muito comprido que não cabe numa linha só da coluna do militar nem de longe, e que segue pela linha de baixo sem perder nenhuma palavra no caminho até o fim';
    const { registro } = await relatorio([{ tipo: 'parte', titulo: 'Ranking total', tabelas: [{ colunas, linhas: [['1', longo]] }] }]);
    const partes = registro.filter((t) => longo.includes(t.texto) && t.texto.length > 10);
    expect(partes.length).toBeGreaterThanOrEqual(2);
    expect(partes.map((t) => t.texto).join(' ')).toBe(longo);
  });
});

// 6.269: a coluna Guarnição entre o Turno e a Função na tabela do mês. Nomes fictícios.
describe('a coluna Guarnição da tabela do mês (6.269)', () => {
  const PAD = 8 * 0.75;
  const TURNO = '1º turno · 7h às 19h';
  const diaCom = (linhas: ReturnType<typeof linha>[], extra: Partial<DiaNaFolha> = {}): DiaNaFolha => ({ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: TURNO, linhas }], ...extra });
  const duas = () => [
    linha('Chefe', 'SILVA', 'Incêndio'),
    linha('Adjunto', 'LIMA', 'Apoio Aquartelado'),
    linha('Despachante', 'COSTA', 'Apoio Aquartelado'),
  ];
  const tabela = (dias: DiaNaFolha[], comGuarnicao?: boolean): BlocoDaFolha => ({ tipo: 'tabela-do-mes', dias, ...(comGuarnicao === undefined ? {} : { comGuarnicao }) });
  const xDaColuna = (registro: TextoNaFolha[], titulo: string) => registro.find((t) => t.texto === titulo)!.x - PAD;

  it('com comGuarnicao, o cabeçalho tem Guarnição entre Turno e Função', async () => {
    const { registro } = await desenhar([tabela([diaCom(duas())], true)]);
    const y = registro.find((t) => t.texto === 'Guarnição')!.y;
    const cabecalho = registro.filter((t) => t.pagina === 0 && Math.abs(t.y - y) < 0.5).sort((a, b) => a.x - b.x).map((t) => t.texto);
    expect(cabecalho).toEqual(['Dia', 'Turno', 'Guarnição', 'Função', 'Grad.', 'Nome', 'Matrícula']);
  });

  it('sem comGuarnicao, o cabeçalho e as posições x são as de hoje', async () => {
    const linhas = [linha('Chefe', 'SILVA'), linha('Motorista', 'LIMA')];
    const omitido = await desenhar([tabela([diaCom(linhas)])]);
    const falso = await desenhar([tabela([diaCom(linhas)], false)]);
    expect(falso.registro).toEqual(omitido.registro);
    expect(falso.fios).toEqual(omitido.fios);
    const y = omitido.registro.find((t) => t.texto === 'Função')!.y;
    expect(omitido.registro.filter((t) => Math.abs(t.y - y) < 0.5 && t.pagina === 0).sort((a, b) => a.x - b.x).map((t) => t.texto)).toEqual(['Dia', 'Turno', 'Função', 'Grad.', 'Nome', 'Matrícula']);
    // as larguras de hoje: Dia 74 px, Turno 150 px; a Função começa depois delas
    expect(xDaColuna(omitido.registro, 'Função')).toBeCloseTo(40 + (74 + 150) * 0.75, 3);
  });

  it('o nome da guarnição sai uma vez e quebra pelas linhas do grupo', async () => {
    const { registro } = await desenhar([tabela([diaCom(duas())], true)]);
    expect(registro.some((t) => t.texto === 'Apoio Aquartelado')).toBe(false);
    const apoio = registro.filter((t) => t.texto === 'Apoio');
    const aquart = registro.filter((t) => t.texto === 'Aquartelado');
    expect(apoio).toHaveLength(1);
    expect(aquart).toHaveLength(1);
    expect(aquart[0]!.y).toBeLessThan(apoio[0]!.y);
    const x = xDaColuna(registro, 'Guarnição') + PAD;
    expect(apoio[0]!.x).toBeCloseTo(x, 3);
    expect(aquart[0]!.x).toBeCloseTo(x, 3);
    // 'Apoio' na linha do Adjunto, 'Aquartelado' na do Despachante
    expect(Math.abs(apoio[0]!.y - registro.find((t) => t.texto === 'Adjunto')!.y)).toBeLessThan(0.5);
    expect(Math.abs(aquart[0]!.y - registro.find((t) => t.texto === 'Despachante')!.y)).toBeLessThan(0.5);
    expect(registro.filter((t) => t.texto === 'Incêndio')).toHaveLength(1);
  });

  it('a guarnição de uma linha com nome de duas palavras ganha a linha em branco, e o fio vem depois dela', async () => {
    const { registro, fios } = await desenhar([tabela([diaCom([linha('Adjunto', 'LIMA', 'Apoio Aquartelado'), linha('Chefe', 'SILVA', 'Incêndio')])], true)]);
    const adjunto = registro.find((t) => t.texto === 'Adjunto')!;
    const aquart = registro.find((t) => t.texto === 'Aquartelado')!;
    const incendio = registro.find((t) => t.texto === 'Incêndio')!;
    expect(aquart.y).toBeLessThan(adjunto.y);
    expect(incendio.y).toBeLessThan(aquart.y);
    // a linha em branco não leva traço nem fio dentro do grupo: só um fio entre as guarnições, abaixo de 'Aquartelado' e acima de 'Incêndio'
    const xGuarnicao = xDaColuna(registro, 'Guarnição');
    const entre = fios.filter((f) => f.y < aquart.y && f.y > incendio.y && f.x2 > xGuarnicao);
    expect(entre).toHaveLength(1);
    expect(entre[0]!.x1).toBeCloseTo(xGuarnicao, 3);
    expect(registro.filter((t) => t.texto === '—')).toHaveLength(0);
    // as colunas de nome e matrícula só têm uma linha para o grupo
    expect(registro.filter((t) => t.texto === '102300-0')).toHaveLength(2);
  });

  it('o fio entre guarnições começa na coluna Guarnição; entre linhas da mesma, na Função; entre turnos, no Turno', async () => {
    const dia = diaCom([], { turnos: [
      { turno: '1º turno · 7h às 19h', linhas: [linha('Chefe', 'SILVA', 'Incêndio'), linha('Auxiliar', 'REIS', 'Incêndio'), linha('Adjunto', 'LIMA', 'Apoio')] },
      { turno: '2º turno · 19h às 7h', linhas: [linha('Chefe', 'ROCHA', 'Incêndio')] },
    ] });
    const { registro, fios } = await desenhar([tabela([dia], true)]);
    const x = (t: string) => xDaColuna(registro, t);
    const yDe = (n: string) => registro.find((t) => t.texto === n)!.y;
    const fioEntre = (acima: string, abaixo: string) => fios.filter((f) => f.y < yDe(acima) && f.y > yDe(abaixo) && f.x1 > 0 && f.x1 < 300);
    const mesma = fioEntre('SILVA', 'REIS');
    expect(mesma).toHaveLength(1);
    expect(mesma[0]!.x1).toBeCloseTo(x('Função'), 3);
    const guarnicoes = fioEntre('REIS', 'LIMA');
    expect(guarnicoes).toHaveLength(1);
    expect(guarnicoes[0]!.x1).toBeCloseTo(x('Guarnição'), 3);
    expect(guarnicoes[0]!.espessura).toBeCloseTo(0.75, 3);
    const turnos = fioEntre('LIMA', 'ROCHA');
    expect(turnos).toHaveLength(1);
    expect(turnos[0]!.x1).toBeCloseTo(x('Turno'), 3);
    expect(turnos[0]!.espessura).toBeCloseTo(1.5 * 0.75, 3);
  });

  it('o sem posto é o último grupo, com "Sem posto" na coluna Guarnição e a função vazia', async () => {
    const { registro } = await desenhar([tabela([diaCom([linha('Chefe', 'SILVA', 'Incêndio'), linha('Auxiliar', 'REIS', 'Apoio'), linha('', 'PAIVA', 'Sem posto')])], true)]);
    const sem = registro.filter((t) => t.texto === 'Sem' || t.texto === 'Sem posto' || t.texto === 'posto');
    expect(sem.length).toBeGreaterThan(0);
    const paiva = registro.find((t) => t.texto === 'PAIVA')!;
    expect(sem.some((t) => Math.abs(t.y - paiva.y) < 0.5)).toBe(true);
    expect(registro.filter((t) => t.texto === '')).toHaveLength(0);
  });

  it('sem a coluna, quem está sem posto leva "Sem posto" na Função, como sempre levou', async () => {
    const { registro } = await desenhar([tabela([diaCom([linha('Chefe', 'SILVA'), linha('', 'PAIVA', 'Sem posto')])])]);
    const paiva = registro.find((t) => t.texto === 'PAIVA')!;
    const rotulo = registro.find((t) => t.texto === 'Sem posto')!;
    expect(Math.abs(rotulo.y - paiva.y)).toBeLessThan(0.5);
    expect(rotulo.x).toBeCloseTo(xDaColuna(registro, 'Função') + PAD, 3);
  });

  it('a função não é cortada: a de 40 letras quebra e nada sai com "…"', async () => {
    const funcao = 'Coordenadoradeoperacoesespeciaisdobatalhao';
    const { registro } = await desenhar([tabela([diaCom([linha(funcao, 'SILVA', 'Incêndio'), linha('Chefe', 'LIMA', 'Apoio')])], true)]);
    expect(registro.some((t) => t.texto.includes('…'))).toBe(false);
    const x = xDaColuna(registro, 'Função') + PAD;
    const partes = registro.filter((t) => Math.abs(t.x - x) < 0.01 && funcao.includes(t.texto));
    expect(partes.length).toBeGreaterThanOrEqual(2);
    expect(partes.map((t) => t.texto).join('')).toBe(funcao);
    // a linha que quebra empurra a seguinte para baixo, sem sobrepor
    const nomeSilva = registro.find((t) => t.texto === 'SILVA')!;
    const nomeLima = registro.find((t) => t.texto === 'LIMA')!;
    expect(nomeSilva.y - nomeLima.y).toBeGreaterThan(15 * 0.75 + 6 * 0.75);
  });

  it('o dia que se parte entre folhas, no meio de uma guarnição, repete o nome dela na continuação', async () => {
    const grande = Array.from({ length: 70 }, (_, i) => linha('Chefe', `G${String(i).padStart(2, '0')}`, 'Incêndio'));
    const { registro, doc } = await desenhar([tabela([diaCom(grande), diaCom([linha('Chefe', 'ULTIMO', 'Apoio'), linha('Auxiliar', 'OUTRO', 'Incêndio')], { dia: 2 })], true)]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    const incendio = registro.filter((t) => t.texto === 'Incêndio' && t.x > 40 && t.y < 700);
    const paginas = new Set(incendio.map((t) => t.pagina));
    expect(paginas.has(0) && paginas.has(1)).toBe(true);
    // na folha nova, o nome fica na primeira linha da tabela
    const primeira = registro.filter((t) => t.pagina === 1 && /^G\d\d$/.test(t.texto)).sort((a, b) => b.y - a.y)[0]!;
    expect(incendio.some((t) => t.pagina === 1 && Math.abs(t.y - primeira.y) < 0.5)).toBe(true);
  });

  it('a faixa sem nenhuma linha (a vazia única) tem a célula Guarnição vazia, sem quebrar o desenho', async () => {
    const { registro } = await desenhar([tabela([diaCom([linha('', '', ''), ], {}), diaCom([linha('Chefe', 'SILVA', 'Incêndio'), linha('Chefe', 'LIMA', 'Apoio')], { dia: 2 })], true)]);
    expect(registro.filter((t) => t.texto === '—').length).toBeGreaterThan(0);
    expect(registro.every((t) => t.texto.trim() !== '' || t.texto === '')).toBe(true);
  });

  it('40 dias com duas guarnições por turno: nenhum texto abaixo do chão da folha, e nenhum dia partido', async () => {
    const dia = (i: number): DiaNaFolha => ({
      dia: (i % 31) + 1, semana: 'terça', feriado: null, cinza: false,
      turnos: [1, 2].map((k) => ({ turno: `${k}º turno · 7h às 19h`, linhas: [linha('Chefe', `D${i}T${k}A`, 'Incêndio'), linha('Socorrista', `D${i}T${k}B`, 'Incêndio'), linha('Adjunto', `D${i}T${k}C`, 'Apoio Aquartelado')] })),
    });
    const { registro, doc } = await desenhar([tabela(Array.from({ length: 40 }, (_, i) => dia(i)), true)]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    for (const t of registro.filter((x) => /^D\d+T\d[ABC]$/.test(x.texto))) expect(t.y, t.texto).toBeGreaterThanOrEqual(50);
    for (let i = 0; i < 40; i++) expect(new Set(registro.filter((t) => t.texto.startsWith(`D${i}T`)).map((t) => t.pagina)).size, `o dia ${i} ficou partido`).toBe(1);
  });
});

// 6.285: a coluna Serviço, depois da Matrícula, na tabela do mês (o campo da escala liga e desliga). Nomes fictícios.
describe('a coluna Serviço da tabela do mês (6.285)', () => {
  const PX = 0.75;
  const PAD = 8 * PX;
  const DIREITA = 595.28 - 40;
  const TURNO = '1º turno · 7h às 19h';
  const diaCom = (linhas: ReturnType<typeof linha>[]): DiaNaFolha => ({ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: TURNO, linhas }] });
  const tabela = (dias: DiaNaFolha[], extra: { comGuarnicao?: boolean; comServico?: boolean } = {}): BlocoDaFolha => ({ tipo: 'tabela-do-mes', dias, ...extra });
  const cabecalho = (registro: TextoNaFolha[]) => {
    const y = registro.find((t) => t.texto === 'Matrícula')!.y;
    return registro.filter((t) => t.pagina === 0 && Math.abs(t.y - y) < 0.5).sort((a, b) => a.x - b.x);
  };
  const dupla = () => [linha('Chefe', 'SOUZA', '', 'JES'), linha('Motorista', 'LIMA', '', 'Pronto')];

  it('com comServico, o cabeçalho termina em Matrícula e Serviço, e o serviço de cada linha vem depois da matrícula dela', async () => {
    const { registro } = await desenhar([tabela([diaCom(dupla())], { comServico: true })]);
    expect(cabecalho(registro).map((t) => t.texto)).toEqual(['Dia', 'Turno', 'Função', 'Grad.', 'Nome', 'Matrícula', 'Serviço']);
    const jes = registro.find((t) => t.texto === 'JES')!;
    const matriculaDele = registro.filter((t) => t.texto === '102300-0').find((t) => Math.abs(t.y - jes.y) < 0.5)!;
    expect(jes.x).toBeGreaterThan(matriculaDele.x);
    expect(registro.some((t) => t.texto === 'Pronto')).toBe(true);
  });

  it('sem comServico (omitido ou falso) o PDF sai como antes: o mesmo cabeçalho, as mesmas posições e os mesmos fios, e nenhum texto de serviço', async () => {
    const omitido = await desenhar([tabela([diaCom(dupla())])]);
    const falso = await desenhar([tabela([diaCom(dupla())], { comServico: false })]);
    expect(falso.registro).toEqual(omitido.registro);
    expect(falso.fios).toEqual(omitido.fios);
    expect(cabecalho(omitido.registro).map((t) => t.texto)).toEqual(['Dia', 'Turno', 'Função', 'Grad.', 'Nome', 'Matrícula']);
    expect(omitido.registro.some((t) => t.texto === 'JES' || t.texto === 'Serviço')).toBe(false);
    // as larguras de hoje: Dia 74 px, Turno 150 px, Função 92 px e Grad. 64 px
    expect(omitido.registro.find((t) => t.texto === 'Grad.')!.x - PAD).toBeCloseTo(40 + (74 + 150 + 92) * PX, 3);
  });

  it('a vaga vazia leva traço no Serviço', async () => {
    const { registro } = await desenhar([tabela([diaCom([linha('Chefe', 'SOUZA', '', 'JES'), linha('Motorista', '', '', '')])], { comServico: true })]);
    const xDoServico = registro.find((t) => t.texto === 'Serviço')!.x;
    const tracos = registro.filter((t) => t.texto === '—' && Math.abs(t.x - xDoServico) < 0.5);
    expect(tracos).toHaveLength(1);
    expect(tracos[0]!.y).toBeLessThan(registro.find((t) => t.texto === 'JES')!.y);
  });

  it('com Guarnição, Função e Serviço no máximo, o Nome fica com 90 px no mínimo, nada passa da margem e nada é cortado', async () => {
    const funcao = 'Auxiliar de operações de salvamento aquático e resgate em altura';
    const servico = 'Incêndio Florestal (Bioma) de Longa Duração';
    const linhas = [linha(funcao, 'SOUZA', 'Apoio Aquartelado Noturno', servico), linha('Chefe', 'LIMA', 'Incêndio Florestal', servico)];
    const { registro } = await desenhar([tabela([diaCom(linhas)], { comGuarnicao: true, comServico: true })]);
    const larguraDoNome = registro.find((t) => t.texto === 'Matrícula')!.x - registro.find((t) => t.texto === 'Nome')!.x;
    expect(larguraDoNome).toBeGreaterThanOrEqual(90 * PX - 0.001);
    for (const t of registro) expect(t.x + t.largura, t.texto).toBeLessThanOrEqual(DIREITA + 0.5);
    expect(registro.some((t) => t.texto.includes('…'))).toBe(false);
    // o serviço quebra em palavras, e nenhuma delas se perde
    const palavras = registro.filter((t) => servico.split(' ').includes(t.texto));
    expect(palavras.length).toBeGreaterThanOrEqual(servico.split(' ').length);
  });

  it('com a palavra da guarnição no máximo (140 px), o Serviço também encolhe, até o Nome ter 90 px: nada passa da margem', async () => {
    const guarnicao = 'Superintendência-de-Operações-Especiais-Costeiras';
    const servico = 'Incêndio-Florestal-Metropolitano-de-Longa-Duração';
    const funcao = 'Auxiliar de operações de salvamento aquático e resgate em altura';
    const { registro } = await desenhar([tabela([diaCom([linha(funcao, 'SOUZA', guarnicao, servico), linha('Chefe', 'LIMA', guarnicao, 'JES')])], { comGuarnicao: true, comServico: true })]);
    const nome = registro.find((t) => t.texto === 'Nome')!;
    const matricula = registro.find((t) => t.texto === 'Matrícula')!;
    expect(matricula.x - nome.x).toBeGreaterThanOrEqual(90 * PX - 0.001);
    // o Serviço tem 73 px (de 96 para a conta), e não os 96 pedidos: a coluna dele vai de Matrícula até a margem
    const servicoX = registro.find((t) => t.texto === 'Serviço')!.x;
    expect(DIREITA - (servicoX - PAD)).toBeLessThan(96 * PX);
    for (const t of registro) expect(t.x + t.largura, t.texto).toBeLessThanOrEqual(DIREITA + 0.5);
  });

  it('sem comServico, a regra dos 90 px não age: o Nome é o que sobra, como antes (o PDF sai igual ao de hoje)', async () => {
    const guarnicao = 'Superintendência-de-Operações-Especiais-Costeiras';
    const funcao = 'Auxiliar de operações de salvamento aquático e resgate em altura';
    const { registro } = await desenhar([tabela([diaCom([linha(funcao, 'SOUZA', guarnicao)])], { comGuarnicao: true })]);
    const nome = registro.find((t) => t.texto === 'Nome')!;
    const matricula = registro.find((t) => t.texto === 'Matrícula')!;
    // a Função (160 px) e a Guarnição (140 px) ficam com o que pedem: o Nome tem 315 - 300 = uns 15 px
    expect(matricula.x - nome.x).toBeLessThan(90 * PX);
  });

  it('a linha em branco do nome da guarnição não tem traço no Serviço', async () => {
    const { registro } = await desenhar([tabela([diaCom([linha('Adjunto', 'LIMA', 'Apoio Aquartelado', 'Pronto'), linha('Chefe', 'SILVA', 'Incêndio', 'JES')])], { comGuarnicao: true, comServico: true })]);
    expect(registro.filter((t) => t.texto === '—')).toHaveLength(0);
    expect(registro.filter((t) => t.texto === 'Pronto' || t.texto === 'JES')).toHaveLength(2);
  });
});

// 9.4.2: o brasão do CBMPE do cabeçalho vem do PNG de 256 px (256 × 248, a proporção do original) e é desenhado sem esticar
describe('o brasão do cabeçalho (9.4.2)', () => {
  async function brasaoDaPrimeiraPagina() {
    const { doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(1) }]);
    const conteudo = doc.getPage(0).node.Contents();
    const texto = (conteudo instanceof PDFArray ? Array.from({ length: conteudo.size() }, (_, i) => conteudo.get(i)) : [conteudo])
      .map((o) => doc.context.lookup(o as PDFRef))
      .map((s) => (s instanceof PDFRawStream ? new TextDecoder('latin1').decode(decodePDFRawStream(s).decode()) : ''))
      .join('\n');
    // o primeiro `q … /Imagem Do Q` da folha: as matrizes `a 0 0 d e f cm` compõem a escala e a posição do desenho
    const bloco = /q\s([^Q]*?)\/Image[^\s]* Do\s+Q/.exec(texto)![1]!;
    let [a, d, e, f] = [1, 1, 0, 0];
    for (const m of bloco.matchAll(/([\d.\-]+) 0 0 ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) cm/g)) {
      const [ma, md, me, mf] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
      e += me * a; f += mf * d; a *= ma; d *= md;
    }
    const imagens = [...doc.context.enumerateIndirectObjects()].flatMap(([, o]) => (o instanceof PDFRawStream && String(o.dict.get(PDFName.of('Subtype'))) === '/Image' ? [o] : []));
    return { largura: a, altura: d, x: e, y: f, imagens: imagens.map((i) => [String(i.dict.get(PDFName.of('Width'))), String(i.dict.get(PDFName.of('Height')))]) };
  }

  it('o PDF leva o PNG de 256 × 248 (e não o de 96 px de antes); o PNG com transparência leva junto a máscara dela, do mesmo tamanho', async () => {
    const { imagens } = await brasaoDaPrimeiraPagina();
    expect(imagens.length).toBeGreaterThan(0);
    expect(new Set(imagens.map((i) => i.join('×')))).toEqual(new Set(['256×248']));
  });

  it('é desenhado com 42 pt de largura, na proporção do arquivo (sem esticar) e centrado na caixa de 42 pt do cabeçalho', async () => {
    const b = await brasaoDaPrimeiraPagina();
    expect(b.largura).toBeCloseTo(42, 3);
    expect(b.altura).toBeCloseTo((42 * 248) / 256, 3);
    const { y: topo } = { y: 759.89 };
    expect(b.y).toBeCloseTo(topo + (42 - b.altura) / 2, 2);
  });
});
