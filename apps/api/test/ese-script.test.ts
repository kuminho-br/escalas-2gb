import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { LinhaDoEse } from 'contratos';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { blocosDoEse, gerarScript } from '../src/ese/script.ts';

// 6.264.2: o script do Console do ESE, rodado numa página falsa da tela de Inclusão (jsdom). Só nomes e matrículas fictícios.
const PAGINA = readFileSync(fileURLToPath(new URL('./fixtures/ese-inclusao.html', import.meta.url)), 'utf8');
const linha = (extra: Partial<LinhaDoEse> = {}): LinhaDoEse => ({
  dia: '2027-01-05', ome: '2º GB - 2º GRUPAMENTO DE TESTE', pontoBase: '1ªSB / TESTE', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: '1000011', ...extra,
});
const DOIS_BLOCOS = [linha(), linha({ matricula: '1000022', funcao: 'CHEFE DE GRUPO' }), linha({ dia: '2027-01-06', turno: '2º TURNO - 20:00 às 08:00', matricula: '1000033', funcao: 'COMBATENTE' })];
const opcoes = (extra: Partial<Parameters<typeof gerarScript>[1]> = {}) => ({ ensaio: false, geradoEm: '2027-01-02T10:00:00.000Z', escala: 'Ordinário de teste (2027-01)', exportacaoId: 'e-teste', esperaMs: 400, ...extra });

type Pagina = { janela: any; info: string[]; erros: string[]; tabelas: unknown[] };
function abrir(): Pagina {
  const dom = new JSDOM(PAGINA, { url: 'https://ese.exemplo.test/inclusao', runScripts: 'dangerously', pretendToBeVisual: true });
  const janela = dom.window as any;
  const p: Pagina = { janela, info: [], erros: [], tabelas: [] };
  janela.console.info = (...a: unknown[]) => p.info.push(a.join(' '));
  janela.console.error = (...a: unknown[]) => p.erros.push(a.join(' '));
  janela.console.table = (t: unknown) => p.tabelas.push(t);
  return p;
}
const rodar = async (p: Pagina, script: string) => { await p.janela.eval(script); };

