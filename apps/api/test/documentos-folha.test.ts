import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { desenharFolhas, type Assinatura, type BlocoDaFolha, type DiaNaFolha, type FioNaFolha, type FundoNaFolha, type GuarnicaoNaFolha, type LinhaDaGuarnicao, type TextoNaFolha } from '../src/documentos/folha.ts';

// 6.161, Task 2: a folha A4 do documento, desenhada com o pdf-lib, sem banco. Os textos desenhados vão para um registro (página, texto, posição): é por ele que o teste lê a folha. Nomes fictícios.
const CABECALHO_PUBLICADA = { linhaDaUnidade: '1ª SB / 2º GB · Caruaru · DInter 1', estado: { previa: false as const, em: '28/11/2026' } };
const CABECALHO_PREVIA = (aviso = true) => ({ linhaDaUnidade: '1ª SB / 2º GB · Caruaru · DInter 1', estado: { previa: true as const, sigla: '1ª SB', aviso } });
const RODAPE = { geradoEm: '09/12/2026 às 14:32', por: '2º SGT FICTICIO' };
const ASSINATURA = { nome: null, posto: null, cargo: 'Comandante da 1ª SB' };

const linha = (funcao: string, nome = 'ALMEIDA') => ({ funcao, posto: 'SD', nome, matricula: '102300-0' });
const dias = (n: number, linhas = 4): DiaNaFolha[] =>
  Array.from({ length: n }, (_, i) => ({
    dia: (i % 31) + 1, semana: 'terça', feriado: i === 24 ? 'Natal' : null, cinza: i % 7 === 5,
    turnos: [{ turno: '1º turno · 7h às 19h', linhas: Array.from({ length: linhas }, (_, k) => linha(['Chefe', 'Motorista', 'Socorrista', 'Auxiliar'][k % 4]!, `NOME${i}X${k}`)) }],
  }));

async function desenhar(blocos: BlocoDaFolha[], previa = false, o: { aviso?: boolean; assinatura?: Assinatura | null } = {}) {
  const registro: TextoNaFolha[] = [];
  const fios: FioNaFolha[] = [];
  const cabecalho = previa ? CABECALHO_PREVIA(o.aviso ?? true) : CABECALHO_PUBLICADA;
  const assinatura = o.assinatura === undefined ? ASSINATURA : o.assinatura;
  const pdf = await desenharFolhas({ cabecalho, titulo: 'Escala Defensoria Pública Caruaru', subtitulo: 'Dezembro de 2026 · 21 dias com escalados', blocos, assinatura, rodape: RODAPE }, { registro, fios });
  return { pdf, registro, fios, doc: await PDFDocument.load(pdf) };
}
const textosDaPagina = (r: TextoNaFolha[], p: number) => r.filter((t) => t.pagina === p).map((t) => t.texto);
// o efetivo do dia (6.161.3): a linha ocupada, a vaga e a guarnição com a sigla da viatura
const ocupada = (funcao: string, nome: string, extra: Partial<Extract<LinhaDaGuarnicao, { vaga: false }>> = {}): LinhaDaGuarnicao =>
  ({ funcao, vaga: false, posto: 'SD', nome, matricula: '102300-0', servico: 'Pronto', saiu: null, ...extra });
const vaga = (funcao: string): LinhaDaGuarnicao => ({ funcao, vaga: true });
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
      expect(textosDaPagina(registro, p).join('|')).toContain('Gerado pelo Sistema de Escalas em |09/12/2026 às 14:32|, por 2º SGT FICTICIO');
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
      { tipo: 'tabela-do-mes', dias: [{ dia: 2, semana: 'quarta', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [{ funcao: 'Chefe', posto: '', nome: '', matricula: '' }] }] }] },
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
