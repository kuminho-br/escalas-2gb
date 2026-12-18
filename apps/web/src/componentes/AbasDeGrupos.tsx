import { useEffect, useState, type ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';

export type AbaDeGrupo = { chave: string; titulo: string; quantos: number; conteudo: ReactNode };

/**
 * Os grupos de militares em abas (6.260, item 230; as abas da 6.174, que a 6.189 trocou por grupos que abrem e fecham): cada aba com a contagem de quem aparece nela (a busca e a chave de quem usa valem
 * para todas, e as contagens as acompanham). Abre na primeira aba que tem alguém (e fica nela: filtrar até zerar a aba aberta não a troca). A aba sem ninguém diz "Ninguém nesta aba." (com busca, "Ninguém com
 * esse nome nesta aba."). `irPara`: leva à aba (o militar que a recusa disse que impede). O que vier em `children` fica embaixo, fora das abas (o "Ficaram de fora"). Quem precisa que a aba
 * sobreviva a uma tela que desmonta a lista (a confirmação do Trocar) guarda a escolha por fora, em `guardada` e `aoEscolher`.
 */
export function AbasDeGrupos({ rotulo, abas, comBusca, irPara, children, guardada, aoEscolher }: { rotulo: string; abas: AbaDeGrupo[]; comBusca: boolean; irPara?: string | null; children?: ReactNode; guardada?: string | null; aoEscolher?: (chave: string) => void }) {
  const [propria, setPropria] = useState<string | null>(null);
  const escolhida = aoEscolher ? (guardada ?? null) : propria;
  const setEscolhida = (c: string) => { setPropria(c); aoEscolher?.(c); };
  const primeira = (abas.find((a) => a.quantos > 0) ?? abas[0])?.chave ?? null;
  // a primeira aba com alguém é a de quando a lista chega; depois a pessoa é quem muda (a busca não a tira da aba)
  useEffect(() => {
    if (escolhida === null && primeira !== null) setEscolhida(primeira);
  }, [escolhida, primeira]);
  useEffect(() => {
    if (irPara) setEscolhida(irPara);
  }, [irPara]);
  const aba = escolhida ?? primeira ?? '';
  return (
    <Tabs value={aba} onValueChange={setEscolhida} className="min-h-0 min-w-0 gap-3">
      <TabsList aria-label={rotulo} className="max-w-full overflow-x-auto">
        {abas.map((a) => (
          <TabsTrigger key={a.chave} value={a.chave} aria-label={`${a.titulo} (${a.quantos})`} className="px-2">
            {a.titulo}
            <span aria-hidden className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-passa px-1 text-xs leading-none font-semibold text-tinta">{a.quantos}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {abas.map((a) => (
        <TabsContent key={a.chave} value={a.chave}>
          {a.quantos === 0 ? <p className="py-2 text-apagado">{comBusca ? 'Ninguém com esse nome nesta aba.' : 'Ninguém nesta aba.'}</p> : <div className="max-h-80 overflow-y-auto">{a.conteudo}</div>}
        </TabsContent>
      ))}
      {children}
    </Tabs>
  );
}
