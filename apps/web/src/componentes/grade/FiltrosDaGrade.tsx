// Os filtros da Grade geral (6.159: saíram da tela da Confecção para valerem também na Grade da Visualização, sem mudar o comportamento): "Unidades subordinadas" e o filtro das equipes.
import type { GrupoDaGrade } from 'contratos';
import { Check, ChevronDown, Network } from 'lucide-react';
import { Popover } from 'radix-ui';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { nomeDoGrupo } from '@/componentes/grade/TabelaDaGrade';
import type { UnidadesDeBaixo } from '@/lib/unidades-de-baixo';
import { cn } from '@/lib/utils';

/** A Grade está agrupada por unidade (6.111)? O filtro se chama "Unidade". */
export const porUnidades = (grupos: GrupoDaGrade[] | undefined) => !!grupos?.some((g) => g.chave.startsWith('unidade:'));

/** "Unidades subordinadas" (6.111; o nome, 6.121): liga e desliga; ligado, "Por unidade" ou "Por equipe". */
export function BotaoDeBaixo({ valor, aoMudar }: { valor: UnidadesDeBaixo; aoMudar: (v: UnidadesDeBaixo) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 self-end max-md:w-full">
      <Button type="button" variant="secundario" aria-pressed={valor.ligado} onClick={() => aoMudar({ ...valor, ligado: !valor.ligado })} className="max-md:h-11 aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-superficie aria-pressed:hover:bg-tinta">
        <Network aria-hidden />
        Unidades subordinadas
      </Button>
      {valor.ligado && (
        <span role="group" aria-label="Agrupar" className="inline-flex overflow-hidden rounded-controle border border-encaixe">
          {(['unidade', 'equipe'] as const).map((a) => (
            <button key={a} type="button" aria-pressed={valor.agrupar === a} onClick={() => aoMudar({ ...valor, agrupar: a })} className="h-(--altura-controle) bg-superficie px-3 font-cond text-corpo font-semibold transition-colors hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie max-md:h-11">
              {a === 'unidade' ? 'Por unidade' : 'Por equipe'}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

/**
 * O grupo de filtro das equipes (6.46; Manual, "Grupo de filtro"): o rótulo em cima e os segmentos numa caixa só (quando não cabem numa linha, quebram dentro dela, 6.95). Mais de um pode ficar marcado; o
 * marcado tem fundo `tinta`, texto branco e um visto antes do nome, e não muda de largura (o lugar do visto é guardado, e no não marcado o mesmo espaço vale dos dois lados, para o nome
 * ficar no centro). "Todas" é o primeiro segmento, marcado quando nenhum outro está. Abaixo de 768 px (o corte do resto do site), três por linha, com 44 px, e a última linha estica até o fim.
 */
export function FiltroDeEquipes({ grupos, ligadas, aoAlternar }: { grupos: GrupoDaGrade[]; ligadas: string[]; aoAlternar: (chave: string | undefined) => void }) {
  const rotulo = porUnidades(grupos) ? 'Unidade' : 'Equipe';
  // com sete ou mais equipes (6.70; prepara as equipes do cadastro, 6.64) os botões não cabem lado a lado: um botão "Equipes" abre a lista de marcação
  if (grupos.length > 6) return <ListaDeEquipes rotulo={rotulo} grupos={grupos} ligadas={ligadas} aoAlternar={aoAlternar} />;
  const segmentos: { chave: string | undefined; nome: string }[] = [{ chave: undefined, nome: 'Todas' }, ...grupos.map((g) => ({ chave: g.chave, nome: nomeDoGrupo(g) }))];
  // no celular (três por linha, numa grade de seis colunas): o que sobra na última linha estica até o fim
  const sobra = segmentos.length % 3;
  const estica = (i: number) => (sobra === 1 && i === segmentos.length - 1 ? 'max-md:col-span-6' : sobra === 2 && i >= segmentos.length - 2 ? 'max-md:col-span-3' : '');
  return (
    <div className="grid max-w-full min-w-0 gap-1.5 max-md:w-full">
      <span id="gg-equipe" className="text-corpo font-medium">{rotulo}</span>
      <div role="group" aria-labelledby="gg-equipe" className="grid grid-cols-6 gap-px overflow-hidden rounded-controle border border-encaixe bg-linha md:flex md:flex-wrap">
        {segmentos.map((s, i) => {
          const ligado = s.chave === undefined ? ligadas.length === 0 : ligadas.includes(s.chave);
          return (
            <button
              key={s.chave ?? 'todas'}
              type="button"
              aria-pressed={ligado}
              onClick={() => aoAlternar(s.chave)}
              className={cn(
                'col-span-2 inline-flex h-11 items-center justify-center gap-1.5 bg-superficie px-3 font-cond text-corpo font-semibold whitespace-nowrap uppercase transition-colors hover:bg-passa focus-visible:-outline-offset-2 aria-pressed:bg-tinta aria-pressed:text-superficie aria-pressed:focus-visible:outline-superficie md:h-(--altura-controle) md:grow',
                estica(i),
              )}
            >
              <Check aria-hidden className={cn('size-3.5 shrink-0', !ligado && 'invisible')} strokeWidth={2.5} />
              {s.nome}
              {/* no segmento não marcado o espaço do visto vale dos dois lados: o nome fica no centro */}
              {!ligado && <span aria-hidden data-espaco-do-visto className="size-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A lista de marcação das equipes (sete ou mais): o botão "Equipes" diz quantas valem; "Todas" fica marcada quando nenhuma está. */
function ListaDeEquipes({ rotulo, grupos, ligadas, aoAlternar }: { rotulo: 'Equipe' | 'Unidade'; grupos: GrupoDaGrade[]; ligadas: string[]; aoAlternar: (chave: string | undefined) => void }) {
  const itens: { chave: string | undefined; nome: string }[] = [{ chave: undefined, nome: 'Todas' }, ...grupos.map((g) => ({ chave: g.chave, nome: nomeDoGrupo(g) }))];
  return (
    <div className="grid gap-1.5 max-md:w-full">
      <span className="text-corpo font-medium">{rotulo}</span>
      <Popover.Root>
        <Popover.Trigger className="inline-flex h-11 items-center justify-between gap-2 rounded-controle border border-encaixe bg-superficie px-3 font-cond text-corpo font-semibold hover:bg-passa md:h-(--altura-controle)">
          {`${rotulo}s`}
          {ligadas.length > 0 && <span className="rounded-full bg-tinta px-1.5 text-apoio text-superficie">{ligadas.length}</span>}
          <ChevronDown aria-hidden className="size-4 text-apagado" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={4} collisionPadding={16} className="z-50 max-h-72 w-64 overflow-auto rounded-lg border border-linha bg-superficie p-2 shadow-lg">
            <div role="group" aria-label={`${rotulo}s`} className="grid gap-0.5">
              {itens.map((i) => {
                const marcada = i.chave === undefined ? ligadas.length === 0 : ligadas.includes(i.chave);
                return (
                  <label key={i.chave ?? 'todas'} className="flex cursor-pointer items-center gap-2 rounded-controle px-2 py-2 text-corpo hover:bg-passa">
                    <Checkbox checked={marcada} onChange={() => aoAlternar(i.chave)} aria-label={i.nome} />
                    {i.nome}
                  </label>
                );
              })}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
