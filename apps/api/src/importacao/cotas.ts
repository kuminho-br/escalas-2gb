// Importação da aba COTAS (cotas das operações por mês), lida como lerCotas_ do protótipo. A regra nova: a cota
// aponta direto para o serviço (PJES ou diária), e a operação deixa de existir como campo (adendo do design).
import { mesParaData, mesPorExtenso, type ItemPrevia, type ProblemaImportacao } from 'contratos';
import { normalizar, servicoDaOperacao } from 'dominio';
import { coluna, lerMes } from './planilha.ts';
import type { ColunaModelo, Importador } from './tipos.ts';
import { chaveDaCotaSql, fixoDaCadeiaSql } from '../cadastros/chave-da-cota.ts';
import { lerContaDasCotas } from '../cadastros/cota-do-servico.ts';

const ABA = 'COTAS';
const MAX_QUANTIDADE = 10000;
const MAX_PRIORIDADE = 1000;

const COLUNAS = {
  mes: { rotulo: 'MÊS', obrigatoria: true, ajuda: 'Mês da cota (aaaa-mm ou mm/aaaa).' },
  sb: { rotulo: 'SB', obrigatoria: false, ajuda: 'Seção que recebe a cota. Vazio vale esta seção; a linha de outra seção é pulada.' },
  operacao: { rotulo: 'OPERAÇÃO', obrigatoria: false, ajuda: 'Operação: o nome do serviço, o atributo operação dele ou o nome de uma escala com um serviço só. Use quando não preencher SERVIÇO.' },
  servico: { rotulo: 'SERVIÇO', obrigatoria: false, ajuda: 'Serviço PJES ou diária que paga a cota. Vale mais que a OPERAÇÃO. Preencha SERVIÇO ou OPERAÇÃO.' },
  quantidade: { rotulo: 'QUANTIDADE', obrigatoria: true, ajuda: `Vagas da cota: número inteiro de 1 a ${MAX_QUANTIDADE}. Zero é ignorado, com aviso.` },
  prioridade: { rotulo: 'PRIORIDADE', obrigatoria: false, ajuda: `1 é preenchida primeiro (até ${MAX_PRIORIDADE}). Vazio segue a ordem das linhas do mês.` },
} satisfies Record<string, ColunaModelo>;

type Linha = { linha: number; mes: string; servicoId: string; servico: string; dona: string; daCadeia: boolean; quantidade: number; prioridade: number; vale: string; prioridadeEscrita: number | null };
type Plano = { novas: Linha[]; alteradas: { id: string; quantidade: number; prioridade: number }[] };

/**
 * O problema da linha cujo serviço dá no mesmo serviço em vigor de outra cota do mês (6.178.1): a frase da tela Cotas (6.218), partida na mensagem e na solução da linha:
 * "Já existe uma cota de JES (DInter/1) em janeiro de 2027, que vale para o mesmo serviço que JES (2ª SB). Aumente a quantidade dela." A importação faz o que a tela faria com a mesma linha.
 */
const jaTemOutra = (outra: { servico: string; dona: string }, nova: { servico: string; dona: string }, mes: string, solucao = 'Aumente a quantidade dela.') => ({
  mensagem: `Já existe uma cota de ${outra.servico} (${outra.dona}) em ${mesPorExtenso(mes)}, que vale para o mesmo serviço que ${nova.servico} (${nova.dona})`,
  solucao,
});

const pega = (cel: string[], i: number) => (i < 0 ? '' : (cel[i] ?? '').trim());

