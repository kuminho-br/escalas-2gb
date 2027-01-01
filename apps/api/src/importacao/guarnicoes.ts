// Importação da aba GUARNIÇÕES (leitura como cadastro_guarnicoes.js do protótipo, via resolverGuarnicoes).
import {
  LIMITE_NOME,
  LIMITE_TIPO_VIATURA,
  LIMITE_VIATURA,
  mesPorExtenso,
  Nome,
  Prioridade,
  QuantidadeDeMilitares,
  VersaoGuarnicao,
  type ItemPrevia,
  type ProblemaImportacao,
  type VersaoSalva,
} from 'contratos';
import { cadgVigencia, categoriasCnh, CNH_HABILITA, normalizar, resolverGuarnicoes, type LinhaGuarnicao as LinhaDaAba } from 'dominio';
import { diferencasDeVersao, versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { candidatos, encobrir } from '../cadastros/heranca.ts';
import { funcoesVisiveis, gravarVersao, versoesDasGuarnicoes } from '../cadastros/guarnicoes.ts';
import { nomesNaLinha, textoDoNomeNaLinha } from '../cadastros/nome-na-linha.ts';
import { coluna, lerMes } from './planilha.ts';
import type { ColunaModelo, Importador } from './tipos.ts';

const ABA = 'GUARNIÇÕES';

const COLUNAS = {
  vigencia: { rotulo: 'VIGÊNCIA', obrigatoria: false, ajuda: 'Mês a partir do qual a linha vale (aaaa-mm ou mm/aaaa). Vazio vale desde a criação da seção.' },
  guarnicao: { rotulo: 'GUARNIÇÃO', obrigatoria: true, ajuda: 'Nome da guarnição.' },
  viatura: { rotulo: 'VIATURA', obrigatoria: false, ajuda: 'Sigla da viatura. Só informativa: não muda as vagas.' },
  tipo: { rotulo: 'TIPO', obrigatoria: false, ajuda: 'Tipo da viatura (ex.: Auto Resgate). Só informativo.' },
  ativar: { rotulo: 'ATIVAR', obrigatoria: false, ajuda: 'SIM se a guarnição entra na escala. Vazio vale SIM.', opcoes: ['SIM', 'NÃO'] },
  prioridade: { rotulo: 'PRIORIDADE', obrigatoria: false, ajuda: 'Ordem de ativação: 1 primeiro. Vazio vai por último.' },
  cnh: { rotulo: 'CNH', obrigatoria: false, ajuda: 'Categoria exigida de quem ocupa a função (ex.: D). Com mais de uma, vale a que as outras habilitam (C/D vira C).' },
  funcao: { rotulo: 'FUNÇÃO', obrigatoria: true, ajuda: 'Função na guarnição (ex.: Motorista). Função nova é criada no catálogo da seção.' },
  minimo: { rotulo: 'MÍNIMO', obrigatoria: false, ajuda: 'Vagas obrigatórias da função. Vazio vale 0.' },
  maximo: { rotulo: 'MÁXIMO', obrigatoria: false, ajuda: 'Máximo de militares na função. Vazio vale igual ao mínimo; 0 retira a função naquela vigência; "sem limite" deixa a função aberta.' },
} satisfies Record<string, ColunaModelo>;

type Versao = VersaoSalva & { redundante?: boolean };
type ParaGravar = { nome: string; existenteId: string | null; versoes: Versao[] };
type Plano = { funcoesNovas: string[]; guarnicoes: ParaGravar[] };

/** Uma categoria só: a que todas as outras habilitam pela hierarquia (['C','D'] vira C); senão conflito. */
export function cnhUnica(cats: string[]): { cnh: string | null } | { conflito: true } {
  if (cats.length === 0) return { cnh: null };
  const alvo = cats.find((c) => cats.every((o) => o === c || CNH_HABILITA[o]?.includes(c)));
  return alvo ? { cnh: alvo } : { conflito: true };
}

const capitaliza = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** 'GUARNIÇÕES, linha 5 (Nome, Função): texto (B58, RN-12) ...' -> linha 5, 'Nome: texto ...'. */
function problemaDoAviso(aviso: string): ProblemaImportacao {
  const m = /^GUARNIÇÕES, linha (\d+)(?: \(([^)]*)\))?:?\s*(.*)$/s.exec(aviso);
  const limpo = (t: string) => t.replace(/\s*\([^()]*\b(?:B\d{2}|RN-\d+)\b[^()]*\)/g, '');
  const linha = m ? Number(m[1]) : 1;
  const nome = m?.[2]?.split(',')[0]?.trim();
  const resto = limpo(m ? m[3]! : aviso);
  return { aba: ABA, linha, mensagem: nome ? `${nome}: ${resto}` : capitaliza(resto), solucao: 'Corrija a linha na planilha e importe de novo.' };
}

