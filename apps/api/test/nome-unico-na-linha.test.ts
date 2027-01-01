import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { bancoComEspelho, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { ligarNomeUnicoNaLinha } from './banco-teste.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.306 (etapa 4 da herança, spec 5.3): o nome de serviço, escala, guarnição, função e equipe é único na LINHA da árvore (a unidade, as de cima e as de baixo), sem diferenciar a
// caixa nem os espaços nas pontas. Árvore fictícia da carga de teste: CBMPE (raiz) › 2º GB › 1ª SB e 2ª SB (irmãs). Dados fictícios (D7).
let api: ApiDeTeste;
let sb2: string;
const atual = hojeRecife().slice(0, 7);

beforeAll(async () => {
  api = await montarApi();
  await ligarNomeUnicoNaLinha(api.banco);
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
});
afterAll(async () => {
  await api.fechar();
});

type Cadastro = {
  nome: string;
  /** a rota já conferia a linha com texto próprio: a função, só para cima (o catálogo que a unidade vê); a equipe, nos dois sentidos. Nesses sentidos a recusa não tem o texto da regra do banco */
  textoDaRota?: 'cima' | 'ambos';
  criar: (unidade: string, nome: string) => Promise<Response>;
  renomear: (id: string, nome: string) => Promise<Response>;
  /** desativa o item (o cadastro que não desativa fica sem isto) */
  desativar?: (id: string) => Promise<Response>;
};
const url = (unidade: string, caminho: string) => `/api/unidades/${unidade}/${caminho}`;
const CADASTROS: Cadastro[] = [
  {
    nome: 'serviço',
    criar: (u, nome) => api.pedir('admin', 'POST', url(u, 'servicos'), { nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' }),
    renomear: (id, nome) => api.pedir('admin', 'PATCH', `/api/servicos/${id}`, { nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' }),
    desativar: (id) => api.pedir('admin', 'POST', `/api/servicos/${id}/situacao`, { ativo: false }),
  },
  {
    nome: 'escala',
    criar: (u, nome) => api.pedir('admin', 'POST', url(u, 'escalas'), { nome }),
    renomear: (id, nome) => api.pedir('admin', 'PATCH', `/api/escalas/${id}`, { nome, titulo: nome.toUpperCase(), militaresDoc: 'todos', diasDoc: 'todos' }),
    desativar: (id) => api.pedir('admin', 'POST', `/api/escalas/${id}/situacao`, { ativa: false }),
  },
  {
    nome: 'guarnição',
    criar: (u, nome) => api.pedir('admin', 'POST', url(u, 'guarnicoes'), { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [] } }),
    renomear: (id, nome) => api.pedir('admin', 'PATCH', `/api/guarnicoes/${id}`, { nome }),
    desativar: (id) => api.pedir('admin', 'POST', `/api/guarnicoes/${id}/situacao`, { ativa: false, aPartirDe: atual }),
  },
  {
    nome: 'função',
    textoDaRota: 'cima',
    criar: (u, nome) => api.pedir('admin', 'POST', url(u, 'funcoes'), { nome }),
    renomear: (id, nome) => api.pedir('admin', 'PATCH', `/api/funcoes/${id}`, { nome }),
  },
  {
    nome: 'equipe',
    textoDaRota: 'ambos',
    criar: (u, nome) => api.pedir('admin', 'POST', url(u, 'equipes'), { nome, tipo: 'adm' }),
    renomear: (id, nome) => api.pedir('admin', 'PATCH', `/api/equipes/${id}`, { nome }),
    desativar: (id) => api.pedir('admin', 'PATCH', `/api/equipes/${id}`, { ativa: false }),
  },
];

const idDe = async (r: Response): Promise<string> => ((await r.json()) as { id: string }).id;
const textoDaRecusa = (nomeDoItem: string, unidade: string) => `Já existe "${nomeDoItem}" em ${unidade}, na mesma linha da árvore. Escolha outro nome.`;
const nomeDaUnidade = async (id: string) => (await api.banco.query<{ nome: string }>('select nome from unidade where id = $1', [id])).rows[0]!.nome;

describe.each(CADASTROS)('o nome é único na linha: $nome', (cad) => {
  // um prefixo por cadastro, para os testes não se esbarrarem no mesmo banco
  const p = cad.nome.slice(0, 3).toUpperCase();

  it('mesmaLinhaRecusa: o item na unidade de cima e um novo na seção com o mesmo nome (outra caixa) dão 409, com o texto da regra', async () => {
    expect((await cad.criar(api.ids.raiz, `${p} Alto Um`)).status).toBe(201);
    const r = await cad.criar(api.ids.secao, `${p.toLowerCase()} alto um`);
    expect(r.status).toBe(409);
    const erro = ((await r.json()) as { erro: string }).erro;
    if (cad.textoDaRota) expect(erro).toMatch(/Já existe/);
    else expect(erro).toBe(textoDaRecusa(`${p} Alto Um`, await nomeDaUnidade(api.ids.raiz)));
  });

  it('abaixoRecusa: o item na seção e um novo na unidade de cima com o mesmo nome dão 409', async () => {
    expect((await cad.criar(api.ids.secao, `${p} Baixo Dois`)).status).toBe(201);
    const r = await cad.criar(api.ids.raiz, `${p} BAIXO DOIS`);
    expect(r.status).toBe(409);
    const erro = ((await r.json()) as { erro: string }).erro;
    if (cad.textoDaRota === 'ambos') expect(erro).toMatch(/Já existe/);
    else expect(erro).toBe(textoDaRecusa(`${p} Baixo Dois`, await nomeDaUnidade(api.ids.secao)));
  });

  it('espacosNasPontas: a comparação ignora os espaços nas pontas', async () => {
    expect((await cad.criar(api.ids.gb, `${p} Pontas`)).status).toBe(201);
    expect((await cad.criar(api.ids.secao, `  ${p} Pontas  `)).status).toBe(409);
  });

  it('irmasPodem: duas unidades irmãs (e outro ramo) repetem o nome', async () => {
    expect((await cad.criar(api.ids.secao, `${p} Irmã Três`)).status).toBe(201);
    expect((await cad.criar(sb2, `${p} Irmã Três`)).status).toBe(201);
  });

  it('renomearParaSiMesmo: trocar só a caixa do próprio nome dá 200', async () => {
    const id = await idDe(await cad.criar(api.ids.secao, `${p} caixa quatro`));
    expect((await cad.renomear(id, `${p} CAIXA QUATRO`)).status).toBe(200);
  });

  it('renomearParaOutroDaLinha: renomear para o nome de um item de cima dá 409', async () => {
    expect((await cad.criar(api.ids.raiz, `${p} Alto Cinco`)).status).toBe(201);
    const id = await idDe(await cad.criar(api.ids.secao, `${p} Seção Cinco`));
    const r = await cad.renomear(id, `${p} alto cinco`);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toMatch(cad.textoDaRota ? /Já existe/ : /na mesma linha da árvore/);
  });

  if (cad.desativar) {
    it('desativadoConta: um item desativado na unidade de cima ainda recusa o nome', async () => {
      const id = await idDe(await cad.criar(api.ids.raiz, `${p} Parado Seis`));
      expect((await cad.desativar!(id)).status).toBe(200);
      expect((await cad.criar(api.ids.secao, `${p} Parado Seis`)).status).toBe(409);
    });
  }

  it('concorrencia: dois pedidos ao mesmo tempo, um na seção e outro na unidade de cima, dão um 201 e um 409', async () => {
    const status = (await Promise.all([cad.criar(api.ids.secao, `${p} Corrida Sete`), cad.criar(api.ids.raiz, `${p.toLowerCase()} corrida sete`)])).map((r) => r.status).sort();
    expect(status).toEqual([201, 409]);
  });
});

describe('a regra no banco, sem passar pela rota', () => {
  it('textoExato: nos cinco cadastros, o banco recusa com o texto da regra, de cima para baixo e de baixo para cima', async () => {
    const colunas: Record<string, string> = { servico: "tipo, cor", escala: "titulo, militares_doc, dias_doc", guarnicao: "nome", funcao: "nome", equipe: "tipo" };
    const valores: Record<string, string> = { servico: "'ordinario', '#2F8F5B'", escala: "'T', 'todos', 'todos'", guarnicao: "'Baixa'", funcao: "'Baixa'", equipe: "'adm'" };
    for (const t of ['servico', 'escala', 'modelo_guarnicao', 'funcao', 'equipe']) {
      const extra = (n: string) => (t === 'modelo_guarnicao' || t === 'funcao' ? `, ${valores[t]!.replace('Baixa', n)}` : `, ${valores[t]}`);
      const cols = (t === 'modelo_guarnicao' || t === 'funcao' ? '' : `, ${colunas[t]}`);
      const inserir = (u: string, n: string) => api.banco.query(`insert into ${t} (unidade_id, nome${cols}) values ($1, $2${t === 'modelo_guarnicao' || t === 'funcao' ? '' : extra(n)})`, [u, n]);
      await inserir(api.ids.gb, `Banco ${t}`);
      await expect(inserir(api.ids.secao, `BANCO ${t}`)).rejects.toThrow(textoDaRecusa(`Banco ${t}`, await nomeDaUnidade(api.ids.gb)));
      await expect(inserir(api.ids.raiz, `banco ${t}`)).rejects.toThrow(textoDaRecusa(`Banco ${t}`, await nomeDaUnidade(api.ids.gb)));
    }
  });

  it('subirDeDona: subir um item de dona para a unidade de cima, com um nome que uma de baixo já usa, é recusado', async () => {
    // na seção e na 2ª SB o mesmo nome é permitido (irmãs); subir uma delas para o 2º GB bate na outra
    await api.banco.query("insert into funcao (unidade_id, nome) values ($1, 'Função Subida'), ($2, 'FUNÇÃO SUBIDA')", [api.ids.secao, sb2]);
    const id = (await api.banco.query<{ id: string }>("select id from funcao where unidade_id = $1 and nome = 'Função Subida'", [api.ids.secao])).rows[0]!.id;
    await expect(api.banco.query('update funcao set unidade_id = $2 where id = $1', [id, api.ids.gb])).rejects.toThrow(/Já existe "FUNÇÃO SUBIDA" em .*, na mesma linha da árvore\. Escolha outro nome\./);
  });

  it('antigoNaoEConferidoDeNovo: um item antigo repetido não impede mudar outra coluna dele', async () => {
    // o trigger só olha para o nome e a dona: sem mudar nenhum dos dois, o update passa
    await api.banco.exec('alter table servico disable trigger nome_unico_na_linha');
    await api.banco.query("insert into servico (unidade_id, nome, tipo, cor) values ($1, 'Antigo Repetido', 'ordinario', '#2F8F5B'), ($2, 'Antigo Repetido', 'ordinario', '#2F8F5B')", [api.ids.raiz, api.ids.secao]);
    await api.banco.exec('alter table servico enable trigger nome_unico_na_linha');
    await api.banco.query("update servico set cor = '#2B7BB9' where nome = 'Antigo Repetido'");
    expect((await api.banco.query("select 1 from servico where nome = 'Antigo Repetido' and cor = '#2B7BB9'")).rows).toHaveLength(2);
  });
});

describe('a adaptação tem nome próprio (6.306)', () => {
  const adaptar = (id: string, tipo: string, corpo: Record<string, unknown> = {}) => api.pedir('admin', 'POST', `/api/${tipo}/${id}/adaptar`, { unidadeId: api.ids.secao, desde: somarMeses(atual, 1), ...corpo });
  const nomeDe = async (tabela: string, id: string) => (await api.banco.query<{ nome: string }>(`select nome from ${tabela} where id = $1`, [id])).rows[0]!.nome;

  it('adaptarGanhaNomeProprio: adaptar sem nome dá 201, com o nome da origem mais o rótulo da lotação da unidade', async () => {
    const origem = await idDe(await CADASTROS[0]!.criar(api.ids.gb, 'Origem Adaptada'));
    const r = await adaptar(origem, 'servicos');
    expect(r.status).toBe(201);
    expect(await nomeDe('servico', ((await r.json()) as { id: string }).id)).toBe('Origem Adaptada 1ª SB / 2º GB');
  });

  it('adaptarComONomeDaOrigemRecusa: o nome da origem está na mesma linha, e a recusa diz onde', async () => {
    const origem = await idDe(await CADASTROS[1]!.criar(api.ids.gb, 'Escala Adaptada'));
    const r = await adaptar(origem, 'escalas', { nome: 'escala adaptada' });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe(textoDaRecusa('Escala Adaptada', await nomeDaUnidade(api.ids.gb)));
  });

  it('adaptarServicoDoPapel: o serviço de nome Saldo também se adapta (a 6.307.3 tirou o fixo): sem nome no corpo, a cópia leva o da origem mais a unidade', async () => {
    const origem = await idDe(await CADASTROS[0]!.criar(api.ids.gb, 'Saldo'));
    const r = await adaptar(origem, 'servicos', {});
    expect(r.status).toBe(201);
    expect((await api.banco.query<{ nome: string }>('select nome from servico where id = $1', [((await r.json()) as { id: string }).id])).rows[0]!.nome).toMatch(/^Saldo /);
  });
});

describe('o que já está no banco não é conferido de novo (6.306)', () => {
  it('antigoSegueEditavel: um serviço antigo repetido na linha muda de cor, com o mesmo nome, pela rota', async () => {
    await api.banco.exec('alter table servico disable trigger nome_unico_na_linha');
    const alto = await api.banco.query<{ id: string }>("insert into servico (unidade_id, nome, tipo, cor) values ($1, 'Antigo Editável', 'ordinario', '#2F8F5B') returning id", [api.ids.raiz]);
    const baixo = await api.banco.query<{ id: string }>("insert into servico (unidade_id, nome, tipo, cor) values ($1, 'Antigo Editável', 'ordinario', '#2F8F5B') returning id", [api.ids.secao]);
    await api.banco.exec('alter table servico enable trigger nome_unico_na_linha');
    expect(alto.rows).toHaveLength(1);
    const r = await api.pedir('admin', 'PATCH', `/api/servicos/${baixo.rows[0]!.id}`, { nome: 'Antigo Editável', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#112233' });
    expect(r.status).toBe(200);
    // mudar só a caixa já é gravar o nome: confere a linha
    const caixa = await api.pedir('admin', 'PATCH', `/api/servicos/${baixo.rows[0]!.id}`, { nome: 'ANTIGO EDITÁVEL', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#112233' });
    expect(caixa.status).toBe(409);
  });
});

describe('a importação aponta a linha (6.306)', () => {
  const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
  const CAB_E = ['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS'];
  const CAB_V = ['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO'];
  const importar = async (abas: Record<string, (string | number)[][]>, caminho: string, confirmar = false, unidade = () => api.ids.secao, quem: 'admin' | 'escalante' = 'escalante') => {
    const r = await api.pedir(quem, 'POST', `/api/unidades/${unidade()}/importacao/${caminho}${confirmar ? '?confirmar=1' : ''}`, formulario(await planilha(abas)));
    expect(r.status).toBe(200);
    return (await r.json()) as { problemas: { aba: string; linha: number; mensagem: string }[]; novos: unknown[] };
  };
  const nada = async () => (await api.banco.query<{ n: number }>("select (select count(*) from servico where unidade_id = $1 and nome ilike 'Imp Serviço') + (select count(*) from escala where unidade_id = $1 and nome ilike 'Imp Escala') + (select count(*) from modelo_guarnicao where unidade_id = $1 and nome ilike 'Imp Guarnição') as n", [api.ids.gb])).rows[0]!.n;

  it('importacaoApontaALinha: serviço, escala e guarnição novos com o nome de um de baixo (que a unidade não enxerga; o de cima é ligado, 6.306.1) voltam como linha com problema, e nada é gravado', async () => {
    await CADASTROS[0]!.criar(api.ids.secao, 'Imp Serviço');
    await CADASTROS[1]!.criar(api.ids.secao, 'Imp Escala');
    await CADASTROS[2]!.criar(api.ids.secao, 'Imp Guarnição');
    const sb = await nomeDaUnidade(api.ids.secao);
    const doGb = (nome: string) => textoDaRecusa(nome, sb);

    const a = await importar({ TURNOS: [CAB_T, ['Imp Serviço', 'A', '08:00', '20:00', 12, 'Diária', '']], ESCALAS: [CAB_E, ['Imp Escala', 'Imp Serviço', '', 'TODOS', 'TODOS']], 'GUARNIÇÕES POR ESCALA': [CAB_V] }, 'servicos-escalas', true, () => api.ids.gb, 'admin');
    expect(a.problemas).toContainEqual({ aba: 'TURNOS', linha: 2, mensagem: doGb('Imp Serviço'), solucao: expect.any(String) });
    expect(a.problemas.some((p) => p.aba === 'ESCALAS' && p.linha === 2)).toBe(true);

    const so = await importar({ TURNOS: [CAB_T, ['Imp Outro', 'A', '08:00', '20:00', 12, 'Diária', '']], ESCALAS: [CAB_E, ['imp escala', 'Imp Outro', '', 'TODOS', 'TODOS']], 'GUARNIÇÕES POR ESCALA': [CAB_V] }, 'servicos-escalas', true, () => api.ids.gb, 'admin');
    expect(so.problemas).toContainEqual({ aba: 'ESCALAS', linha: 2, mensagem: doGb('Imp Escala'), solucao: expect.any(String) });

    const CAB_G = ['VIGÊNCIA', 'GUARNIÇÃO', 'VIATURA', 'TIPO', 'ATIVAR', 'PRIORIDADE', 'CNH', 'FUNÇÃO', 'MÍNIMO', 'MÁXIMO'];
    const g = await importar({ 'GUARNIÇÕES': [CAB_G, ['', 'imp guarnição', '', '', 'SIM', 1, '', 'Imp Função Livre', 1, 1]] }, 'guarnicoes', true, () => api.ids.gb, 'admin');
    expect(g.problemas).toContainEqual({ aba: 'GUARNIÇÕES', linha: 2, mensagem: doGb('Imp Guarnição'), solucao: expect.any(String) });
    expect(await nada()).toBe(0);
  });

  it('importacaoServicoBarrado: a escala nova que pede o serviço barrado também fica de fora, sem erro do sistema', async () => {
    await CADASTROS[0]!.criar(api.ids.secao, 'Imp Serviço Barrado');
    const r = await importar({ TURNOS: [CAB_T, ['Imp Serviço Barrado', 'A', '08:00', '20:00', 12, 'Diária', '']], ESCALAS: [CAB_E, ['Imp Escala Pede', 'Imp Serviço Barrado', '', 'TODOS', 'TODOS']], 'GUARNIÇÕES POR ESCALA': [CAB_V] }, 'servicos-escalas', true, () => api.ids.gb, 'admin');
    expect(r.problemas.map((p) => `${p.aba}:${p.linha}`)).toEqual(['TURNOS:2', 'ESCALAS:2']);
    expect((await api.banco.query("select 1 from escala where unidade_id = $1 and nome = 'Imp Escala Pede'", [api.ids.gb])).rows).toHaveLength(0);
  });

  it('importacaoFuncaoDeBaixo: a função nova da planilha com o nome de uma função de baixo é problema na linha (o catálogo só enxerga para cima)', async () => {
    await CADASTROS[3]!.criar(api.ids.secao, 'Imp Função Baixa');
    const CAB_G = ['VIGÊNCIA', 'GUARNIÇÃO', 'VIATURA', 'TIPO', 'ATIVAR', 'PRIORIDADE', 'CNH', 'FUNÇÃO', 'MÍNIMO', 'MÁXIMO'];
    const g = await importar({ 'GUARNIÇÕES': [CAB_G, ['', 'Imp Nova Alta', '', '', 'SIM', 1, '', 'imp função baixa', 1, 1]] }, 'guarnicoes', true, () => api.ids.gb, 'admin');
    expect(g.problemas).toContainEqual({ aba: 'GUARNIÇÕES', linha: 2, mensagem: textoDaRecusa('Imp Função Baixa', await nomeDaUnidade(api.ids.secao)), solucao: expect.any(String) });
    expect((await api.banco.query('select 1 from modelo_guarnicao where nome = $1', ['Imp Nova Alta'])).rows).toHaveLength(0);
  });

  it('funcaoDeBaixoRecusada: criar pela rota uma função no GB com o nome de uma da 1ª SB é recusado (a rota só olhava para cima)', async () => {
    await CADASTROS[3]!.criar(api.ids.secao, 'Imp Função Embaixo');
    const r = await CADASTROS[3]!.criar(api.ids.gb, 'imp função embaixo');
    expect([r.status, ((await r.json()) as { erro: string }).erro]).toEqual([409, textoDaRecusa('Imp Função Embaixo', await nomeDaUnidade(api.ids.secao))]);
  });
});

describe('o espelho do Laboratório tem a mesma regra (6.306)', () => {
  it('espelhoRecusa: no esquema do Laboratório, a mesma linha recusa o nome repetido e as irmãs podem', async () => {
    const b = await bancoComEspelho();
    try {
      const raiz = (await b.query<{ id: string }>('select id from laboratorio.unidade where mae_id is null')).rows[0]!.id;
      const filhas = (await b.query<{ id: string }>("select id from laboratorio.unidade where sigla in ('1ª SB', '2ª SB') order by sigla")).rows.map((r) => r.id);
      expect(filhas).toHaveLength(2);
      await b.transacao(async (tx) => {
        await tx.exec('set local search_path to laboratorio, public');
        await tx.query("insert into funcao (unidade_id, nome) values ($1, 'Função do Espelho')", [raiz]);
        await tx.exec('savepoint repetida');
        await expect(tx.query("insert into funcao (unidade_id, nome) values ($1, 'FUNÇÃO DO ESPELHO')", [filhas[0]])).rejects.toThrow(/Já existe "Função do Espelho" em .+, na mesma linha da árvore\./);
        await tx.exec('rollback to savepoint repetida');
        await tx.query("insert into funcao (unidade_id, nome) values ($1, 'Só das Filhas'), ($2, 'só das filhas')", [filhas[0], filhas[1]]);
      });
    } finally {
      await b.fechar();
    }
  }, 120_000);
});
