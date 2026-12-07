import type { CampoDoPedido, FichaMilitar } from 'contratos';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAviso } from '@/componentes/resposta/useAviso';
import { BotaoEditar, CartaoDaSecao, MarcaEditando, SoConsulta } from '@/componentes/minha-ficha/CartaoDaSecao';
import { estaVazio, nomeDoCampo, textoDoValor } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';
import { camposDaSecao, NOME_DA_SECAO_DA_FICHA, ROTULO_DO_CAMPO_DA_FICHA, textoDoCampoDaFicha, valorDaFichaDoMilitar, type SecaoDeCampos } from './campos';
import { EdicaoAberta } from './contexto';
import { PedidoNoCampo } from './PedidoNoCampo';

/** O pedido do militar que a seção mostra: os campos que esperam, por campo, e se quem olha decide. */
export type PedidoDaSecao = { campos: Map<string, CampoDoPedido>; podeDecidir: boolean; souEu: (por: string) => boolean };

/** Um dado em leitura: o rótulo, o valor de hoje e, embaixo, o pedido do militar naquele campo. */
function Dado({ campo, rotulo, texto, largo, vazio, pedido, militarId }: { campo: string; rotulo: string; texto: string; largo?: boolean; vazio: boolean; pedido?: { campo: CampoDoPedido; podeDecidir: boolean; souEu: (por: string) => boolean }; militarId: string }) {
  return (
    <div data-campo-da-ficha={campo} className={cn('grid min-w-0 content-start gap-0.5 rounded-controle', largo && 'col-span-full')}>
      <dt className="flex min-h-5 items-center gap-2 text-apoio text-apagado">{rotulo}</dt>
      <dd className="m-0 grid min-w-0 justify-items-start gap-1">
        <span className={cn('font-medium [overflow-wrap:anywhere]', vazio && 'font-normal text-apagado')}>{texto}</span>
        {pedido && <PedidoNoCampo campo={pedido.campo} militarId={militarId} podeDecidir={pedido.podeDecidir} souEu={pedido.souEu} />}
      </dd>
    </div>
  );
}

/**
 * Uma seção de campos da ficha (mockup aprovado, 6.130): abre para leitura, com o pedido do militar no próprio campo, e "Editar" abre só ela, com o formulário de sempre (`editor`), "Salvar" e "Cancelar"; o salvo vale na hora,
 * sem virar pedido. Quem não pode mudar a seção vê o cadeado com "Quem muda: …" (a seção fica com o fundo mais claro). Só uma seção abre por vez. `aoFechar` fecha a edição (ao cancelar ou depois de salvar).
 */
export function SecaoDaFicha({
  secao, ficha, quemMuda, podeMudar, editando, outraAberta, aoEditar, aoFechar, editor, pedido,
}: {
  secao: SecaoDeCampos;
  ficha: FichaMilitar;
  /** "o Pecúlio", "as Escalas e o Pecúlio": quem muda a seção, para o cadeado. */
  quemMuda: string;
  podeMudar: boolean;
  editando: boolean;
  /** Outra seção está aberta: o "Editar" desta fica apagado. */
  outraAberta: boolean;
  aoEditar: () => void;
  aoFechar: () => void;
  editor: ReactNode;
  pedido?: PedidoDaSecao;
}) {
  const titulo = NOME_DA_SECAO_DA_FICHA[secao];
  const avisar = useAviso();
  const raiz = useRef<HTMLDivElement>(null);
  const jaAbriu = useRef(false);
  // ao abrir, o foco vai ao primeiro campo; ao fechar, volta ao "Editar" da seção
  useEffect(() => {
    if (editando) {
      jaAbriu.current = true;
      raiz.current?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')?.focus();
    } else if (jaAbriu.current) {
      jaAbriu.current = false;
      raiz.current?.querySelector<HTMLElement>(`[data-editar="${secao}"]`)?.focus();
    }
  }, [editando, secao]);
  const lateral = editando ? <MarcaEditando /> : podeMudar ? <BotaoEditar secao={secao} bloqueado={outraAberta} aoClicar={aoEditar} /> : <SoConsulta texto={`Quem muda: ${quemMuda}`} />;
  const dados = camposDaSecao(secao).flatMap(({ campo, largo, pedido: doMilitar }) => {
    if (doMilitar) {
      const valor = valorDaFichaDoMilitar(ficha, campo);
      return [{ campo, rotulo: nomeDoCampo(campo), texto: textoDoValor(campo, valor), vazio: estaVazio(campo, valor), largo, pedir: true }];
    }
    const texto = textoDoCampoDaFicha(ficha, campo);
    return texto === undefined ? [] : [{ campo, rotulo: ROTULO_DO_CAMPO_DA_FICHA[campo] ?? campo, texto: texto ?? 'Sem registro', vazio: !texto, largo, pedir: false }];
  });
  return (
    <div ref={raiz} id={`pf-sec-${secao}`} className="scroll-mt-3">
      <CartaoDaSecao titulo={titulo} lateral={lateral} consulta={!podeMudar && !editando} editando={editando}>
        {editando ? (
          <EdicaoAberta.Provider value={{ cancelar: aoFechar, salvou: () => { avisar({ texto: `${titulo}: salvo. Já vale na ficha.` }); aoFechar(); } }}>
            <div className="pt-1">{editor}</div>
          </EdicaoAberta.Provider>
        ) : (
          <dl className="my-3.75 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-6 gap-y-3.5">
            {dados.map((d) => {
              const doPedido = d.pedir ? pedido?.campos.get(d.campo) : undefined;
              return (
                <Dado
                  key={d.campo}
                  campo={d.campo}
                  rotulo={d.rotulo}
                  texto={d.texto}
                  vazio={d.vazio}
                  largo={d.largo}
                  militarId={ficha.id}
                  pedido={doPedido && pedido ? { campo: doPedido, podeDecidir: pedido.podeDecidir, souEu: pedido.souEu } : undefined}
                />
              );
            })}
          </dl>
        )}
      </CartaoDaSecao>
    </div>
  );
}