export const importadorCotas: Importador<Plano> = {
  abas: [ABA],

  modelo: {
    abas: [{ nome: ABA, colunas: Object.values(COLUNAS) }],
    async valores({ tx, unidadeId }) {
      // os da unidade e os fixos das unidades de cima (o JES da DInter/1 vale para a 2ª SB, 6.218); com o mesmo nome, o mais próximo
      const { rows } = await tx.query<{ nome: string; tipo: string; operacao: string | null }>(
        `select distinct on (lower(btrim(nome))) nome, tipo, operacao from (
           select s.nome, s.tipo, s.operacao, nlevel(d.caminho) as fundo from servico s join unidade d on d.id = s.unidade_id join unidade u on u.id = $1
            where s.tipo <> 'ordinario' and s.ativo and (s.unidade_id = $1 or (s.fixo and d.caminho @> u.caminho))
         ) x order by lower(btrim(nome)), fundo desc`,
        [unidadeId],
      );
      rows.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return [
        {
          titulo: 'Serviços PJES e diária (coluna SERVIÇO)',
          itens: rows.length
            ? rows.map((s) => `${s.nome} (${s.tipo === 'pjes' ? 'PJES' : 'diária'}${s.operacao ? `, operação ${s.operacao}` : ''})`)
            : ['Ainda não há: cadastre na tela de Turnos (ou importe as abas TURNOS e ESCALAS).'],
        },
      ];
    },
  },

  async planejar(abas, { tx, unidadeId }) {
    const aba = abas[ABA]!;
    const c = Object.fromEntries(Object.entries(COLUNAS).map(([k, v]) => [k, coluna(aba, v.rotulo)])) as Record<keyof typeof COLUNAS, number>;
    const problemas: ProblemaImportacao[] = [];
    const avisos: string[] = [];
    const novos: ItemPrevia[] = [];
    const alterados: ItemPrevia[] = [];
    const vazio = { previa: { novos, alterados, iguais: 0, problemas, avisos }, plano: { novas: [], alteradas: [] } };
    for (const [falta, rotulo] of [[c.mes, COLUNAS.mes.rotulo], [c.quantidade, COLUNAS.quantidade.rotulo]] as const) {
      if (falta < 0) problemas.push({ aba: ABA, linha: 1, mensagem: `Falta a coluna ${rotulo}.`, solucao: 'Use o modelo desta tela.' });
    }
    if (c.servico < 0 && c.operacao < 0) problemas.push({ aba: ABA, linha: 1, mensagem: 'Falta a coluna SERVIÇO (ou OPERAÇÃO).', solucao: 'Use o modelo desta tela.' });
    if (problemas.length) return vazio;

    const sigla = (await tx.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0]!.sigla;
    // os serviços da unidade e os fixos das unidades de cima (6.218, a mesma regra da tela Cotas, 6.211): o fixo de uma unidade fora da cadeia nunca entra. Do mais próximo ao mais distante: com o mesmo
    // nome, vale o da unidade (ou o da de baixo mais perto), como a chave da cota.
    const servicos = (
      await tx.query<{ id: string; nome: string; tipo: string; operacao: string | null; ativo: boolean; fixo: boolean; proprio: boolean; dona: string; da_cadeia: boolean }>(
        `select s.id, s.nome, s.tipo, s.operacao, s.ativo, s.fixo, (s.unidade_id = $1) as proprio, d.sigla as dona, (${fixoDaCadeiaSql('s.id', '$1::uuid')}) is not null as da_cadeia from servico s join unidade d on d.id = s.unidade_id join unidade u on u.id = $1
          where s.unidade_id = $1 or (s.fixo and d.caminho @> u.caminho) order by nlevel(d.caminho) desc, s.nome`,
        [unidadeId],
      )
    ).rows;
    // as escalas e os serviços delas: a operação do protótipo era o nome da escala
    const escalas = (
      // 6.98.3: cadastro (as escalas da unidade), não alocação: fica pela dona da escala
      await tx.query<{ nome: string; servicos: string[] }>(
        `select e.nome, array_agg(s.nome order by es.ordem) as servicos
           from escala e join escala_servico es on es.escala_id = e.id join servico s on s.id = es.servico_id
          where e.unidade_id = $1 group by e.id, e.nome`,
        [unidadeId],
      )
    ).rows;

    /** O serviço da linha: SERVIÇO vale mais; sem ele, a OPERAÇÃO casa com o atributo operação, com o nome do serviço ou com uma escala. */
    function acharServico(servicoTexto: string, operacao: string): { servico: (typeof servicos)[number] } | { problema: { mensagem: string; solucao: string } } {
      if (servicoTexto) {
        const s = servicos.find((x) => normalizar(x.nome) === normalizar(servicoTexto));
        return s
          ? { servico: s }
          : { problema: { mensagem: `Serviço ${servicoTexto} não cadastrado`, solucao: 'Cadastre o serviço na tela de Turnos (ou importe as abas TURNOS e ESCALAS) e importe de novo.' } };
      }
      if (!operacao) return { problema: { mensagem: 'Cota sem serviço nem operação', solucao: 'Preencha a coluna SERVIÇO (ou OPERAÇÃO).' } };
      const alvo = normalizar(operacao);
      // o fixo de mesmo nome em duas unidades da cadeia é um só: fica o mais próximo (que vem primeiro)
      // o fixo de uma unidade de cima só casa pelo nome (a operação é um atributo dos serviços da própria unidade; hoje só a diária a tem, e os fixos são pjes ou ordinários, então é uma guarda para o dia em que um fixo a tiver)
      const candidatos = servicos.filter((x) => (x.proprio && normalizar(x.operacao) === alvo) || normalizar(x.nome) === alvo).filter((x, i, todos) => !x.fixo || todos.findIndex((y) => y.fixo && normalizar(y.nome) === normalizar(x.nome)) === i);
      if (candidatos.length === 1) return { servico: candidatos[0]! };
      if (candidatos.length > 1) {
        return { problema: { mensagem: `A operação "${operacao}" casa com mais de um serviço (${candidatos.map((x) => x.nome).join(', ')})`, solucao: 'Escreva o nome do serviço na coluna SERVIÇO.' } };
      }
      const escala = escalas.find((e) => normalizar(e.nome) === alvo);
      if (escala) {
        const r = servicoDaOperacao(escala, [{ servico: '' }]);
        if ('problema' in r) return { problema: { mensagem: r.problema, solucao: 'Corrija a linha na planilha e importe de novo.' } };
        // o serviço da escala pode ser um que a tela só oferece de cima (não fixo): a linha é recusada como a de um serviço que não está na lista, e a planilha segue
        const daEscala = servicos.find((x) => x.nome === r.servico);
        if (!daEscala) return { problema: { mensagem: `Serviço ${r.servico} não cadastrado`, solucao: 'Cadastre o serviço na tela de Turnos (ou importe as abas TURNOS e ESCALAS) e importe de novo.' } };
        return { servico: daEscala };
      }
      return { problema: { mensagem: `Não achei o serviço da operação "${operacao}"`, solucao: 'Escreva o nome do serviço na coluna SERVIÇO.' } };
    }

    // 6.178.1: a cota é uma só por serviço em vigor no mês (o serviço de cima e a adaptação dele pela seção dão no mesmo serviço): a chave é o mês e o serviço que vale nele
    const doSistema = new Map<string, { id: string; servicoId: string; servico: string; dona: string; daCadeia: boolean; quantidade: number; prioridade: number }[]>();
    // as linhas já aceitas por cota (mês e chave), para a segunda linha da mesma cota ser recusada; só entra nela a linha que o sistema também aceita
    const vistas = new Map<string, { servicoId: string; servico: string; dona: string }>();
    const ordemNoMes = new Map<string, number>();
    const plano: Plano = { novas: [], alteradas: [] };
    const lidas: Linha[] = [];
    for (const l of aba.linhas) {
      const problema = (mensagem: string, solucao: string) => problemas.push({ aba: ABA, linha: l.linha, mensagem, solucao });
      const servicoTexto = pega(l.celulas, c.servico);
      const operacao = pega(l.celulas, c.operacao);
      const alvo = servicoTexto || operacao || 'cota';

      // a linha de outra seção sai primeiro, para não gerar outros problemas que não são desta seção
      const sb = pega(l.celulas, c.sb);
      if (sb && normalizar(sb) !== normalizar(sigla)) {
        problema(`Cota de outra seção: ${sb}`, `Importe só as linhas da ${sigla}, ou tire esta linha.`);
        continue;
      }
      const mesBruto = pega(l.celulas, c.mes);
      if (!mesBruto) {
        problema(`Mês vazio em ${alvo}`, 'Preencha o mês na coluna MÊS.');
        continue;
      }
      // o mês passa pelo leitor único: o ano 0000 (e anos como 0026) não chegam ao banco
      const mes = lerMes(mesBruto);
      if (!mes) {
        problema(`Mês "${mesBruto}" de ${alvo}`, 'Use aaaa-mm ou mm/aaaa na coluna MÊS.');
        continue;
      }
      const achado = acharServico(servicoTexto, operacao);
      if ('problema' in achado) {
        problema(achado.problema.mensagem, achado.problema.solucao);
        continue;
      }
      const servico = achado.servico;
      if (servico.tipo === 'ordinario') {
        problema(`O serviço ${servico.nome} é ordinário: cota só existe para serviço PJES ou diária`, 'Use um serviço PJES ou diária na coluna SERVIÇO.');
        continue;
      }
      if (!servico.ativo) {
        problema(`Serviço ${servico.nome} está desativado`, 'Reative o serviço na tela de Turnos ou use outro.');
        continue;
      }
      const qBruta = pega(l.celulas, c.quantidade);
      if (!/^\d+$/.test(qBruta) || Number(qBruta) > MAX_QUANTIDADE) {
        problema(`Quantidade "${qBruta}" de ${alvo}`, `Use um número inteiro de 1 a ${MAX_QUANTIDADE} na coluna QUANTIDADE.`);
        continue;
      }
      const quantidade = Number(qBruta);
      if (quantidade === 0) {
        avisos.push(`${servico.nome} em ${mesPorExtenso(mes)} tem quantidade 0: a linha foi ignorada.`);
        continue;
      }
      const pBruta = pega(l.celulas, c.prioridade);
      if (pBruta && (!/^\d+$/.test(pBruta) || Number(pBruta) < 1 || Number(pBruta) > MAX_PRIORIDADE)) {
        problema(`Prioridade "${pBruta}" de ${alvo}`, `Use um número inteiro de 1 a ${MAX_PRIORIDADE} na coluna PRIORIDADE.`);
        continue;
      }
      // as linhas que dão na mesma cota (a chave) se conferem depois, uma a uma, contra o que já está no sistema: a que o sistema recusa não pode bloquear uma linha válida que vem depois dela.
      // A chave (`vale`) vem logo abaixo, numa consulta só para todos os pares de mês e serviço
      lidas.push({ linha: l.linha, mes, servicoId: servico.id, servico: servico.nome, dona: servico.dona, daCadeia: servico.da_cadeia, quantidade, prioridade: 0, vale: '', prioridadeEscrita: pBruta ? Number(pBruta) : null });
    }

    // o serviço que vale em cada par de mês e serviço da planilha (6.178.1): uma leitura só, em vez de uma por par
    const pares = new Map(lidas.map((x) => [`${x.mes}|${x.servicoId}`, { mes: x.mes, servicoId: x.servicoId }] as const));
    if (pares.size) {
      const lista = [...pares.values()];
      // volta só a posição do par e a chave (a posição, no lugar de repetir o serviço e o mês, mantém pequeno o que a leitura traz)
      const { rows } = await tx.query<{ i: number; v: string }>(
        `select p.i::int as i, ${chaveDaCotaSql('p.servico_id', '$2::uuid', 'p.mes')}::text as v
           from unnest($1::uuid[], $3::date[]) with ordinality as p(servico_id, mes, i)`,
        [lista.map((p) => p.servicoId), unidadeId, lista.map((p) => mesParaData(p.mes))],
      );
      const vale = new Map(rows.map((r) => [`${lista[r.i - 1]!.mes}|${lista[r.i - 1]!.servicoId}`, r.v] as const));
      for (const x of lidas) x.vale = vale.get(`${x.mes}|${x.servicoId}`)!;
    }

    // contra o que já está no sistema (só os meses da planilha)
    const meses = [...new Set(lidas.map((x) => x.mes))];
    if (meses.length) {
      const { rows } = await tx.query<{ id: string; mes: string; servico_id: string; servico: string; dona: string; da_cadeia: boolean; vale: string; quantidade: number; prioridade: number }>(
        `select c.id, to_char(c.mes, 'YYYY-MM') as mes, c.servico_id, s.nome as servico, d.sigla as dona, (${fixoDaCadeiaSql('c.servico_id', 'c.unidade_id')}) is not null as da_cadeia, ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} as vale, c.quantidade, c.prioridade
           from cota c join servico s on s.id = c.servico_id join unidade d on d.id = s.unidade_id where c.unidade_id = $1 and c.mes = any($2::date[])`,
        [unidadeId, meses.map(mesParaData)],
      );
      for (const r of rows) {
        const chave = `${r.mes}|${r.vale}`;
        doSistema.set(chave, [...(doSistema.get(chave) ?? []), { id: r.id, servicoId: r.servico_id, servico: r.servico, dona: r.dona, daCadeia: r.da_cadeia, quantidade: r.quantidade, prioridade: r.prioridade }]);
      }
    }
    // 6.72: a quantidade nova não pode ficar abaixo da soma das metas dos dias que a cota já tem
    const metasDasCotas = new Map<string, number>();
    if (doSistema.size) {
      const { rows } = await tx.query<{ cota_id: string; soma: number }>('select cota_id, sum(minimo)::int as soma from cota_dia where cota_id = any($1::uuid[]) group by cota_id', [[...doSistema.values()].flat().map((v) => v.id)]);
      for (const r of rows) metasDasCotas.set(r.cota_id, r.soma);
    }
    // 6.259: as metas cabem na quantidade mais a sobra recebida do mês anterior (RN-143), como na tela; a conta das sobras só se lê quando alguma cota do mês já tem metas
    const sobras = metasDasCotas.size ? (await lerContaDasCotas(tx, unidadeId)).sobras : null;
    const sobraDe = (x: { mes: string; vale: string }) => sobras?.(x.mes).get(x.vale)?.quantidade ?? 0;
    let iguais = 0;
    for (const x of lidas) {
      // a cota do próprio serviço vem antes (um par antigo no mesmo serviço em vigor continua sendo lido por ele); a de outro serviço que dá no mesmo serviço em vigor recusa a linha
      const doMes = doSistema.get(`${x.mes}|${x.vale}`) ?? [];
      // o JES de cima e o próprio são o mesmo serviço para a cota (6.211): a cota que já está num deles é a desta linha, seja qual for o JES em que foi lançada (a do nome, na planilha, é sempre a do mais próximo).
      // Só vale entre os que a chave trata como um (os dois da cadeia); a adaptação (6.98.6) é outro serviço, e a tela a recusa com 409: a importação também, na linha (6.218.1)
      const atual = doMes.find((v) => v.servicoId === x.servicoId) ?? (x.daCadeia ? doMes.find((v) => v.daCadeia && normalizar(v.servico) === normalizar(x.servico)) : undefined);
      const chaveDaLinha = `${x.mes}|${x.vale}`;
      const vista = vistas.get(chaveDaLinha);
      // a linha que é cópia de outra já aceita da mesma planilha sai antes de tudo, e não conta na posição
      const copia = !!vista && !(!atual && doMes.length) && !(atual && x.quantidade + sobraDe(x) < (metasDasCotas.get(atual.id) ?? 0));
      if (copia) {
        if (vista.servicoId === x.servicoId) problemas.push({ aba: ABA, linha: x.linha, mensagem: `Cota repetida: ${x.servico} em ${mesPorExtenso(x.mes)}`, solucao: 'Apague a linha repetida e mantenha só a certa.' });
        else problemas.push({ aba: ABA, linha: x.linha, ...jaTemOutra(vista, { servico: x.servico, dona: x.dona }, x.mes, `Some as quantidades numa linha só, na cota de ${vista.servico}.`) });
        continue;
      }
      // prioridade vazia: a posição da linha entre as do mês que não são cópia
      const posicao = (ordemNoMes.get(x.mes) ?? 0) + 1;
      ordemNoMes.set(x.mes, posicao);
      x.prioridade = x.prioridadeEscrita ?? posicao;
      if (!atual && doMes.length) {
        problemas.push({ aba: ABA, linha: x.linha, ...jaTemOutra(doMes[0]!, { servico: x.servico, dona: x.dona }, x.mes) });
        continue;
      }
      if (atual && x.quantidade + sobraDe(x) < (metasDasCotas.get(atual.id) ?? 0)) {
        problemas.push({ aba: ABA, linha: x.linha, mensagem: `A quantidade ${x.quantidade} de ${x.servico} em ${mesPorExtenso(x.mes)} fica abaixo da soma das metas dos dias (${metasDasCotas.get(atual.id)})${sobraDe(x) ? ` com a sobra de ${sobraDe(x)}` : ''}`, solucao: 'Aumente a quantidade na planilha, ou ajuste os dias na tela Cotas e importe de novo.' });
        continue;
      }
      vistas.set(chaveDaLinha, { servicoId: x.servicoId, servico: x.servico, dona: x.dona });
      const quem = `${x.servico} em ${mesPorExtenso(x.mes)}`;
      if (!atual) {
        plano.novas.push(x);
        novos.push({ chave: `${x.mes}|${x.servico}`, descricao: `${quem}: ${x.quantidade}` });
        continue;
      }
      const mudancas: string[] = [];
      if (atual.quantidade !== x.quantidade) mudancas.push(`quantidade: ${atual.quantidade} → ${x.quantidade}`);
      if (atual.prioridade !== x.prioridade) mudancas.push(`prioridade: ${atual.prioridade} → ${x.prioridade}`);
      if (!mudancas.length) {
        iguais++;
        continue;
      }
      plano.alteradas.push({ id: atual.id, quantidade: x.quantidade, prioridade: x.prioridade });
      alterados.push({ chave: `${x.mes}|${x.servico}`, descricao: quem, mudancas });
    }
    return { previa: { novos, alterados, iguais, problemas, avisos }, plano };
  },

  async aplicar(plano, { tx, unidadeId }) {
    for (const x of plano.novas) {
      await tx.query(
        'insert into cota (mes, unidade_id, servico_id, quantidade, prioridade) values ($1::date, $2, $3, $4, $5)',
        [mesParaData(x.mes), unidadeId, x.servicoId, x.quantidade, x.prioridade],
      );
    }
    // só quantidade e prioridade vêm da planilha
    for (const a of plano.alteradas) await tx.query('update cota set quantidade = $2, prioridade = $3 where id = $1', [a.id, a.quantidade, a.prioridade]);
    return plano.novas.length + plano.alteradas.length;
  },
};
