import { useEffect, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { Selecao } from '@/componentes/Selecao';
import { Label } from '@/componentes/ui/label';
import { NAO_VAI_AO_ESE, type OpcaoDoEse } from '@/lib/ese';
import { cn } from '@/lib/utils';

/**
 * Um campo de equivalência do ESE (6.264.1): uma lista de escolha com as opções do catálogo e, em cima delas, "Não vai ao ESE" (vazio). Grava ao escolher, pela rota própria do cadastro
 * (`aoEscolher`), e mostra a recusa da API embaixo, voltando à escolha de antes. `opcoes` ainda indefinidas (o catálogo carregando) deixam o campo desligado.
 */
export function CampoDoEse({ id, rotulo, nomeAcessivel, valor, opcoes, desabilitado = false, ajuda, vazio = NAO_VAI_AO_ESE, aoEscolher, className }: {
  id: string;
  rotulo: string;
  /** quando vários campos têm o mesmo rótulo na tela (um por função), o nome que o leitor de tela diz */
  nomeAcessivel?: string;
  valor: string | null;
  opcoes: OpcaoDoEse[] | undefined;
  desabilitado?: boolean;
  /** uma frase embaixo do campo, quando ele não pode ser escolhido ou precisa de explicação */
  ajuda?: string;
  /** o texto da escolha vazia; `null` tira a escolha vazia da lista (no bloco do ESE de uma unidade, voltar a seguir a de cima é um botão à parte) */
  vazio?: string | null;
  aoEscolher: (itemId: string | null) => Promise<unknown>;
  className?: string;
}) {
  const [escolhido, setEscolhido] = useState(valor ?? '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // o servidor trouxe outra marca (outra pessoa gravou, ou a ficha recarregou): o campo acompanha
  useEffect(() => setEscolhido(valor ?? ''), [valor]);

  async function mudar(novo: string) {
    setErro(null);
    setEscolhido(novo);
    setSalvando(true);
    try {
      await aoEscolher(novo === '' ? null : novo);
    } catch (e) {
      setEscolhido(valor ?? '');
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  }

  const ajudaId = ajuda ? `${id}-ajuda` : undefined;
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      <Selecao id={id} value={escolhido} disabled={desabilitado || salvando || !opcoes} aria-label={nomeAcessivel} aria-describedby={ajudaId} onChange={(e) => void mudar(e.target.value)}>
        {(vazio !== null || !opcoes) && <option value="">{opcoes ? vazio : 'Buscando as opções do ESE'}</option>}
        {(opcoes ?? []).map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
      </Selecao>
      {ajuda && <p id={ajudaId} className="text-apoio text-apagado">{ajuda}</p>}
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
    </div>
  );
}
