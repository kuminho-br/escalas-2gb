import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.306 (etapa 4 da herança, spec 5.3): o nome de serviço, escala, guarnição, função e equipe é único na LINHA da árvore (a unidade, as de cima e as de baixo), sem diferenciar a
// caixa nem os espaços nas pontas. Árvore fictícia da carga de teste: CBMPE (raiz) › 2º GB › 1ª SB e 2ª SB (irmãs). Dados fictícios (D7).
let api: ApiDeTeste;
let sb2: string;
const atual = hojeRecife().slice(0, 7);

beforeAll(async () => {
  api = await montarApi();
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
    for (const t of ['servico', 'escala', 'guarnicao', 'funcao', 'equipe']) {
      const extra = (n: string) => (t === 'guarnicao' || t === 'funcao' ? `, ${valores[t]!.replace('Baixa', n)}` : `, ${valores[t]}`);
      const cols = (t === 'guarnicao' || t === 'funcao' ? '' : `, ${colunas[t]}`);
      const inserir = (u: string, n: string) => api.banco.query(`insert into ${t} (unidade_id, nome${cols}) values ($1, $2${t === 'guarnicao' || t === 'funcao' ? '' : extra(n)})`, [u, n]);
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
