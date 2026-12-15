// A fila sem sinal nas telas (6.210.5), como no mockup aprovado (docs/telas/refatoracao/ocorrencias, seção "Sem sinal"): a faixa escura no alto, o selo "Não enviado" nos cartões, no detalhe e na linha do tempo,
// a pílula do celular do chefe e a lista do que falta enviar. O sinal nunca bloqueia: a pessoa continua registrando, e o que ficou no aparelho aparece, com a hora do toque, até seguir sozinho.
import { useQuery } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react';
import { useState } from 'react';
import type { Fila } from '@/api/fila-sem-sinal';
import { consultaCatalogos } from '@/api/ocorrencias';
import { Button } from '@/componentes/ui/button';
import type { ServicoDeOcorrencias } from 'contratos';
import { descricaoDoItem, horaDoItem, type ItemDaFila } from '@/lib/fila-sem-sinal';
import { cn } from '@/lib/utils';
import { hora } from './formatos';
import { Janela } from './Janela';

/** "Não enviado": o que a tela mostra mas o servidor ainda não tem. Ícone e texto juntos: a cor sozinha não diz. */
export function SeloNaoEnviado({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full bg-tinta px-2 text-apoio leading-none font-semibold whitespace-nowrap text-superficie', className)}>
      <WifiOff aria-hidden className="size-3.5" strokeWidth={1.8} />
      Não enviado
    </span>
  );
}

const registros = (n: number) => (n === 1 ? '1 registro' : `${n} registros`);
const aEnviar = (itens: ItemDaFila[]) => itens.filter((i) => !i.recusa);
const recusados = (itens: ItemDaFila[]) => itens.filter((i) => i.recusa);
/** O navegador sabe que não há rede: o "Tentar agora" não adianta. */
const semRede = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** O texto da faixa: sem sinal, com sinal e itens saindo, ou só com o que não entrou. `null`: nada a dizer. */
function textoDaFaixa(fila: Fila): { destaque?: string; texto: string } | null {
  const falta = aEnviar(fila.itens).length;
  const naoEntraram = recusados(fila.itens).length;
  if (fila.semSinal) {
    return {
      destaque: 'Sem sinal.',
      texto: falta ? `${registros(falta)} ${falta === 1 ? 'guardado' : 'guardados'} neste aparelho. Seguem sozinhos quando o sinal voltar.` : 'Você pode continuar: o que registrar fica guardado neste aparelho e segue sozinho quando o sinal voltar.',
    };
  }
  if (falta) return { texto: `Enviando ${registros(falta)}…` };
  if (naoEntraram) return { texto: naoEntraram === 1 ? '1 registro não entrou.' : `${naoEntraram} registros não entraram.` };
  return null;
}

/** A faixa escura no alto da tela: "Sem sinal." e o que está guardado. Some quando há sinal e nada a mostrar. */
export function FaixaSemSinal({ fila, servico }: { fila: Fila; servico: ServicoDeOcorrencias | undefined }) {
  const [aberta, setAberta] = useState(false);
  const t = textoDaFaixa(fila);
  if (!t) return null;
  return (
    <>
      <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-controle bg-tinta px-3.5 py-2 text-apoio text-superficie">
        <WifiOff aria-hidden className="size-4.5 shrink-0" strokeWidth={1.8} />
        <span className="min-w-0 flex-1 basis-60">
          {t.destaque && <b>{t.destaque} </b>}
          {t.texto}
        </span>
        {fila.itens.length > 0 && (
          <button type="button" onClick={() => setAberta(true)} className="min-h-8 shrink-0 font-semibold underline underline-offset-3 hover:no-underline pointer-coarse:min-h-11">
            Ver o que falta enviar
          </button>
        )}
      </div>
      {aberta && <ListaDoQueFaltaEnviar fila={fila} servico={servico} aoFechar={() => setAberta(false)} />}
    </>
  );
}