describe('o script do Console do ESE', () => {
  it('as linhas se agrupam em blocos por OME, ponto-base, grupo, lançamento, turno e dia', () => {
    const b = blocosDoEse(DOIS_BLOCOS);
    expect(b).toHaveLength(2);
    expect(b[0]!.militares).toEqual([{ matricula: '1000011', categoria: 'PRONTO', funcao: 'MOTORISTA' }, { matricula: '1000022', categoria: 'PRONTO', funcao: 'CHEFE DE GRUPO' }]);
    expect(b[1]).toMatchObject({ dia: '2027-01-06', turno: '2º TURNO - 20:00 às 08:00' });
  });

  it('com ensaio: o primeiro bloco é preenchido e conferido, o botão de confirmar não é clicado e nada se grava', async () => {
    const p = abrir();
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes({ ensaio: true })));
    expect(p.janela.__gravados).toEqual([]);
    expect(p.erros).toEqual([]);
    expect(p.info[0]).toBe('Escala Ordinário de teste (2027-01), gerado em 2027-01-02T10:00:00.000Z: 2 blocos, 3 militares. Modo ensaio ligado: nada será gravado.');
    expect(p.info).toContain('Ensaio: o bloco 1 foi preenchido e conferido. Nada foi gravado. Gere de novo sem o ensaio para lançar.');
    // parou na tela de confirmação, com os dois militares do bloco 1
    expect(p.janela.document.getElementById('confirmacao').style.display).toBe('');
    expect(p.janela.document.querySelectorAll('#tabela tr')).toHaveLength(3);
    expect(p.janela.localStorage.getItem('ese-2gb:e-teste:ultimo-bloco')).toBeNull();
  });

  it('sem ensaio: os dois blocos são confirmados, na ordem, e o localStorage guarda o último', async () => {
    const p = abrir();
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes()));
    expect(p.erros).toEqual([]);
    expect(p.janela.__gravados).toHaveLength(2);
    expect(p.janela.__gravados[0]).toMatchObject({ bloco: { grupo: 'INCÊNDIO', lanc: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', dia: '05/01/2027' } });
    expect(p.janela.__gravados[0].militares).toEqual([{ matricula: '1000011', categoria: 'PRONTO', funcao: 'MOTORISTA' }, { matricula: '1000022', categoria: 'PRONTO', funcao: 'CHEFE DE GRUPO' }]);
    expect(p.janela.__gravados[1]).toMatchObject({ bloco: { turno: '2º TURNO - 20:00 às 08:00', dia: '06/01/2027' } });
    expect(p.janela.localStorage.getItem('ese-2gb:e-teste:ultimo-bloco')).toBe('2');
    expect(p.info).toContain('Pronto: 2 blocos lançados.');
    expect(p.info.some((t) => t.startsWith('Bloco 1 de 2 (05/01, 1º TURNO - 08:00 às 20:00, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO)'))).toBe(true);
  });

  it('rodado de novo, continua do bloco seguinte ao último confirmado', async () => {
    const p = abrir();
    p.janela.localStorage.setItem('ese-2gb:e-teste:ultimo-bloco', '1');
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes()));
    expect(p.janela.__gravados).toHaveLength(1);
    expect(p.janela.__gravados[0].bloco.dia).toBe('06/01/2027');
    expect(p.info.some((t) => t.includes('continuo do bloco 2'))).toBe(true);
  });

  it('a opção que falta na cascata para o script com a mensagem do bloco, e nada é gravado', async () => {
    const p = abrir();
    await rodar(p, gerarScript([linha({ funcao: 'CHEFE DE LINHA QUE NAO EXISTE' })], opcoes()));
    expect(p.erros).toEqual(['Bloco 1 de 1 (05/01, 1º TURNO - 08:00 às 20:00, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO): a lista "Função Operacional" não tem "CHEFE DE LINHA QUE NAO EXISTE".']);
    expect(p.janela.__gravados).toEqual([]);
  });

  it('o texto da lista se compara sem acento, sem espaço sobrando e em maiúsculas, mas exato', async () => {
    const p = abrir();
    await rodar(p, gerarScript([linha({ grupo: 'incendio', lancamento: 'unidade  tatica de incendio', funcao: ' motorista ' })], opcoes({ ensaio: true })));
    expect(p.erros).toEqual([]);
    expect(p.info.some((t) => t.startsWith('Ensaio'))).toBe(true);
    const q = abrir();
    await rodar(q, gerarScript([linha({ funcao: 'MOTORIST' })], opcoes()));
    expect(q.erros).toHaveLength(1);
  });

  it('a confirmação que não bate não clica em confirmar, e o script mostra o que sobra e o que falta', async () => {
    const p = abrir();
    p.janela.__confirmacaoAdulterada = true;
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes()));
    expect(p.janela.__gravados).toEqual([]);
    expect(p.tabelas).toHaveLength(1);
    expect(JSON.stringify(p.tabelas[0])).toContain('1000011');
    expect(p.erros[0]).toContain('a tela "Confirmar Inclusão" não bate com o bloco. Nada foi confirmado. Retome do bloco 1.');
    expect(p.janela.localStorage.getItem('ese-2gb:e-teste:ultimo-bloco')).toBeNull();
  });

  it('o script do ensaio leva só o primeiro bloco e nem tem o código de confirmar: mudar o ENSAIO dele não o faz gravar', async () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes({ ensaio: true }));
    expect(script).not.toMatch(/localStorage\.setItem|CHAVE_CONFIRMANDO, String/);
    const p = abrir();
    await rodar(p, script.replace('var ENSAIO = true;', 'var ENSAIO = false;'));
    expect(p.janela.__gravados).toEqual([]);
    expect(p.janela.localStorage.getItem('ese-2gb:e-teste:ultimo-bloco')).toBeNull();
    expect(p.janela.document.querySelectorAll('#tabela tr')).toHaveLength(3);
    // o script de verdade tem o código
    expect(gerarScript(DOIS_BLOCOS, opcoes())).toMatch(/localStorage\.setItem\(CHAVE_DO_PROGRESSO/);
  });

  it('a tela que não avança para a confirmação para com a mensagem do bloco; a que não volta depois de confirmar pede a conferência no ESE e trava o seguinte', async () => {
    const p = abrir();
    p.janela.__naoAvanca = true;
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes()));
    expect(p.erros[0]).toContain('a tela "Confirmar Inclusão" não apareceu.');
    expect(p.janela.__gravados).toEqual([]);

    const q = abrir();
    q.janela.__naoVolta = true;
    const script = gerarScript(DOIS_BLOCOS, opcoes());
    await rodar(q, script);
    expect(q.erros[0]).toContain('depois de confirmar, a tela de Inclusão não voltou. Veja no ESE se o bloco 1 foi gravado: se foi, mude COMECAR_NO_BLOCO para 2; se não, para 1.');
    expect(q.janela.localStorage.getItem('ese-2gb:e-teste:confirmando-bloco')).toBe('1');
    expect(q.janela.localStorage.getItem('ese-2gb:e-teste:ultimo-bloco')).toBeNull();
    // colar de novo (a tela voltou à Inclusão): o script não segue sozinho, pede a conferência
    q.janela.__naoVolta = false;
    q.janela.__pendentes = [];
    q.janela.document.getElementById('confirmacao').style.display = 'none';
    q.janela.document.getElementById('inclusao').style.display = '';
    q.erros.length = 0;
    await rodar(q, script);
    expect(q.erros[0]).toContain('O bloco 1 foi mandado confirmar, mas o script não viu a tela de Inclusão voltar.');
    expect(q.janela.__gravados).toHaveLength(1);
    // escolhido de onde seguir, vai (o bloco 1 já está no ESE: segue do 2)
    await rodar(q, script.replace('var COMECAR_NO_BLOCO = 1;', 'var COMECAR_NO_BLOCO = 2;'));
    expect(q.janela.__gravados).toHaveLength(2);
    expect(q.janela.__gravados[1].bloco.dia).toBe('06/01/2027');
  });

  it('com a tela de confirmação aberta, o script não começa: pede para voltar à Inclusão', async () => {
    const p = abrir();
    p.janela.document.getElementById('inclusao').style.display = 'none';
    p.janela.document.getElementById('confirmacao').style.display = '';
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes()));
    expect(p.erros[0]).toContain('Estou na tela "Confirmar Inclusão". Volte à tela de Inclusão');
    expect(p.janela.__gravados).toEqual([]);
  });

  it('COMECAR_NO_BLOCO manda começar do bloco pedido', async () => {
    const p = abrir();
    await rodar(p, gerarScript(DOIS_BLOCOS, opcoes()).replace('var COMECAR_NO_BLOCO = 1;', 'var COMECAR_NO_BLOCO = 2;'));
    expect(p.janela.__gravados).toHaveLength(1);
    expect(p.janela.__gravados[0].bloco.dia).toBe('06/01/2027');
  });

  it('o script não escreve num campo escondido que tenha o mesmo rótulo de um campo da tela', async () => {
    const p = abrir();
    const doc = p.janela.document;
    doc.body.insertAdjacentHTML('afterbegin', '<p><span>Matrícula</span><input type="' + 'hi' + 'dden" id="oculto" value="intacto"></p>');
    await rodar(p, gerarScript([linha()], opcoes()));
    expect(p.erros).toEqual([]);
    expect(doc.getElementById('oculto').value).toBe('intacto');
    expect(p.janela.__gravados).toHaveLength(1);
  });

  it('uma tela escondida não conta como "na tela": a confirmação só vale quando aparece', async () => {
    // o título "Confirmar Inclusão" está no DOM o tempo todo (escondido): a espera só passa quando a tela de verdade aparece
    const p = abrir();
    p.janela.__naoAvanca = true;
    await rodar(p, gerarScript([linha()], opcoes()));
    expect(p.erros[0]).toContain('não apareceu');
  });

  it.each([['Excluir'], ['Apagar'], ['Remover'], ['Deletar'], ['EXCLUÍR tudo'], ['remóver'], ['apagár']])('um botão "%s" no caminho nunca é clicado', async (texto) => {
    const p = abrir();
    // o botão que o script acha pelo nome certo, mas que exclui (no nome acessível, no título ou no valor)
    p.janela.document.getElementById('b-adicionar').setAttribute('aria-label', texto);
    p.janela.__excluidos = 0;
    p.janela.document.getElementById('b-adicionar').addEventListener('click', () => { p.janela.__excluidos++; });
    await rodar(p, gerarScript([linha()], opcoes()));
    expect(p.janela.__excluidos).toBe(0);
    expect(p.erros).toHaveLength(1);
    expect(p.erros[0]).toContain('este script nunca exclui nada no ESE');
    expect(p.janela.__gravados).toEqual([]);
  });

  it('o texto gerado não cita campo oculto nem o token de sessão, e nada do que a página guarda aparece no Console', async () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes());
    expect(script).not.toMatch(/csrf|hidden|FormData|\.elements/i);
    const p = abrir();
    await rodar(p, script);
    expect([...p.info, ...p.erros].join('\n')).not.toContain('VALOR-SECRETO-DE-TESTE');
  });

  it('mil linhas geram um script com menos de 300 KB', () => {
    const muitas = Array.from({ length: 1000 }, (_, i) => linha({ matricula: String(1000000 + i), dia: `2027-01-${String((i % 28) + 1).padStart(2, '0')}` }));
    const script = gerarScript(muitas, opcoes());
    expect(Buffer.byteLength(script, 'utf8')).toBeLessThan(300 * 1024);
  });

  it('o script começa pelas constantes do alto (ensaio, onde começar) e é uma função que se executa sozinha', () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes({ ensaio: true }));
    expect(script).toMatch(/var ENSAIO = true;/);
    expect(script).toMatch(/var COMECAR_NO_BLOCO = 1;/);
    expect(script.trimEnd().endsWith('})();')).toBe(true);
    expect(script.indexOf('PROVISÓRIO (tela do ESE)')).toBeGreaterThan(-1);
  });
});
