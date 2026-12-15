import type { UnidadeDaConsulta } from 'contratos';
import { ListFilter, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/componentes/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { cn } from '@/lib/utils';
import { ArquivoDeMatriculas } from './ArquivoDeMatriculas';
import { ArvoreDeMarcar } from './ArvoreDeMarcar';
import { CRITERIOS_VAZIOS, PROCURAR_EM_INICIAL, type Criterios, type ProcurarEm } from './EstadoDaPesquisa';
import { contarExtras, FiltrosDaPesquisa } from './FiltrosDaPesquisa';

export type Aba = 'arvore' | 'arquivo' | 'outros';

/** Quantos critérios de cada aba a pessoa montou (o número vai na aba). */
export function contasDasAbas(c: Criterios): Record<Aba, number> {
  return {
    arvore: c.marcas.length,
    arquivo: c.matriculas.length > 0 ? 1 : 0,
    outros: contarExtras(c.extras),
  };
}

/** O rótulo do campo da barra acompanha onde o texto procura: "Matrícula ou nome de guerra", "Matrícula, nome de guerra ou nome completo". */
export function rotuloDoCampo(p: ProcurarEm): string {
  const lugares = [p.matricula && 'matrícula', p.nomeDeGuerra && 'nome de guerra', p.nomeCompleto && 'nome completo'].filter(Boolean) as string[];
  const texto = lugares.length <= 1 ? (lugares[0] ?? 'matrícula') : `${lugares.slice(0, -1).join(', ')} ou ${lugares[lugares.length - 1]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * O botão "Critérios de pesquisa", ao lado da busca grande (6.135), com a marca vinho da quantidade em uso. Aberto, fica cinza com a borda escura. No celular e no tablet (até 1023 px) só o ícone aparece
 * (o texto fica para o leitor de tela).
 */
export function BotaoDosCriterios({ emUso, aberto, aoAlternar, idDoPainel }: { emUso: number; aberto: boolean; aoAlternar: () => void; idDoPainel: string }) {
  return (
    <Button type="button" variant="secundario" aria-expanded={aberto} aria-controls={idDoPainel} onClick={aoAlternar} className="relative h-auto rounded-superficie px-4 font-semibold aria-expanded:border-tinta aria-expanded:bg-passa">
      <ListFilter aria-hidden />
      <span className="max-lg:sr-only">Critérios de pesquisa</span>
      {emUso > 0 && (
        <span className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-vinho px-1.5 text-apoio leading-none font-semibold text-white">
          <span aria-hidden>{emUso}</span>
          <span className="sr-only">{`, ${emUso} em uso`}</span>
        </span>
      )}
    </Button>
  );
}

function Contagem({ n }: { n: number }) {
  if (n === 0) return null;
  return <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-vinho px-1.5 text-xs leading-none font-semibold text-white">{n}</span>;
}

/**
 * "Pesquisar por" (6.63.1, em pílulas desde a 6.135): onde o texto procura. Cada pílula liga e desliga; pelo menos uma fica ligada, e "Voltar ao padrão" só aparece fora do padrão.
 * No computador mora dentro da busca grande (`noCampo`), à direita do texto; no celular desce para uma linha própria. É rascunho, como era na aba: só vale no "Buscar".
 */
export function PesquisarPor({ valor, aoMudar, noCampo = false }: { valor: ProcurarEm; aoMudar: (p: ProcurarEm) => void; noCampo?: boolean }) {
  const ligados = [valor.matricula, valor.nomeDeGuerra, valor.nomeCompleto].filter(Boolean).length;
  // pelo menos um lugar fica ligado: o último não se desliga
  const pilula = (chave: keyof ProcurarEm, nome: string, dica?: string) => (
    <button
      key={chave}
      type="button"
      title={dica}
      aria-pressed={valor[chave]}
      disabled={valor[chave] && ligados === 1}
      onClick={() => aoMudar({ ...valor, [chave]: !valor[chave] })}
      className="h-7.5 shrink-0 rounded-full border border-linha bg-superficie px-2.5 text-apoio whitespace-nowrap text-apagado transition-colors hover:text-tinta aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-superficie disabled:cursor-default"
    >
      {nome}
    </button>
  );
  const foraDoPadrao = valor.matricula !== PROCURAR_EM_INICIAL.matricula || valor.nomeDeGuerra !== PROCURAR_EM_INICIAL.nomeDeGuerra || valor.nomeCompleto !== PROCURAR_EM_INICIAL.nomeCompleto;
  return (
    <div role="group" aria-label="Pesquisar por" className={noCampo ? 'flex shrink-0 items-center gap-1 border-l border-linha pl-2.5' : 'flex min-w-0 items-center gap-1.5 overflow-x-auto'}>
      {noCampo && <small aria-hidden className="mr-0.5 text-apoio whitespace-nowrap text-apagado">Por</small>}
      {pilula('matricula', 'Matrícula')}
      {pilula('nomeDeGuerra', 'Nome de guerra')}
      {pilula('nomeCompleto', 'Nome completo', 'Vem desligado: com ele, um sobrenome comum traz muita gente.')}
      {foraDoPadrao && <Button type="button" variant="link" size="xs" onClick={() => aoMudar({ ...PROCURAR_EM_INICIAL })} className="font-normal text-apagado">Voltar ao padrão</Button>}
    </div>
  );
}

/**
 * O painel "Critérios de pesquisa" (6.63): três abas ("Pela árvore" e, só para quem tem nível de acesso, "Arquivo de matrículas" e "Outros filtros"), e "Buscar" embaixo. O campo principal e a linha
 * "Pesquisar por" ficam na barra, fora daqui. Os critérios são o rascunho: só valem no "Buscar".
 */
function ConteudoDosCriterios({
  criterios, aoMudar, nivel, unidades, aba, aoMudarAba, aoBuscar, aoLimpar, aoFechar, erro,
}: {
  criterios: Criterios;
  aoMudar: (parte: Partial<Criterios>) => void;
  nivel: boolean;
  unidades: UnidadeDaConsulta[];
  aba: Aba;
  aoMudarAba: (a: Aba) => void;
  aoBuscar: () => void;
  aoLimpar: () => void;
  aoFechar: () => void;
  erro?: string | null;
}) {
  const contas = contasDasAbas(criterios);
  const abas: [Aba, string][] = [['arvore', 'Pela árvore'], ...(nivel ? ([['arquivo', 'Arquivo de matrículas'], ['outros', 'Outros filtros']] as [Aba, string][]) : [])];
  // "Pesquisar por" é da barra: não conta para o "Limpar critérios" do painel
  const algumCriterio = JSON.stringify({ ...criterios, procurarEm: null }) !== JSON.stringify({ ...CRITERIOS_VAZIOS, procurarEm: null });
  return (
    <Tabs value={aba} onValueChange={(v) => aoMudarAba(v as Aba)} className="min-h-0 flex-1 gap-0">
      {/* as abas de pasta (6.135): a aberta é a folha em branco; as fechadas, cinza. No computador a aberta cobre a borda de cima da folha; no celular a faixa rola */}
      <TabsList aria-label="Critérios de pesquisa" className="gap-1 border-b-0 px-3.5 max-md:px-0 md:overflow-visible">
        {abas.map(([chave, rotulo]) => (
          <TabsTrigger
            key={chave}
            value={chave}
            className="h-9.5 gap-1.5 rounded-t-superficie border border-b-0 border-linha bg-faixa-do-turno px-4.5 font-cond font-semibold max-md:px-3 max-md:text-apoio data-[state=active]:relative data-[state=active]:z-10 data-[state=active]:border-linha data-[state=active]:bg-superficie md:data-[state=active]:-mb-px"
          >
            {rotulo}
            <Contagem n={contas[chave]} />
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="flex min-h-0 flex-1 flex-col rounded-b-superficie border border-linha bg-superficie shadow-apoiada md:rounded-tr-superficie">
        <div className="min-h-0 flex-1 overflow-y-auto p-4.5">
          <TabsContent value="arvore">
            <div className="grid gap-3">
              <p className="max-w-[60ch] text-apagado">Marque várias unidades.</p>
              <ArvoreDeMarcar unidades={unidades} marcas={criterios.marcas} aoMudar={(marcas) => aoMudar({ marcas })} />
            </div>
          </TabsContent>
          {nivel && <TabsContent value="arquivo"><ArquivoDeMatriculas matriculas={criterios.matriculas} aoLer={(matriculas) => aoMudar({ matriculas })} /></TabsContent>}
          {nivel && <TabsContent value="outros"><FiltrosDaPesquisa valor={criterios.extras} aoMudar={(extras) => aoMudar({ extras })} /></TabsContent>}
        </div>
        {erro && <p role="alert" className="border-t border-linha px-4.5 py-2 text-sm text-alerta">{erro}</p>}
        <div className="flex flex-wrap items-center gap-2 border-t border-linha px-4.5 py-3">
          <Button type="button" variant="discreto" disabled={!algumCriterio} onClick={aoLimpar}>Limpar critérios</Button>
          <Button type="button" variant="secundario" onClick={aoFechar}>Fechar</Button>
          <Button type="button" className="ml-auto" onClick={aoBuscar}>Buscar</Button>
        </div>
      </div>
    </Tabs>
  );
}

/**
 * Onde o painel aparece: no computador, por baixo da barra; no celular, numa folha que cobre a tela (6.63). `id` liga o botão ao painel.
 */
export function PainelDosCriterios({ id, aberto, celular, aoFechar, erro, ...resto }: { id: string; aberto: boolean; celular: boolean; aoFechar: () => void; /** O que falta para buscar: na folha do celular, fica nela (a barra com o erro está atrás dela). */ erro?: string | null } & Omit<Parameters<typeof ConteudoDosCriterios>[0], 'aoFechar' | 'erro'>): ReactNode {
  const titulo = useId();
  if (!aberto) return null;
  if (celular) {
    return (
      <Dialog open onOpenChange={(a) => { if (!a) aoFechar(); }}>
        <DialogContent showCloseButton={false} id={id} aria-describedby={undefined} className="inset-0 top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 sm:max-w-none">
          <div className="flex items-center gap-2 px-4 pt-3 pb-1">
            <DialogTitle className="mr-auto text-lg">Critérios de pesquisa</DialogTitle>
            <DialogDescription className="sr-only">Escolha onde o texto procura e os filtros da busca.</DialogDescription>
            <Button type="button" variant="discreto" size="icon" aria-label="Fechar os critérios" onClick={aoFechar}><X aria-hidden /></Button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-3 pb-3"><ConteudoDosCriterios {...resto} erro={erro} aoFechar={aoFechar} /></div>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <section id={id} role="region" aria-labelledby={titulo}>
      <h2 id={titulo} className="sr-only">Critérios de pesquisa</h2>
      <ConteudoDosCriterios {...resto} aoFechar={aoFechar} />
    </section>
  );
}
