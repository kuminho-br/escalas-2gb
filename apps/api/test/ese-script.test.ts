import type { LinhaDoEse } from 'contratos';
import { describe, expect, it } from 'vitest';
import { blocosDoEse, gerarScript, type OpcoesDoScript } from '../src/ese/script.ts';
import { abrirTelaDoEse, type OpcoesDaTela } from './fixtures/ese-tela-real.ts';

// 6.292: o script do Console do ESE, rodado numa página falsa da tela real (jsdom): os dois quadros, os ids reais, o autocompletar do militar, os botões "Adicionar", "Finalizar Escala" e "Confirmar", e o quadro que
// recarrega depois de confirmar. Só nomes e matrículas fictícios.
const linha = (extra: Partial<LinhaDoEse> = {}): LinhaDoEse => ({
  dia: '2027-01-05', ome: '2º GB - 2º GRUPAMENTO DE TESTE', pontoBase: '1ªSB / TESTE', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: '1000011', ...extra,
});
const DOIS_BLOCOS = [linha(), linha({ matricula: '1000022', funcao: 'CHEFE DE GRUPO' }), linha({ dia: '2027-01-06', turno: '2º TURNO - 20:00 às 08:00', matricula: '1000033', funcao: 'COMBATENTE' })];
// as esperas encurtadas (a cascata da página falsa leva 60 ms, o autocompletar 40 ms e o recarregamento 150 ms)
const opcoes = (extra: Partial<OpcoesDoScript> = {}): OpcoesDoScript => ({ recorte: null, geradoEm: '2027-01-02T10:00:00.000Z', escala: 'Ordinário de teste (2027-01)', exportacaoId: 'e-teste', esperaMs: 2000, cascataMs: 120, passoMs: 20, ...extra });
const tela = (extra: OpcoesDaTela = {}) => abrirTelaDoEse({ recargaMs: 150, ...extra });
const gravados = (t: ReturnType<typeof abrirTelaDoEse>) => t.gravados.map((g) => `${g.dia} ${g.turno} ${g.militares.map((m) => m.matricula).join(',')}`);
const PROGRESSO = 'ese-2gb:e-teste:ultimo-bloco';
const CONFIRMANDO = 'ese-2gb:e-teste:confirmando-bloco';

