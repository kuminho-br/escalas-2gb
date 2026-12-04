import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { BaralhoDoQuiz, TemaDoQuiz, TemaDoQuizComBaralhos } from 'contratos';
import { FileUp, Plus } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaDeBaixo, consultaTema, consultaTemas, criarBaralho, criarTema } from '@/api/quiz';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';
import { Button } from '@/componentes/ui/button';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { cn } from '@/lib/utils';
import { BaralhosDeBaixo } from './BaralhosDeBaixo';
import { CargaPorPlanilha } from './CargaPorPlanilha';
import { JanelaDoNome } from './JanelaDoNome';
import { PerguntasDoBaralho } from './PerguntasDoBaralho';
import { daUnidade, diaCurto, quantas } from './textos';

/** Quiz da instrução › Acervo (6.118): os temas em árvore (como no Anki) e os baralhos de cada um. Os de cima veem os de baixo e podem pegá-los. */
export function Acervo({ unidadeId, escolhido, aoEscolher }: { unidadeId: string; escolhido: string | undefined; aoEscolher: (temaId: string) => void }) {
  const queryClient = useQueryClient();
  const temas = useQuery(consultaTemas(unidadeId));
  const [criando, setCriando] = useState(false);
  const lista = temas.data ?? [];
  // sem escolha, o primeiro tema que já tem baralhos
  const atual = lista.find((t) => t.id === escolhido) ?? emArvore(lista).find((x) => x.tema.baralhos > 0)?.tema ?? emArvore(lista)[0]?.tema;
  const novo = temas.data && (
    <Button type="button" variant="secundario" onClick={() => setCriando(true)}>
      <Plus aria-hidden />
      Novo tema
    </Button>
  );
  return (
    <Moldura titulo="Acervo do quiz" acaoPrincipal={novo || undefined}>
      {temas.isPending && <Espera />}
      {temas.error && <p role="alert" className="text-alerta">{mensagemDe(temas.error)}</p>}
      {temas.data?.length === 0 && <Vazio titulo="Nenhum tema ainda" frase="Os baralhos ficam guardados por tema." acao={{ rotulo: 'Criar o primeiro tema', aoClicar: () => setCriando(true) }} />}
      {atual && (
        <div className="grid items-start gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label="Temas" className="rounded-superficie border border-linha bg-superficie p-2">
            <ul className="grid">
              {emArvore(lista).map(({ tema, nivel }) => (
                <li key={tema.id}>
                  <Link
                    to="/quiz/acervo"
                    search={{ tema: tema.id }}
                    aria-current={tema.id === atual.id ? 'page' : undefined}
                    className={cn('flex min-h-(--altura-controle) items-center gap-2 rounded-controle px-2 text-corpo hover:bg-passa', tema.id === atual.id && 'bg-passa font-semibold')}
                    style={{ paddingLeft: `${0.5 + nivel * 1}rem` }}
                  >
                    <span className="min-w-0 flex-1">{tema.nome}</span>
                    <span className="text-apoio text-apagado">{tema.baralhos}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Tema key={atual.id} id={atual.id} />
        </div>
      )}
      {criando && (
        <JanelaDoNome
          titulo="Novo tema"
          rotulo="Nome do tema"
          verbo="Criar o tema"
          dentroDe={lista}
          aoFechar={() => setCriando(false)}
          aoGravar={async (nome, temaPaiId) => {
            const { id } = await criarTema(queryClient, { nome, ...(temaPaiId ? { temaPaiId } : {}), unidadeId });
            aoEscolher(id);
          }}
        />
      )}
    </Moldura>
  );
}

/** Os temas na ordem da árvore: cada um seguido dos de dentro dele, em ordem alfabética. */
function emArvore(temas: TemaDoQuiz[]): { tema: TemaDoQuiz; nivel: number }[] {
  const ids = new Set(temas.map((t) => t.id));
  const filhos = (pai: string | null, nivel: number): { tema: TemaDoQuiz; nivel: number }[] =>
    temas
      .filter((t) => (pai === null ? !t.temaPaiId || !ids.has(t.temaPaiId) : t.temaPaiId === pai))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .flatMap((t) => [{ tema: t, nivel }, ...filhos(t.id, nivel + 1)]);
  return filhos(null, 0);
}

function Tema({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const tema = useQuery(consultaTema(id));
  const [novoBaralho, setNovoBaralho] = useState(false);
  if (tema.isPending) return <Espera />;
  if (tema.error) return <p role="alert" className="text-alerta">{mensagemDe(tema.error)}</p>;
  const t = tema.data;
  return (
    <section aria-labelledby="tema-aberto" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="tema-aberto" className="min-w-0 flex-1 font-cond text-bloco font-semibold">{t.nome}</h2>
        {t.podeMexer && (
          <Button type="button" onClick={() => setNovoBaralho(true)}>
            <Plus aria-hidden />
            Novo baralho
          </Button>
        )}
      </div>
      {t.baralhos.length === 0 && <p className="text-corpo text-apagado">Nenhum baralho neste tema.</p>}
      <ul className="grid gap-2">
        {t.baralhos.map((b) => <Baralho key={b.id} b={b} podeMexer={t.podeMexer} />)}
      </ul>
      {t.podeMexer && <DeBaixo tema={t} />}
      {novoBaralho && (
        <JanelaDoNome titulo="Novo baralho" rotulo="Nome do baralho" verbo="Criar o baralho" aoFechar={() => setNovoBaralho(false)} aoGravar={async (nome) => void (await criarBaralho(queryClient, { temaId: t.id, nome }))} />
      )}
    </section>
  );
}

function Baralho({ b, podeMexer }: { b: BaralhoDoQuiz; podeMexer: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const origem = b.copia ? `cópia ${b.copia.de ? `${daUnidade(b.copia.de)} ` : ''}`.trim() + `, ${diaCurto(b.copia.em)}` : b.unidadeSigla;
  return (
    <li className="grid gap-3 rounded-superficie border border-linha bg-superficie p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 grow basis-56">
          <h3 className="font-cond text-nome font-semibold">{b.nome}</h3>
          <p className="text-corpo text-apagado">{`${quantas(b.cartoes)}, ${origem}`}</p>
          {b.usadoEm && <Etiqueta tipo="neutra" className="mt-1">{`Usado em ${diaCurto(b.usadoEm)}`}</Etiqueta>}
        </div>
        {podeMexer && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="discreto" aria-expanded={aberto} onClick={() => setAberto((x) => !x)}>{aberto ? 'Esconder perguntas' : 'Ver perguntas'}</Button>
            <Button type="button" variant="secundario" onClick={() => setCarregando(true)}>
              <FileUp aria-hidden />
              Carregar planilha
            </Button>
          </div>
        )}
      </div>
      {aberto && <PerguntasDoBaralho baralhoId={b.id} />}
      {carregando && <CargaPorPlanilha baralho={b} aoFechar={() => setCarregando(false)} />}
    </li>
  );
}

function DeBaixo({ tema }: { tema: TemaDoQuizComBaralhos }) {
  const deBaixo = useQuery(consultaDeBaixo(tema.id)).data;
  const [vendo, setVendo] = useState(false);
  if (!deBaixo?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-linha pt-3">
      <p className="text-corpo">{`Das unidades de baixo: ${deBaixo.length} ${deBaixo.length === 1 ? 'baralho' : 'baralhos'}.`}</p>
      <Button type="button" variant="secundario" onClick={() => setVendo(true)}>Ver e pegar</Button>
      {vendo && <BaralhosDeBaixo tema={tema} baralhos={deBaixo} aoFechar={() => setVendo(false)} />}
    </div>
  );
}