/** Prioridade e tamanhos que o contrato da guarnição recusa, cada um com a linha da planilha e a mensagem do contrato como solução. */
function recusasDoContrato(
  nome: string,
  chave: string,
  prioridade: number | null,
  composicao: { funcao: string; minimo: number; maximo: number | null }[],
  linhas: LinhaDaAba[],
): { linha: number; mensagem: string; solucao: string }[] {
  const achados: { linha: number; mensagem: string; solucao: string }[] = [];
  const daGuarnicao = linhas.filter((l) => normalizar(l.guarnicao) === chave);
  const pr = Prioridade.safeParse(prioridade);
  if (!pr.success) {
    const linha = daGuarnicao.find((l) => String(l.prioridade ?? '') !== '')?.linha ?? daGuarnicao[0]?.linha ?? 1;
    achados.push({ linha, mensagem: `Prioridade "${prioridade}" de ${nome}`, solucao: pr.error.issues[0]!.message });
  }
  for (const f of composicao) {
    const linha = daGuarnicao.find((l) => normalizar(l.funcao) === normalizar(f.funcao))?.linha ?? daGuarnicao[0]?.linha ?? 1;
    for (const [rotulo, valor] of [['Mínimo', f.minimo], ['Máximo', f.maximo]] as const) {
      // o máximo nulo é a função sem limite (6.134): não há número para conferir
      if (valor === null) continue;
      const q = QuantidadeDeMilitares.safeParse(valor);
      if (!q.success) achados.push({ linha, mensagem: `${rotulo} "${valor}" de ${nome}`, solucao: q.error.issues[0]!.message });
    }
  }
  return achados;
}