describe('o script do Console do ESE na tela real (6.292)', () => {
  it('as linhas se agrupam em blocos por OME, ponto-base, grupo, lançamento, turno e dia', () => {
    const b = blocosDoEse(DOIS_BLOCOS);
    expect(b).toHaveLength(2);
    expect(b[0]!.militares).toEqual([{ matricula: '1000011', categoria: 'PRONTO', funcao: 'MOTORISTA' }, { matricula: '1000022', categoria: 'PRONTO', funcao: 'CHEFE DE GRUPO' }]);
    expect(b[1]).toMatchObject({ dia: '2027-01-06', turno: '2º TURNO - 20:00 às 08:00' });
  });

  it('lança os dois blocos e confirma cada um, na ordem; o militar entra pelo autocompletar; o localStorage guarda o último', async () => {
    const t = tela();
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.erros).toEqual([]);
    expect(t.gravados).toHaveLength(2);
    expect(t.gravados[0]).toEqual({
      ome: '2º GB - 2º GRUPAMENTO DE TESTE', pontoBase: '1ªSB / TESTE', grupo: 'INCÊNDIO', lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', turno: '1º TURNO - 08:00 às 20:00', dia: '05/01/2027',
      // as matrículas vêm do campo interno que o autocompletar preencheu (a página falsa as resolve pelo id escolhido)
      militares: [{ matricula: '1000011', categoria: 'PRONTO', funcao: 'MOTORISTA' }, { matricula: '1000022', categoria: 'PRONTO', funcao: 'CHEFE DE GRUPO' }],
    });
    expect(t.gravados[1]).toMatchObject({ turno: '2º TURNO - 20:00 às 08:00', dia: '06/01/2027', militares: [{ matricula: '1000033', categoria: 'PRONTO', funcao: 'COMBATENTE' }] });
    expect(t.janela.localStorage.getItem(PROGRESSO)).toBe('2');
    expect(t.info[0]).toBe('Escala Ordinário de teste (2027-01), gerado em 02/01/2027 às 07:00: 2 blocos, 3 militares. Lança: o mês inteiro.');
    expect(t.info).toContain('Pronto: 2 blocos lançados.');
    expect(t.info.some((x) => x.startsWith('Bloco 1 de 2 (05/01, 1º TURNO - 08:00 às 20:00, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO)'))).toBe(true);
    expect(t.excluidos()).toBe(0);
  });

  it('abre o formulário pelo "Adicionar Escala" da grade; o formulário pode estar no quadro de fora', async () => {
    const dagrade = tela();
    expect(dagrade.janela.document.getElementById('iframe_sgo_escala_menu')).not.toBeNull();
    await dagrade.rodar(gerarScript([linha()], opcoes()));
    expect(dagrade.erros).toEqual([]);
    expect(dagrade.gravados).toHaveLength(1);
    const defora = tela({ formularioNoQuadroDeFora: true });
    await defora.rodar(gerarScript([linha()], opcoes()));
    expect(defora.erros).toEqual([]);
    expect(defora.gravados).toHaveLength(1);
  });

  it('a matrícula que o autocompletar não acha para o script com a matrícula na mensagem, e nada é confirmado', async () => {
    const t = tela({ semNoAutocompletar: ['1000022'] });
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('a matrícula 1000022 não foi achada no ESE.');
    expect(t.erros[0]).toContain('Bloco 1 de 2');
    expect(t.erros[0]).toContain('volte à grade de escalas do ESE sem gravar');
    expect(t.gravados).toEqual([]);
    expect(t.janela.localStorage.getItem(PROGRESSO)).toBeNull();
    // o segundo militar nem chegou a ser adicionado: o bloco ficou na metade, sem confirmar
    expect(t.janela.document.getElementById('iframe_sgo_escala_menu').contentDocument.getElementById('id-iframe-1').contentDocument.getElementById('adicionados').textContent).toContain('1000011');
    expect(t.janela.document.getElementById('iframe_sgo_escala_menu').contentDocument.getElementById('id-iframe-1').contentDocument.getElementById('adicionados').textContent).not.toContain('1000022');
  });

  it('com o formulário de inclusão já aberto, o script não começa: pede para fechá-lo sem gravar', async () => {
    const t = tela({ comecaEm: 'formulario' });
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.erros).toEqual(['Há um formulário de escala aberto no ESE. Feche-o sem gravar, volte à grade de escalas e cole o script de novo: o que ficou nele entraria outra vez.']);
    expect(t.gravados).toEqual([]);
    expect(t.janela.localStorage.getItem(CONFIRMANDO)).toBeNull();
  });

  it('colar de novo depois de parar no meio do bloco não adiciona outra vez quem já estava no formulário', async () => {
    const t = tela({ semNoAutocompletar: ['1000022'] });
    const script = gerarScript(DOIS_BLOCOS, opcoes());
    await t.rodar(script);
    expect(t.erros).toHaveLength(1);
    // o que o script diz ao parar com o formulário aberto: voltar à grade antes de colar de novo
    expect(t.erros[0]).toContain('Antes de colar de novo, volte à grade de escalas do ESE sem gravar');
    const adicionados = () => t.janela.document.getElementById('iframe_sgo_escala_menu').contentDocument.getElementById('id-iframe-1').contentDocument.getElementById('adicionados').textContent;
    expect(adicionados().match(/1000011/g)).toHaveLength(1);
    // colado de novo com o formulário ainda aberto: não começa, e o militar continua uma vez só
    await t.rodar(script);
    expect(t.erros).toHaveLength(2);
    expect(t.erros[1]).toContain('Há um formulário de escala aberto no ESE.');
    expect(adicionados().match(/1000011/g)).toHaveLength(1);
    expect(t.gravados).toEqual([]);
  });

  it('a espera tolera o quadro sem body durante o recarregamento depois de confirmar, e o quadro que some da página', async () => {
    for (const recarga of ['sem-body', 'sem-quadro'] as const) {
      const t = tela({ recarga, recargaMs: 300 });
      await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
      expect(t.erros, recarga).toEqual([]);
      expect(t.gravados, recarga).toHaveLength(2);
      expect(t.janela.localStorage.getItem(PROGRESSO), recarga).toBe('2');
    }
  });

  it('o quadro que não volta: para com a descrição do que esperava e o último erro; o bloco seguinte fica travado até a conferência', async () => {
    const t = tela({ naoVolta: true });
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes({ esperaMs: 400 })));
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('Bloco 1 de 2');
    expect(t.erros[0]).toContain('depois de confirmar, esperei a grade de escalas voltar e não veio (último erro:');
    expect(t.erros[0]).toContain('Veja no ESE se o bloco 1 foi gravado: se foi, mude COMECAR_NO_BLOCO para 2; se não, para 1.');
    // depois do clique em Confirmar, a orientação é a da conferência, não a de voltar à grade sem gravar
    expect(t.erros[0]).not.toContain('sem gravar');
    expect(t.gravados).toHaveLength(1);
    expect(t.janela.localStorage.getItem(CONFIRMANDO)).toBe('1');
    expect(t.janela.localStorage.getItem(PROGRESSO)).toBeNull();
    // colar de novo (a página, já recuperada, é outra aba com o mesmo navegador): não segue sozinho, pede a conferência
    const depois = tela();
    depois.janela.localStorage.setItem(CONFIRMANDO, '1');
    const script = gerarScript(DOIS_BLOCOS, opcoes());
    await depois.rodar(script);
    expect(depois.erros[0]).toContain('O bloco 1 foi mandado confirmar, mas o script não viu a grade de escalas voltar.');
    expect(depois.gravados).toEqual([]);
    // escolhido de onde seguir (o bloco 1 já está no ESE: segue do 2), vai
    await depois.rodar(script.replace('var COMECAR_NO_BLOCO = 1;', 'var COMECAR_NO_BLOCO = 2;'));
    expect(gravados(depois)).toEqual(['06/01/2027 2º TURNO - 20:00 às 08:00 1000033']);
  });

  it('a confirmação sem um militar do bloco não clica em Confirmar e mostra o que falta', async () => {
    const t = tela({ confirmacaoSemOPrimeiro: true });
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.gravados).toEqual([]);
    expect(t.tabelas).toHaveLength(1);
    expect(JSON.stringify(t.tabelas[0])).toContain('1000011 PRONTO MOTORISTA');
    expect(t.erros[0]).toContain('a tela "CONFIRMAR INCLUSÃO" não bate com o bloco. Nada foi confirmado. Retome do bloco 1.');
    expect(t.janela.localStorage.getItem(PROGRESSO)).toBeNull();
    expect(t.janela.localStorage.getItem(CONFIRMANDO)).toBeNull();
  });

  it('com tabela de matrículas na confirmação, nada pode sobrar; sem tabela, o script avisa uma vez que não conferiu a sobra e segue', async () => {
    const sobra = tela({ comTabela: true, confirmacaoComUmAMais: true });
    await sobra.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(sobra.gravados).toEqual([]);
    expect(JSON.stringify(sobra.tabelas[0])).toContain('1000044');
    expect(sobra.erros[0]).toContain('não bate com o bloco');
    const certa = tela({ comTabela: true });
    await certa.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(certa.erros).toEqual([]);
    expect(certa.gravados).toHaveLength(2);
    expect(certa.info.filter((x) => x.startsWith('Aviso: não achei uma tabela'))).toEqual([]);
    const semTabela = tela();
    await semTabela.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(semTabela.info.filter((x) => x.startsWith('Aviso: não achei uma tabela'))).toHaveLength(1);
    expect(semTabela.gravados).toHaveLength(2);
  });

  it('a opção que não ficou depois do change para o script', async () => {
    const t = tela({ desfazOTurno: true });
    await t.rodar(gerarScript([linha()], opcoes()));
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('a lista "Turno" não ficou com "1º TURNO - 08:00 às 20:00".');
    expect(t.gravados).toEqual([]);
  });

  it('a opção que falta na lista para o script com a descrição e a mensagem do bloco, e nada é gravado', async () => {
    const t = tela();
    await t.rodar(gerarScript([linha({ funcao: 'CHEFE DE LINHA QUE NAO EXISTE' })], opcoes({ esperaMs: 500 })));
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('Bloco 1 de 1 (05/01, 1º TURNO - 08:00 às 20:00, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO): esperei a opção "CHEFE DE LINHA QUE NAO EXISTE" na lista "Função Operacional" e não veio.');
    expect(t.gravados).toEqual([]);
  });

  it('o texto da lista se compara sem acento, sem espaço sobrando e em maiúsculas, desprezando a opção vazia; mas exato', async () => {
    const p = tela();
    await p.rodar(gerarScript([linha({ grupo: 'incendio', lancamento: 'unidade  tatica de incendio', funcao: ' motorista ' })], opcoes()));
    expect(p.erros).toEqual([]);
    expect(p.gravados).toHaveLength(1);
    const q = tela();
    await q.rodar(gerarScript([linha({ funcao: 'MOTORIST' })], opcoes({ esperaMs: 400 })));
    expect(q.erros).toHaveLength(1);
    // a opção "Escolha" (valor vazio) nunca é escolhida
    const v = tela();
    await v.rodar(gerarScript([linha({ turno: 'Escolha' })], opcoes({ esperaMs: 400 })));
    expect(v.erros).toHaveLength(1);
    expect(v.gravados).toEqual([]);
  });

  it('com a tela de confirmação aberta, o script não começa: pede para voltar à grade', async () => {
    const t = tela({ comecaEm: 'confirmacao' });
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.erros[0]).toBe('Estou na tela de confirmação. Volte à grade de escalas do ESE e cole o script de novo.');
    expect(t.gravados).toEqual([]);
  });

  it('colado fora da página principal do ESE (sem o quadro), o script diz onde colar', async () => {
    const t = tela();
    t.janela.document.getElementById('iframe_sgo_escala_menu').remove();
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.erros[0]).toContain('Não achei o quadro do ESE (iframe_sgo_escala_menu). Cole o script no Console da página principal do ESE, com a grade de escalas aberta.');
  });

  it('rodado de novo, continua do bloco seguinte ao último confirmado; COMECAR_NO_BLOCO manda começar do bloco pedido', async () => {
    const p = tela();
    p.janela.localStorage.setItem(PROGRESSO, '1');
    await p.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(gravados(p)).toEqual(['06/01/2027 2º TURNO - 20:00 às 08:00 1000033']);
    expect(p.info.some((x) => x.includes('continuo do bloco 2'))).toBe(true);
    const q = tela();
    await q.rodar(gerarScript(DOIS_BLOCOS, opcoes()).replace('var COMECAR_NO_BLOCO = 1;', 'var COMECAR_NO_BLOCO = 2;'));
    expect(gravados(q)).toEqual(['06/01/2027 2º TURNO - 20:00 às 08:00 1000033']);
  });

  it.each([['Excluir'], ['Apagar'], ['Remover'], ['Deletar'], ['EXCLUÍR tudo'], ['remóver'], ['apagár']])('um botão "%s" no caminho nunca é clicado', async (texto) => {
    let cliques = 0;
    const t = tela({
      aoDesenharOFormulario: (d) => {
        // o botão que o script acha pelo nome certo, mas que exclui (no nome acessível)
        d.getElementById('b-adicionar')!.setAttribute('aria-label', texto);
        d.getElementById('b-adicionar')!.addEventListener('click', () => { cliques++; });
      },
    });
    await t.rodar(gerarScript([linha()], opcoes()));
    expect(cliques).toBe(0);
    expect(t.excluidos()).toBe(0);
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('este script nunca exclui nada no ESE');
    expect(t.gravados).toEqual([]);
  });

  it('um "Confirmar" que a trava recusa não deixa o bloco marcado como mandado confirmar', async () => {
    const t = tela({
      aoDesenharAConfirmacao: (d) => {
        // o botão certo pelo nome, mas com uma ação que remove: a trava recusa, e nada foi clicado
        d.getElementById('b-confirmar')!.setAttribute('onclick', 'this.parentNode.removeChild(this)');
      },
    });
    await t.rodar(gerarScript([linha()], opcoes()));
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('este script nunca exclui nada no ESE');
    expect(t.gravados).toEqual([]);
    expect(t.janela.localStorage.getItem(CONFIRMANDO)).toBeNull();
    expect(t.janela.localStorage.getItem(PROGRESSO)).toBeNull();
  });

  it('um erro inesperado no meio do bloco diz em que bloco parou', async () => {
    const t = tela({
      aoDesenharAConfirmacao: (d) => {
        // a leitura do texto da tela, fora de qualquer espera, falha depois de a tela de confirmação ser reconhecida
        let leituras = 0;
        Object.defineProperty(d.body, 'innerText', { get() { leituras++; if (leituras > 2) throw new Error('quadro recarregou'); return d.body.textContent; } });
      },
    });
    await t.rodar(gerarScript([linha()], opcoes()));
    expect(t.erros).toHaveLength(1);
    expect(t.erros[0]).toContain('Parei por um erro inesperado em Bloco 1 de 1 (05/01, 1º TURNO - 08:00 às 20:00, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO): quadro recarregou');
    expect(t.erros[0]).toContain('volte à grade de escalas do ESE sem gravar');
    expect(t.gravados).toEqual([]);
  });

  it('nunca clica em "Excluir Escala", que está em todas as telas da página, nem lê a chave de sessão', async () => {
    const t = tela();
    await t.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t.gravados).toHaveLength(2);
    expect(t.excluidos()).toBe(0);
    expect(t.leiturasDaChave()).toBe(0);
  });

  it('o texto gerado não cita as chaves de sessão nem cria evento com new Event: usa createEvent do documento do campo', () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes());
    expect(script).not.toMatch(/csrf|token|FormData|\.elements|new Event\(/i);
    expect(script).toMatch(/createEvent\('HTMLEvents'\)/);
    expect(script).toMatch(/initEvent\(tipo, true, false\)/);
    // pode ler o campo interno do militar, que só confirma que a escolha pegou
    expect(script).toContain('id_sc_field_id_pess_fk');
  });

  it('o script de um dia leva só os blocos daquele dia e diz o recorte no Console', async () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes({ recorte: { de: '2027-01-06', ate: '2027-01-06' } }));
    expect(script).toContain('// Lança: só o dia 06/01/2027.');
    expect(script).toContain('var RECORTE = {"de":"2027-01-06","ate":"2027-01-06"};');
    const t = tela();
    await t.rodar(script);
    expect(t.info[0]).toBe('Escala Ordinário de teste (2027-01), gerado em 02/01/2027 às 07:00: 1 bloco, 1 militar. Lança: só o dia 06/01/2027.');
    expect(gravados(t)).toEqual(['06/01/2027 2º TURNO - 20:00 às 08:00 1000033']);
    expect(t.info).toContain('Pronto: 1 bloco lançado.');
  });

  it('o script de um intervalo diz "de 05/01/2027 a 12/01/2027", leva só os blocos dos dias dele e o mês inteiro diz "o mês inteiro"', async () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes({ recorte: { de: '2027-01-05', ate: '2027-01-12' } }));
    expect(script).toContain('// Lança: de 05/01/2027 a 12/01/2027.');
    const t = tela();
    await t.rodar(script);
    expect(t.info[0]).toBe('Escala Ordinário de teste (2027-01), gerado em 02/01/2027 às 07:00: 2 blocos, 3 militares. Lança: de 05/01/2027 a 12/01/2027.');
    const so5 = gerarScript(DOIS_BLOCOS, opcoes({ recorte: { de: '2027-01-05', ate: '2027-01-05' } }));
    expect(so5).toContain('// Lança: só o dia 05/01/2027.');
    expect(gerarScript(DOIS_BLOCOS, opcoes())).toContain('// Lança: o mês inteiro.');
    const t2 = tela();
    await t2.rodar(gerarScript(DOIS_BLOCOS, opcoes()));
    expect(t2.info[0]).toContain('Lança: o mês inteiro.');
  });

  it('não há modo ensaio: o script lança e confirma direto, e o alto diz onde colar', () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes());
    expect(script).not.toMatch(/ENSAIO|GRAVAR/);
    expect(script).toContain('// Sistema de Escalas 2º GB: lançamento da escala no ESE. Cole no Console da página principal do ESE, com a grade de escalas aberta e já logado.');
    expect(script).toContain('allow pasting (Firefox) ou permitir colar (Chrome)');
    expect(script).toContain('// Lança: o mês inteiro.');
  });

  it('mil linhas geram um script com menos de 300 KB', () => {
    const muitas = Array.from({ length: 1000 }, (_, i) => linha({ matricula: String(1000000 + i), dia: `2027-01-${String((i % 28) + 1).padStart(2, '0')}` }));
    const script = gerarScript(muitas, opcoes());
    expect(Buffer.byteLength(script, 'utf8')).toBeLessThan(300 * 1024);
  });

  it('a hora do "gerado em" é a de Recife (6.317): 2026-12-30T00:40:12Z vira "29/12/2026 às 21:40", sem o texto ISO', async () => {
    const script = gerarScript(DOIS_BLOCOS, opcoes({ geradoEm: '2026-12-30T00:40:12.000Z' }));
    expect(script).not.toContain('T00:40');
    const t = tela();
    await t.rodar(script);
    expect(t.info[0]).toContain('gerado em 29/12/2026 às 21:40: ');
    expect(t.info[0]).not.toContain('T00:40');
  });

  it('as contagens do Console concordam (6.317): 1 bloco e 1 militar no singular; 2 blocos e 5 militares no plural', async () => {
    const um = tela();
    await um.rodar(gerarScript([linha()], opcoes()));
    expect(um.info[0]).toContain(': 1 bloco, 1 militar. Lança:');
    expect(um.info).toContain('Bloco 1 de 1 (05/01, 1º TURNO - 08:00 às 20:00, INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO): 1 militar.');
    expect(um.info).toContain('Pronto: 1 bloco lançado.');
    const noite = { dia: '2027-01-06', turno: '2º TURNO - 20:00 às 08:00' };
    const cinco = [linha(), linha({ matricula: '1000022', funcao: 'CHEFE DE GRUPO' }), linha({ ...noite, matricula: '1000033', funcao: 'COMBATENTE' }), linha({ ...noite, matricula: '1000011' }), linha({ ...noite, matricula: '1000022', funcao: 'CHEFE DE GRUPO' })];
    const varios = tela();
    await varios.rodar(gerarScript(cinco, opcoes()));
    expect(varios.erros).toEqual([]);
    expect(varios.info[0]).toContain(': 2 blocos, 5 militares. Lança:');
    expect(varios.info).toContain('Pronto: 2 blocos lançados.');
  });

  it('o script começa pelas constantes do alto (onde começar, as esperas e o recorte) e é uma função que se executa sozinha', () => {
    const script = gerarScript(DOIS_BLOCOS, { recorte: null, geradoEm: 'x', escala: 'E', exportacaoId: 'e' });
    expect(script).toMatch(/var COMECAR_NO_BLOCO = 1;/);
    expect(script).toMatch(/var ESPERA_MS = 30000;/);
    expect(script).toMatch(/var CASCATA_MS = 700;/);
    expect(script).toMatch(/var PASSO_MS = 200;/);
    expect(script).toMatch(/var RECORTE = null;/);
    expect(script.trimEnd().endsWith('})();')).toBe(true);
    expect(script).toContain('var TELA = {');
    expect(script).toContain('id_sc_field_id_ome_fk');
    expect(script).toContain('sc_adicionar_escala_xp_top');
    expect(script).not.toContain('PROVISÓRIO');
  });
});
