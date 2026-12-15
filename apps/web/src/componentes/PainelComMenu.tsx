import { useId, type ReactNode } from 'react';
import { Selecao } from '@/componentes/Selecao';
import { Tabs, TabsList, TabsTrigger } from '@/componentes/ui/tabs';

/**
 * Uma seção do painel: `valor` vai no endereço, `nome` aparece no menu. `bloco` (6.183) reúne as seções em blocos com título, na ordem em que vêm (as seguidas do mesmo bloco ficam juntas); `nova` põe o selo "Nova".
 */
export type SecaoDoMenu = { valor: string; nome: string; bloco?: string; nova?: boolean };

/** As seções em blocos: a sequência das que têm o mesmo `bloco` vira um grupo; sem `bloco`, um grupo só, sem título. */
function emBlocos(secoes: SecaoDoMenu[]): { titulo?: string; secoes: SecaoDoMenu[] }[] {
  const blocos: { titulo?: string; secoes: SecaoDoMenu[] }[] = [];
  for (const s of secoes) {
    const ultimo = blocos.at(-1);
    if (ultimo && ultimo.titulo === s.bloco) ultimo.secoes.push(s);
    else blocos.push({ titulo: s.bloco, secoes: [s] });
  }
  return blocos;
}

/**
 * O painel de seções das Configurações e da Estrutura: um menu vertical à esquerda (a seção escolhida marcada) e o conteúdo ao lado. No celular o menu
 * vira uma lista de opções no alto. Com uma seção só, não há menu: a pessoa vê direto o conteúdo. Os filhos são os `TabsContent` de cada seção.
 */
export function PainelComMenu({ secoes, valor, aoEscolher, rotulo, children }: { secoes: SecaoDoMenu[]; valor: string; aoEscolher: (valor: string) => void; rotulo: string; children: ReactNode }) {
  const idDosTitulos = useId();
  if (secoes.length <= 1) {
    return (
      <Tabs value={valor} onValueChange={aoEscolher} className="gap-0">
        {children}
      </Tabs>
    );
  }
  const blocos = emBlocos(secoes);
  return (
    <Tabs value={valor} onValueChange={aoEscolher} orientation="vertical" className="flex-col gap-4 md:flex-row md:gap-10">
      {/* celular: uma lista de opções no alto */}
      <div className="md:hidden">
        <Selecao aria-label={rotulo} value={valor} onChange={(e) => aoEscolher(e.target.value)}>
          {blocos.map((b, i) =>
            b.titulo ? (
              <optgroup key={b.titulo} label={b.titulo}>
                {b.secoes.map((s) => <option key={s.valor} value={s.valor}>{s.nome}</option>)}
              </optgroup>
            ) : (
              b.secoes.map((s) => <option key={`${i}-${s.valor}`} value={s.valor}>{s.nome}</option>)
            ),
          )}
        </Selecao>
      </div>
      {/* computador: o menu vertical, com a seção escolhida marcada pela barra vinho */}
      <TabsList aria-label={rotulo} className="hidden w-56 shrink-0 gap-0 self-start overflow-visible border-b-0 p-0 md:flex md:flex-col md:items-stretch">
        {blocos.map((b, i) => (
          <div key={b.titulo ?? i} role="presentation" className={i > 0 ? 'mt-4' : undefined}>
            {/* o leitor de tela lê o título na ordem do texto e, ao passar pelas seções, como a descrição de cada uma (o `tablist` não aceita um grupo no meio) */}
            {b.titulo && <span id={`${idDosTitulos}-${i}`} className="block px-3 pb-1 text-apoio text-apagado">{b.titulo}</span>}
            {b.secoes.map((s) => (
              <TabsTrigger
                key={s.valor}
                value={s.valor}
                aria-describedby={b.titulo ? `${idDosTitulos}-${i}` : undefined}
                className="h-auto w-full flex-none justify-start rounded-none border-0 border-l-2 border-linha px-3 py-2 text-left text-corpo whitespace-normal after:hidden hover:bg-fundo/70 data-[state=active]:border-tinta data-[state=active]:bg-passa data-[state=active]:font-semibold data-[state=active]:text-tinta"
              >
                {s.nome}{s.nova && ' '}
                {s.nova && <span className="ml-auto rounded-xs bg-pendencia-fundo px-1.5 text-apoio font-semibold text-pendencia">Nova</span>}
              </TabsTrigger>
            ))}
          </div>
        ))}
      </TabsList>
      <div className="min-w-0 flex-1">{children}</div>
    </Tabs>
  );
}
