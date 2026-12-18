import { useTravadoPor } from '@/api/travas';
import { useQueryClient } from '@tanstack/react-query';
import { CategoriaCnh, QuantidadeDeMilitares, type FuncaoDoEseDaGuarnicao, type Funcao, type ItemDoEse } from 'contratos';
import { ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { criarFuncao, renomearFuncao } from '@/api/guarnicoes';
import { usePendencia, useTrava } from '@/componentes/AlteracoesPendentes';
import { CampoDoEse } from '@/componentes/ese/CampoDoEse';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Contador } from '@/componentes/ui/contador';
import { Input } from '@/componentes/ui/input';
import { Checkbox } from '@/componentes/ui/checkbox';
import { marcaDaFuncao, opcoesDeFuncaoDoLancamento } from '@/lib/ese';

/** `cnh` vazia = não exige CNH. `maximo` nulo = a função sem limite (6.134): o escalante põe quantos militares precisar. */
export type LinhaEdicao = { chave: number; funcaoId: string; minimo: number; maximo: number | null; cnh: string };

const NOVA = '__nova';
/** o contrato limita a quantidade de militares de uma função (QuantidadeDeMilitares): 99 */
const LIMITE_DE_MILITARES = 99;
// as categorias da carteira vêm do contrato (uma fonte só)
const CATEGORIAS = CategoriaCnh.options;

/**
 * A "Função (ESE)" de cada função da guarnição (6.264.1): o catálogo do ESE, o lançamento que a guarnição tem agora, as funções do ESE já marcadas e as funções que estão na composição gravada
 * (só elas aceitam a marca: a API recusa a função que ainda não foi salva numa versão). `aoMarcar` grava na hora, por rota própria.
 */
export type EseDaComposicao = {
  itens: ItemDoEse[] | undefined;
  lancamentoId: string | null;
  marcas: FuncaoDoEseDaGuarnicao[];
  funcoesGravadas: Set<string>;
  aoMarcar: (funcaoId: string, eseFuncaoId: string | null) => Promise<unknown>;
};