export const importadorGuarnicoes: Importador<Plano> = {
  abas: [ABA],
  arquivoInteiro: true,

  modelo: {
    abas: [{ nome: ABA, colunas: Object.values(COLUNAS) }],
    async valores({ tx, unidadeId }) {
      const funcoes = await funcoesVisiveis(tx, unidadeId);
      const guarnicoes = (await tx.query<{ nome: string }>('select nome from modelo_guarnicao where unidade_id = $1 order by nome', [unidadeId])).rows;
      return [
        { titulo: 'Funções cadastradas (coluna FUNÇÃO)', itens: funcoes.length ? funcoes.map((f) => (f.herdada ? `${f.nome} (${f.unidadeSigla})` : f.nome)) : ['Ainda não há funções: a importação cria as que aparecerem na coluna FUNÇÃO.'] },
        { titulo: 'Guarnições já cadastradas (coluna GUARNIÇÃO)', itens: guarnicoes.length ? guarnicoes.map((g) => g.nome) : ['Nenhuma ainda.'] },
      ];
    },
  },

  async planejar(abas, { tx, unidadeId, hoje }) {
    const aba = abas[ABA]!;
    const c = Object.fromEntries(Object.entries(COLUNAS).map(([k, v]) => [k, coluna(aba, v.rotulo)])) as Record<keyof typeof COLUNAS, number>;
    const problemas: ProblemaImportacao[] = [];
    const avisos: string[] = [];
    const vazio = { previa: { novos: [], alterados: [], iguais: 0, problemas, avisos }, plano: { funcoesNovas: [], guarnicoes: [] } };
    for (const [falta, rotulo] of [[c.guarnicao, COLUNAS.guarnicao.rotulo], [c.funcao, COLUNAS.funcao.rotulo]] as const) {
      if (falta < 0) problemas.push({ aba: ABA, linha: 1, mensagem: `Falta a coluna ${rotulo}.`, solucao: 'Use o modelo desta tela.' });
    }
    if (problemas.length) return vazio;

    const pega = (cel: string[], i: number) => (i < 0 ? '' : (cel[i] ?? '').trim());
    // a vigência passa pelo leitor único: o que não se lê (ou o ano 0000) vira problema e a linha fica de fora
    const linhas: LinhaDaAba[] = [];
    /** guarnições com alguma linha grande demais: a guarnição é montada juntando as linhas (uma por função), então pular só uma deixaria o resto entrar incompleto */
    const deFora = new Map<string, string>();
    /** funções que o sistema já tem (da unidade e das de cima): o limite de tamanho vale só para a função nova */
    const conhecidas = new Set((await funcoesVisiveis(tx, unidadeId)).map((f) => f.chave));
    for (const l of aba.linhas) {
      const bruta = pega(l.celulas, c.vigencia);
      const vigencia = lerMes(bruta);
      if (vigencia === null) {
        problemas.push({ aba: ABA, linha: l.linha, mensagem: `Vigência "${bruta}" de ${pega(l.celulas, c.guarnicao) || '(vazia)'}`, solucao: 'Use aaaa-mm ou mm/aaaa na coluna VIGÊNCIA.' });
        continue;
      }
      // nome, sigla e tipo da viatura passam pelos esquemas do contrato (os mesmos da tela): o que passa do limite vira problema e a linha fica de fora
      const nome = pega(l.celulas, c.guarnicao);
      const grandes = [
        { rotulo: 'Nome da guarnição', valor: nome, esquema: Nome, limite: LIMITE_NOME },
        { rotulo: `Viatura de ${nome}`, valor: pega(l.celulas, c.viatura), esquema: VersaoGuarnicao.shape.viatura, limite: LIMITE_VIATURA },
        { rotulo: `Tipo da viatura de ${nome}`, valor: pega(l.celulas, c.tipo), esquema: VersaoGuarnicao.shape.tipoViatura, limite: LIMITE_TIPO_VIATURA },
        // a função nova é criada com o nome da planilha, e a tela de Funções recusa o que passa do limite (6.226)
        { rotulo: `Função de ${nome}`, valor: conhecidas.has(normalizar(pega(l.celulas, c.funcao))) ? '' : pega(l.celulas, c.funcao), esquema: Nome, limite: LIMITE_NOME },
      ].filter((x) => x.valor !== '' && !x.esquema.safeParse(x.valor).success);
      if (grandes.length) {
        for (const g of grandes) problemas.push({ aba: ABA, linha: l.linha, mensagem: `${g.rotulo} grande demais: ${g.valor.length} caracteres`, solucao: `Encurte para até ${g.limite} caracteres.` });
        deFora.set(normalizar(nome), nome);
        continue;
      }
      linhas.push({
        linha: l.linha,
        vigencia,
        guarnicao: nome,
        viatura: pega(l.celulas, c.viatura),
        tipo: pega(l.celulas, c.tipo),
        ativar: pega(l.celulas, c.ativar),
        prioridade: pega(l.celulas, c.prioridade),
        cnh: pega(l.celulas, c.cnh),
        funcao: pega(l.celulas, c.funcao),
        minimo: pega(l.celulas, c.minimo),
        maximo: pega(l.celulas, c.maximo),
      });
    }

    // a guarnição com linha com problema fica inteira de fora, como estava no sistema (nada de função apagada por uma linha que não entrou)
    for (let i = linhas.length - 1; i >= 0; i--) if (deFora.has(normalizar(linhas[i]!.guarnicao))) linhas.splice(i, 1);
    for (const nome of deFora.values()) avisos.push(`${nome.length > 60 ? `${nome.slice(0, 57)}…` : nome}: ficou de fora até as linhas com problema serem corrigidas.`);

    const criacao = (await tx.query<{ mes: string }>("select to_char(desde, 'YYYY-MM') as mes from unidade where id = $1", [unidadeId])).rows[0]!.mes;
    const meses = new Set<string>([criacao]);
    for (const l of linhas) {
      const v = cadgVigencia(l.vigencia);
      if (l.guarnicao && v.ok && v.valor) meses.add(v.valor);
    }

    // estado de cada guarnição em cada vigência; a igual à anterior da própria planilha é redundante (só vale se o sistema já tem versão nesse mês)
    const vistos = new Set<string>();
    const doAviso: ProblemaImportacao[] = [];
    const porGuarnicao = new Map<string, { nome: string; versoes: Versao[] }>();
    const conflitos = new Set<string>();
    const zerados = new Set<string>();
    for (const mes of [...meses].sort()) {
      const res = resolverGuarnicoes(linhas, mes);
      for (const a of res.avisos) {
        const p = problemaDoAviso(a);
        const k = `${p.linha}|${p.mensagem}`;
        if (!vistos.has(k)) {
          vistos.add(k);
          doAviso.push(p);
        }
      }
      for (const g of res.guarnicoes) {
        const chave = normalizar(g.id);
        const composicao = g.funcoes.map((f) => {
          const cat = categoriasCnh(f.cnh.join(','));
          const unica = cnhUnica(cat.categorias);
          let cnhExigida: string | null = null;
          if ('conflito' in unica) {
            const k = `${chave}|${normalizar(f.funcao)}|${cat.categorias.join('/')}`;
            if (!conflitos.has(k)) {
              conflitos.add(k);
              const primeira = linhas.find((l) => normalizar(l.guarnicao) === chave && normalizar(l.funcao) === normalizar(f.funcao) && String(l.cnh ?? '') !== '');
              problemas.push({
                aba: ABA,
                linha: primeira?.linha ?? 1,
                mensagem: `CNH "${cat.categorias.join('/')}" não cabe numa categoria só (${g.id}, ${f.funcao}).`,
                solucao: 'Escolha a categoria na tela de Guarnições.',
              });
            }
          } else cnhExigida = unica.cnh;
          // máximo vazio vale o mínimo; "sem limite" (6.134) deixa a função aberta, de máximo nulo
          const maximo = f.semLimite ? null : (f.maximo ?? f.minimo);
          if (maximo === 0) zerados.add(`${g.id}: ${f.funcao} ficou de 0 a 0 militares; confira MÍNIMO e MÁXIMO.`);
          return { funcaoId: '', funcao: f.funcao, minimo: f.minimo, maximo, cnhExigida };
        });
        // os limites do contrato valem também aqui: o que a planilha traz, a tela precisa conseguir salvar de novo
        const recusas = recusasDoContrato(g.id, chave, g.prioridade, composicao, linhas);
        if (recusas.length) {
          for (const r of recusas) {
            const k = `${r.linha}|${r.mensagem}`;
            if (!vistos.has(k)) {
              vistos.add(k);
              problemas.push({ aba: ABA, ...r });
            }
          }
          continue;
        }
        const versao: Versao = { vigencia: mes, viatura: g.viatura || null, tipoViatura: g.tipo || null, prioridade: g.prioridade, ativa: g.ativar, composicao };
        const entrada = porGuarnicao.get(chave) ?? { nome: g.id, versoes: [] };
        porGuarnicao.set(chave, entrada);
        const anterior = entrada.versoes[entrada.versoes.length - 1] ?? null;
        versao.redundante = Boolean(anterior) && diferencasDeVersao(anterior, versao).length === 0;
        entrada.versoes.push(versao);
      }
    }
    problemas.push(...doAviso);
    problemas.sort((a, b) => a.linha - b.linha);

    // contra o que já está no sistema
    const existentes = (await tx.query<{ id: string; nome: string }>('select id, nome from modelo_guarnicao where unidade_id = $1', [unidadeId])).rows;
    const porChave = new Map(existentes.map((g) => [normalizar(g.nome), g]));
    const doSistema = await versoesDasGuarnicoes(tx, existentes.map((g) => g.id));

    const novos: ItemPrevia[] = [];
    const alterados: ItemPrevia[] = [];
    const plano: Plano = { funcoesNovas: [], guarnicoes: [] };
    let iguais = 0;
    // 6.306: os nomes novos (de guarnição e de função) contra a linha da árvore, numa consulta para cada cadastro
    // 6.306.1: a guarnição que a unidade herda de cima, pelo nome, liga a ela ("em vigor" é no mês mais recente entre hoje e a planilha): conta como igual, com aviso, e nada é gravado (nem versão, nem função)
    const herdadas = new Map(encobrir(await candidatos(tx, 'modelo_guarnicao', unidadeId, [hoje.slice(0, 7), ...meses].sort().at(-1))).filter((i) => i.herdadoDe !== null && !porChave.has(normalizar(i.nome))).map((i) => [normalizar(i.nome), i] as const));
    // 6.306.1.1: o aviso só sai quando as versões da planilha diferem das de cima no mês delas (uma consulta, só das herdadas que a planilha cita)
    const versoesDasHerdadas = await versoesDasGuarnicoes(tx, [...porGuarnicao.keys()].flatMap((k) => herdadas.get(k)?.id ?? []));
    const guarnicoesNaLinha = await nomesNaLinha(tx, 'modelo_guarnicao', unidadeId, [...porGuarnicao].filter(([k]) => !porChave.has(k) && !herdadas.has(k)).map(([, g]) => g.nome));
    const funcoesNaLinha = await nomesNaLinha(tx, 'funcao', unidadeId, [...porGuarnicao.values()].flatMap((g) => g.versoes.flatMap((v) => v.composicao.map((f) => f.funcao))).filter((f) => !conhecidas.has(normalizar(f))));
    const funcoesBarradas = new Set<string>();
    for (const [chave, g] of porGuarnicao) {
      const ex = porChave.get(chave);
      let paraGravar: Versao[];
      const herdada = ex ? undefined : herdadas.get(chave);
      if (herdada) {
        const deCima = versoesDasHerdadas.get(herdada.id) ?? [];
        // só se compara o que vale: a versão da planilha em vigor hoje (a vigência vazia vale desde a criação da seção) no mês de hoje, e cada versão futura no mês dela; sem versão de cima nesse mês, vale a primeira de cima
        const mesHoje = hoje.slice(0, 7);
        const emVigorHoje = versaoNoMes(g.versoes, mesHoje);
        const primeiraDeCima = [...deCima].sort((x, y) => x.vigencia.localeCompare(y.vigencia))[0] ?? null;
        const difere = g.versoes.some((v) => {
          if (v !== emVigorHoje && (v.vigencia <= mesHoje || v.redundante)) return false;
          const atual = versaoNoMes(deCima, v.vigencia > mesHoje ? v.vigencia : mesHoje) ?? primeiraDeCima;
          return atual !== null && diferencasDeVersao(atual, v).length > 0;
        });
        if (difere) avisos.push(`Guarnição ${g.nome}: é herdada de ${herdada.herdadoDe}; a composição da planilha não muda o cadastro de lá.`);
        iguais++;
        continue;
      }
      if (!ex) {
        // 6.306: o nome novo não pode existir na linha da árvore: é problema na linha da planilha, e nada é gravado
        const naLinha = guarnicoesNaLinha.get(g.nome);
        if (naLinha) {
          problemas.push({ aba: ABA, linha: linhas.find((l) => normalizar(l.guarnicao) === chave)?.linha ?? 1, mensagem: textoDoNomeNaLinha(naLinha), solucao: 'Troque o nome na coluna GUARNIÇÃO por um que não exista na mesma linha da árvore.' });
          continue;
        }
        paraGravar = g.versoes.filter((v) => !v.redundante);
        novos.push({ chave: g.nome, descricao: paraGravar.length > 1 ? `${g.nome} (${paraGravar.length} versões)` : g.nome });
      } else {
        const noSistema = doSistema.get(ex.id)!;
        const mudancas: string[] = [];
        paraGravar = [];
        for (const v of g.versoes) {
          const atual = noSistema.find((s) => s.vigencia === v.vigencia);
          if (!atual && v.redundante) continue;
          if (!atual) {
            mudancas.push(`${mesPorExtenso(v.vigencia)}: nova versão`);
            paraGravar.push(v);
            continue;
          }
          const dif = diferencasDeVersao(atual, v);
          if (dif.length) {
            mudancas.push(...dif.map((d) => `${mesPorExtenso(v.vigencia)}: ${d}`));
            paraGravar.push(v);
          }
        }
        if (mudancas.length) alterados.push({ chave: g.nome, descricao: g.nome, mudancas });
        else iguais++;
      }
      if (!paraGravar.length) continue;
      // 6.306: o catálogo só enxerga para cima; uma função nova com o nome de uma de baixo repetiria o nome na linha. É problema na linha, e a guarnição que a usa fica de fora (sem a função, ela não se grava)
      let barrada = false;
      for (const v of paraGravar) {
        for (const f of v.composicao) {
          const k = normalizar(f.funcao);
          const naLinha = conhecidas.has(k) ? undefined : funcoesNaLinha.get(f.funcao);
          if (!naLinha) continue;
          barrada = true;
          if (!funcoesBarradas.has(k)) {
            funcoesBarradas.add(k);
            problemas.push({ aba: ABA, linha: linhas.find((l) => normalizar(l.funcao) === k)?.linha ?? 1, mensagem: textoDoNomeNaLinha(naLinha), solucao: 'Troque o nome na coluna FUNÇÃO por um que não exista na mesma linha da árvore.' });
          }
        }
      }
      if (barrada) continue;
      for (const v of paraGravar) {
        for (const f of v.composicao) {
          const k = normalizar(f.funcao);
          if (!conhecidas.has(k)) {
            conhecidas.add(k);
            plano.funcoesNovas.push(f.funcao);
          }
        }
      }
      plano.guarnicoes.push({ nome: g.nome, existenteId: ex?.id ?? null, versoes: paraGravar });
    }

    problemas.sort((a, b) => a.linha - b.linha);
    if (plano.funcoesNovas.length) avisos.push(`Funções novas: ${plano.funcoesNovas.join(', ')}.`);
    avisos.push(...zerados);
    return { previa: { novos, alterados, iguais, problemas, avisos }, plano };
  },

  async aplicar(plano, { tx, unidadeId }) {
    for (const nome of plano.funcoesNovas) await tx.query('insert into funcao (unidade_id, nome) values ($1, $2)', [unidadeId, nome]);
    const ids = new Map((await funcoesVisiveis(tx, unidadeId)).map((f) => [f.chave, f.id]));
    for (const g of plano.guarnicoes) {
      const id = g.existenteId ?? (await tx.query<{ id: string }>('insert into modelo_guarnicao (unidade_id, nome) values ($1, $2) returning id', [unidadeId, g.nome])).rows[0]!.id;
      for (const v of g.versoes) {
        const versao: VersaoGuarnicao = {
          viatura: v.viatura,
          tipoViatura: v.tipoViatura,
          prioridade: v.prioridade,
          ativa: v.ativa,
          composicao: v.composicao.map((f) => ({
            funcaoId: ids.get(normalizar(f.funcao))!,
            minimo: f.minimo,
            maximo: f.maximo,
            cnhExigida: f.cnhExigida as VersaoGuarnicao['composicao'][number]['cnhExigida'],
          })),
        };
        await gravarVersao(tx, id, v.vigencia, versao);
      }
    }
    return plano.guarnicoes.length;
  },
};
