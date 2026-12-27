import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { ChaveDeAjuda } from 'contratos';
import { useEffect, useState } from 'react';
import { consultaAjuda } from '@/api/ajuda';
import { Button } from '@/componentes/ui/button';
import { useAjuda } from './ProvedorDeAjuda';
import { TextoDeAjuda } from './TextoDeAjuda';

/**
 * O botão "?" da ajuda (6.91), ao lado do título da tela: abre a janela flutuante com o texto daquela chave. Só aparece quando o texto da chave chegou (nunca há botão sem texto) e
 * há a janela para abri-lo. O nome acessível é "Ajuda: {nome da tela}" e a dica, "Ajuda".
 * Quando o botão some (a função que ele explica foi desligada), a janela dele fecha. Com `dentro` (dentro de uma janela modal, como a pré-escala, onde a janela flutuante ficaria inerte
 * atrás dela), o texto abre num bloco logo abaixo, dentro da própria janela, e não na flutuante; o pai é uma linha que quebra (`flex-wrap`), e o bloco ocupa a linha de baixo.
 */
export function BotaoDeAjuda({ chave, dentro = false }: { chave: ChaveDeAjuda; dentro?: boolean }) {
  const unidadeId = useRouteContext({ from: '/_app', select: (c) => c.eu.unidade.id });
  const ajuda = useAjuda();
  const lista = useQuery(consultaAjuda(unidadeId));
  const [bloco, setBloco] = useState(false);
  const texto = lista.data?.find((t) => t.chave === chave);
  const fecharSe = ajuda?.fecharSe;
  // quando o botão some (a função foi desligada), a janela flutuante dele fecha; o botão do modo dentro nunca a abre, então não mexe nela
  useEffect(() => (dentro ? undefined : () => fecharSe?.(chave)), [fecharSe, chave, dentro]);
  if (!ajuda || !texto) return null;
  const aberta = dentro ? bloco : ajuda.aberta === chave;
  const botao = (
    <Button
      type="button"
      variant="discreto"
      size="icon-sm"
      aria-label={`Ajuda: ${texto.rotulo}`}
      title="Ajuda"
      aria-haspopup={dentro ? undefined : 'dialog'}
      aria-expanded={aberta}
      className="shrink-0 rounded-full border border-encaixe text-apagado aria-expanded:border-tinta aria-expanded:text-tinta max-md:size-11"
      onClick={(e) => (dentro ? setBloco((v) => !v) : ajuda.alternar(chave, e.currentTarget))}
    >
      <span aria-hidden className="font-cond text-corpo font-bold">?</span>
    </Button>
  );
  if (!dentro) return botao;
  return (
    <>
      {botao}
      {bloco && (
        <div role="region" aria-label={`Ajuda: ${texto.rotulo}`} className="w-full basis-full rounded-controle border border-linha bg-fundo p-3 text-corpo font-normal text-tinta">
          <TextoDeAjuda texto={texto.texto} />
        </div>
      )}
    </>
  );
}
