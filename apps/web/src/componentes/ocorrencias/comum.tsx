// Peças das telas dos cadastros das ocorrências (6.210.1), no desenho da prancha 2.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { gravarCadastro } from '@/api/ocorrencias-cadastros';
import { foiCancelado, mensagemDe } from '@/api/cliente';

export const QUADRO = 'grid content-start gap-2 rounded-xl border border-linha bg-superficie p-4';
export const TITULO_DO_QUADRO = 'flex flex-wrap items-center gap-2 font-cond text-nome font-semibold';
export const CONTA = 'rounded-full bg-passa px-2 text-apoio font-semibold';

/** Grava no cadastro e guarda a frase da recusa; `gravar` devolve se deu certo. */
export function useGravarCadastro() {
  const queryClient = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const gravar = async (metodo: 'POST' | 'PATCH' | 'PUT' | 'DELETE', caminho: string, corpo?: unknown): Promise<boolean> => {
    setErro(null);
    setGravando(true);
    try {
      await gravarCadastro(queryClient, metodo, caminho, corpo);
      return true;
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
      return false;
    } finally {
      setGravando(false);
    }
  };
  return { gravar, erro, gravando };
}

export const Recusa = ({ texto }: { texto: string | null }) => (texto ? <p role="alert" className="text-sm text-alerta">{texto}</p> : null);