/** A pílula do alto do celular do chefe: "2 para enviar", "Sem sinal" ou "Tudo enviado". Com itens, abre a lista. */
export function EstadoDoEnvioNoTopo({ fila, servico }: { fila: Fila; servico: ServicoDeOcorrencias | undefined }) {
  const [aberta, setAberta] = useState(false);
  const falta = aEnviar(fila.itens).length;
  const pilula = 'inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full bg-superficie px-2 text-apoio leading-none font-semibold whitespace-nowrap text-tinta';
  return (
    <>
      {falta > 0 || fila.semSinal ? (
        <button type="button" className={cn(pilula, 'pointer-coarse:min-h-11')} disabled={!fila.itens.length} onClick={() => setAberta(true)}>
          <WifiOff aria-hidden className="size-3.5" strokeWidth={1.8} />
          {falta ? `${falta} para enviar` : 'Sem sinal'}
        </button>
      ) : (
        <span className="text-apoio text-white/85">Tudo enviado</span>
      )}
      {aberta && <ListaDoQueFaltaEnviar fila={fila} servico={servico} aoFechar={() => setAberta(false)} />}
    </>
  );
}

function Linha({ item, servico, catalogos, rotulo, children }: { item: ItemDaFila; servico: ServicoDeOcorrencias | undefined; catalogos: ReturnType<typeof useCatalogos>; rotulo: string; children?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 border-b border-linha py-2.5 last:border-b-0">
      <b className="font-cond text-nome leading-5.5 font-bold tabular-nums">{hora(horaDoItem(item))}</b>
      <span>{descricaoDoItem(item, servico, catalogos)}</span>
      <i className="text-apoio text-apagado not-italic">{rotulo}</i>
      {children}
    </li>
  );
}
const useCatalogos = () => useQuery(consultaCatalogos()).data;

/**
 * "N para enviar": o que está guardado neste aparelho, com a hora do toque, na ordem em que vai sair. O que a API recusou na chegada fica em "Não entraram", com a frase dela, até a pessoa tirar da lista:
 * nada some calado. (Desvios do mockup: o estado "Enviando…" no lugar de "Esperando sinal" quando há sinal, e a seção "Não entraram".)
 */
export function ListaDoQueFaltaEnviar({ fila, servico, aoFechar }: { fila: Fila; servico: ServicoDeOcorrencias | undefined; aoFechar: () => void }) {
  const catalogos = useCatalogos();
  const falta = aEnviar(fila.itens);
  const fora = recusados(fila.itens);
  const rotulo = fila.semSinal ? 'Esperando sinal' : 'Enviando…';
  return (
    <Janela
      titulo={falta.length ? `${falta.length} para enviar` : 'Nada para enviar'}
      descricao="Guardados neste aparelho. Seguem sozinhos, na ordem, quando o sinal voltar. Não feche o aplicativo antes disso."
      aoFechar={aoFechar}
      nota="Cada registro leva a hora do toque, e não a hora do envio."
      rodape={
        <Button type="button" variant="secundario" disabled={semRede() || fila.enviando || !falta.length} onClick={fila.tentarAgora}>
          Tentar agora
        </Button>
      }
    >
      {falta.length > 0 && (
        <ol aria-label="Para enviar">
          {falta.map((i) => (
            <Linha key={i.chave} item={i} servico={servico} catalogos={catalogos} rotulo={rotulo} />
          ))}
        </ol>
      )}
      {fora.length > 0 && (
        <section>
          <h3 className="font-cond text-nome leading-5.5 font-semibold">Não entraram</h3>
          <p className="text-apoio text-apagado">O sistema recusou estes registros. Confira na tela o que mudou e tire da lista quando não for mais preciso.</p>
          <ol aria-label="Não entraram">
            {fora.map((i) => (
              <Linha key={i.chave} item={i} servico={servico} catalogos={catalogos} rotulo="Não entrou">
                <p className="col-span-full text-apoio font-medium text-alerta">{i.recusa}</p>
                <Button type="button" variant="link" size="sm" className="col-span-full -ml-3 justify-self-start" aria-label={`Tirar da lista: ${descricaoDoItem(i, servico, catalogos)}`} onClick={() => fila.tirarDaLista(i.chave)}>
                  Tirar da lista
                </Button>
              </Linha>
            ))}
          </ol>
        </section>
      )}
    </Janela>
  );
}