/** Uma linha por função, lida como frase: "Chefe de 1 a 2 militares, exige CNH D"; com a caixa "Sem limite", "de 1 a sem limite" vira só "sem limite" no lugar do máximo. A ordem das linhas é a ordem das funções gravada: "Subir" e "Descer" trocam com a vizinha (6.189). */
export function Composicao({ linhas, aoMudar, funcoes, unidadeId, aoMudarFuncao, ese }: {
  linhas: LinhaEdicao[];
  aoMudar: (l: LinhaEdicao[]) => void;
  funcoes: Funcao[];
  unidadeId: string;
  /** função criada ou renomeada aqui, para aparecer já com o nome novo */
  aoMudarFuncao: (f: Funcao) => void;
  /** sem ele (a composição de um modelo novo), a coluna da função do ESE não aparece */
  ese?: EseDaComposicao;
}) {
  const queryClient = useQueryClient();
  // a unidade de cima travou as funções da guarnição (6.98.2): nem criar nem renomear
  const funcoesTravadas = useTravadoPor(unidadeId, 'funcoes') !== null;
  const [criando, setCriando] = useState<number | null>(null);
  const [nomeNovo, setNomeNovo] = useState('');
  const [renomeando, setRenomeando] = useState<{ chave: number; nome: string; despacha: boolean; chefe: boolean } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // criar e renomear gravam na hora: travados, dois cliques seguidos mandam um pedido só; o nome novo digitado e não criado é alteração pendente
  const { salvando: gravando, travar } = useTrava();
  // só conta enquanto a linha da função nova existe (remover a linha desfaz o que ela tinha)
  usePendencia('funcao-nova', criando !== null && linhas.some((l) => l.chave === criando) && nomeNovo.trim() !== '');

  const mudar = (chave: number, parte: Partial<LinhaEdicao>) => aoMudar(linhas.map((l) => (l.chave === chave ? { ...l, ...parte } : l)));
  const funcaoDe = (l: LinhaEdicao) => funcoes.find((f) => f.id === l.funcaoId);
  const mover = (chave: number, passo: -1 | 1) => {
    const de = linhas.findIndex((l) => l.chave === chave);
    const para = de + passo;
    if (de < 0 || para < 0 || para >= linhas.length) return;
    const nova = [...linhas];
    [nova[de], nova[para]] = [nova[para]!, nova[de]!];
    movida.current = { chave, passo };
    aoMudar(nova);
  };
  // o foco segue a função movida (6.194): a mesma seta na posição nova; na ponta ela apaga, e o foco vai à outra
  const lista = useRef<HTMLUListElement>(null);
  const movida = useRef<{ chave: number; passo: -1 | 1 } | null>(null);
  useLayoutEffect(() => {
    const m = movida.current;
    if (!m) return;
    movida.current = null;
    const seta = (passo: number) => lista.current?.querySelector<HTMLButtonElement>(`[data-seta="${m.chave}:${passo}"]`);
    const mesma = seta(m.passo);
    (mesma && !mesma.disabled ? mesma : seta(-m.passo))?.focus();
  }, [linhas]);
  // a linha some com o que estava aberto nela (nome novo, renomear): um número de linha reaproveitado não herda a caixa de ninguém
  const remover = (chave: number) => {
    if (criando === chave) {
      setCriando(null);
      setNomeNovo('');
    }
    if (renomeando?.chave === chave) setRenomeando(null);
    aoMudar(linhas.filter((x) => x.chave !== chave));
  };

  const criar = travar(async (chave: number) => {
    setErro(null);
    try {
      const f = await criarFuncao(unidadeId, nomeNovo.trim());
      aoMudarFuncao(f);
      void queryClient.invalidateQueries({ queryKey: ['funcoes'] });
      mudar(chave, { funcaoId: f.id });
      setCriando(null);
      setNomeNovo('');
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });

  const marcasMudadas = (f: Funcao) => ({
    ...(renomeando && renomeando.despacha !== !!f.despachaOcorrencias ? { despachaOcorrencias: renomeando.despacha } : {}),
    ...(renomeando && renomeando.chefe !== !!f.chefeDaGuarnicao ? { chefeDaGuarnicao: renomeando.chefe } : {}),
  });

  const renomear = travar(async (funcaoId: string) => {
    if (!renomeando) return;
    setErro(null);
    try {
      const atual = funcoes.find((x) => x.id === funcaoId)!;
      const f = await renomearFuncao(funcaoId, renomeando.nome.trim(), marcasMudadas(atual));
      aoMudarFuncao(f);
      void queryClient.invalidateQueries({ queryKey: ['funcoes'] });
      void queryClient.invalidateQueries({ queryKey: ['guarnicao'] });
      setRenomeando(null);
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });

  return (
    <div className="grid gap-3">
      <ul ref={lista} className="grid gap-2">
        {linhas.map((l, i) => {
          const funcao = funcaoDe(l);
          const nome = funcao?.nome ?? `linha ${i + 1}`;
          const exige = l.cnh !== '';
          return (
            <li key={l.chave} className="grid gap-2 rounded-lg border border-linha px-3 py-2">
              {/* no computador, cada função cabe numa linha: função, mínimo e máximo, CNH (largura reservada) e as setas com o Remover */}
              <div className="grid items-center gap-x-3 gap-y-2 text-sm sm:grid-cols-[minmax(12rem,1fr)_auto_10.5rem_auto]">
                <span className="flex items-center gap-1">
                  <Selecao
                    aria-label={`Função ${i + 1}`}
                    value={l.funcaoId}
                    onChange={(e) => {
                      setRenomeando(null);
                      if (e.target.value === NOVA) {
                        setCriando(l.chave);
                        return;
                      }
                      setCriando(null);
                      mudar(l.chave, { funcaoId: e.target.value });
                    }}
                  >
                    <option value="">Escolha a função</option>
                    {funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}{f.herdada ? ` (${f.unidadeSigla})` : ''}</option>)}
                    {!funcoesTravadas && <option value={NOVA}>Nova função…</option>}
                  </Selecao>
                  {funcao && !funcao.herdada && !funcoesTravadas && (
                    <Button type="button" variant="discreto" size="icon-sm" aria-label={`Renomear ${funcao.nome}`} onClick={() => setRenomeando({ chave: l.chave, nome: funcao.nome, despacha: !!funcao.despachaOcorrencias, chefe: !!funcao.chefeDaGuarnicao })}>
                      <Pencil aria-hidden />
                    </Button>
                  )}
                </span>
                {/* 6.134: a caixa "Sem limite" fica embaixo do mínimo e do máximo, na mesma célula: ao lado deles a linha passava do cartão (achado da foto, a 1440 e a 390 px) */}
                <span className="inline-flex flex-col items-start gap-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    de
                    {/* sem máximo (função sem limite) o mínimo sobe até o limite do contrato, 99 */}
                    <Contador rotulo={`Mínimo de ${nome}`} valor={l.minimo} minimo={0} maximo={l.maximo ?? LIMITE_DE_MILITARES} aoMudar={(v) => mudar(l.chave, { minimo: v })} />
                    a
                    {l.maximo === null ? (
                      // o lugar do máximo diz o que a função é: "sem limite" (mockup aprovado, 6.134)
                      <span data-sem-limite className="inline-flex h-(--altura-controle) items-center rounded-controle border border-dashed border-encaixe px-3 text-apoio font-semibold">sem limite</span>
                    ) : (
                      // o contrato limita a quantidade (99): o botão para ali, em vez de a API recusar ao salvar
                      <Contador rotulo={`Máximo de ${nome}`} valor={l.maximo} minimo={l.minimo} maximo={QuantidadeDeMilitares.safeParse(l.maximo + 1).success ? l.maximo + 1 : l.maximo} aoMudar={(v) => mudar(l.chave, { maximo: v })} />
                    )}
                    militares
                  </span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Checkbox
                      aria-label={`Sem limite para ${nome}`}
                      checked={l.maximo === null}
                      // desmarcar volta a um máximo que não fica abaixo do mínimo
                      onChange={(e) => mudar(l.chave, { maximo: e.target.checked ? null : Math.max(l.minimo, 1) })}
                    />
                    Sem limite
                  </label>
                </span>
                <span className="inline-flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Checkbox
                      aria-label={`Exige CNH para ${nome}`}
                      checked={exige}
                      onChange={(e) => mudar(l.chave, { cnh: e.target.checked ? 'D' : '' })}
                    />
                    Exige CNH
                  </label>
                  {exige && (
                    <Selecao aria-label={`CNH exigida de ${nome}`} value={l.cnh} onChange={(e) => mudar(l.chave, { cnh: e.target.value })} className="w-16">
                      {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </Selecao>
                  )}
                </span>
                {/* no computador as setas ficam em cima do "Remover": lado a lado, a linha ficava mais larga que o cartão (achado da foto, a 1440 px) */}
                <span className="flex items-center justify-end gap-0.5 sm:flex-col sm:items-end">
                  <span className="inline-flex">
                    <Button type="button" variant="discreto" size="icon-sm" className="max-md:size-11" aria-label={`Subir ${nome}`} data-seta={`${l.chave}:-1`} disabled={i === 0} onClick={() => mover(l.chave, -1)}>
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button type="button" variant="discreto" size="icon-sm" className="max-md:size-11" aria-label={`Descer ${nome}`} data-seta={`${l.chave}:1`} disabled={i === linhas.length - 1} onClick={() => mover(l.chave, 1)}>
                      <ArrowDown aria-hidden />
                    </Button>
                  </span>
                  <Button type="button" variant="discreto" size="xs" aria-label={`Remover ${nome}`} onClick={() => remover(l.chave)}>
                    Remover
                  </Button>
                </span>
              </div>
              {ese && l.funcaoId && <FuncaoDoEse ese={ese} funcaoId={l.funcaoId} nome={nome} />}
              {renomeando?.chave === l.chave && funcao && (
                <div className="grid gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label={`Novo nome de ${funcao.nome}`}
                      value={renomeando.nome}
                      onChange={(e) => setRenomeando({ ...renomeando, nome: e.target.value })}
                      className="max-w-xs"
                    />
                    <Button type="button" size="sm" disabled={!renomeando.nome.trim() || gravando} onClick={() => void renomear(funcao.id)}>{Object.keys(marcasMudadas(funcao)).length ? 'Salvar nome e marcas' : 'Salvar nome'}</Button>
                    <Button type="button" size="sm" variant="discreto" onClick={() => setRenomeando(null)}>Cancelar</Button>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <label className="inline-flex min-h-9 items-center gap-1.5">
                      <Checkbox checked={renomeando.despacha} onChange={(e) => setRenomeando({ ...renomeando, despacha: e.target.checked })} />
                      Despacha ocorrências
                    </label>
                    <label className="inline-flex min-h-9 items-center gap-1.5">
                      <Checkbox checked={renomeando.chefe} onChange={(e) => setRenomeando({ ...renomeando, chefe: e.target.checked })} />
                      Chefe da guarnição
                    </label>
                  </div>
                  <p className="text-xs text-apagado">O nome muda em todas as guarnições.</p>
                  <p className="text-xs text-apagado">As marcas valem para as ocorrências. A que despacha, só o gestor liga ou desliga.</p>
                </div>
              )}
              {criando === l.chave && (
                <div className="flex flex-wrap items-center gap-2">
                  <Input aria-label="Nome da nova função" value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} className="max-w-xs" />
                  <Button type="button" size="sm" disabled={!nomeNovo.trim() || gravando} onClick={() => void criar(l.chave)}>Criar</Button>
                  <Button type="button" size="sm" variant="discreto" disabled={gravando} onClick={() => setCriando(null)}>Cancelar</Button>
                </div>
              )}
            </li>
          );
        })}
        {linhas.length === 0 && <li className="text-sm text-apagado">Nenhuma função na composição.</li>}
      </ul>
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      <div>
        <Button type="button" variant="secundario" onClick={() => aoMudar([...linhas, { chave: Math.max(0, ...linhas.map((x) => x.chave)) + 1, funcaoId: '', minimo: 1, maximo: 1, cnh: '' }])}>
          Incluir função
        </Button>
      </div>
    </div>
  );
}

/** O campo "Função (ESE)" de uma linha da composição. Desligado sem lançamento (diz o que fazer) e para a função que ainda não está numa versão gravada; a marca de outro lançamento aparece como antiga. */
function FuncaoDoEse({ ese, funcaoId, nome }: { ese: EseDaComposicao; funcaoId: string; nome: string }) {
  // com o catálogo ainda carregando não dá para dizer se a marca é antiga
  const { valor, antiga } = ese.itens ? marcaDaFuncao(ese.itens, ese.marcas, funcaoId, ese.lancamentoId) : { valor: null, antiga: false };
  const semLancamento = ese.lancamentoId === null;
  const gravada = ese.funcoesGravadas.has(funcaoId);
  const ajuda = semLancamento ? 'Escolha antes o grupo e o lançamento' : !gravada ? 'Salve a versão antes de escolher a função do ESE.' : antiga ? 'Marcação antiga: escolha de novo' : undefined;
  return (
    <CampoDoEse
      id={`ese-funcao-${funcaoId}`}
      rotulo="Função (ESE)"
      nomeAcessivel={`Função (ESE) de ${nome}`}
      valor={valor}
      opcoes={ese.itens && ese.lancamentoId ? opcoesDeFuncaoDoLancamento(ese.itens, ese.lancamentoId, valor) : ese.itens ? [] : undefined}
      desabilitado={semLancamento || !gravada}
      ajuda={ajuda}
      className="sm:max-w-md"
      aoEscolher={(eseFuncaoId) => ese.aoMarcar(funcaoId, eseFuncaoId)}
    />
  );
}
