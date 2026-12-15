import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { saida } from '@/api/cliente';
import { consultaEu } from '@/api/eu';
import { podeDescartar } from '@/componentes/AlteracoesPendentes';
import { authCliente } from '@/auth-cliente';
import { contaDoLaboratorio, sairDoModo } from '@/laboratorio/modo';
import { avisarOutrasAbasQueSaiu } from '@/lib/consultas';
import { esquecerPesquisas } from '@/lib/ultimas-pesquisas';
import { esquecerTemaDoAparelho } from '@/lib/tema-da-inicial';

/** O "Sair": só sai da tela quando o servidor confirmou (num computador compartilhado, a sessão não pode ficar válida). */
export function useSair() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [erroSair, setErroSair] = useState<string | null>(null);

  async function sair() {
    // pergunta antes de encerrar a sessão: se a pessoa desistir, ela continua logada e com as alterações
    if (!podeDescartar()) return;
    setErroSair(null);
    // um pedido que ainda estava no ar e volta 401 depois daqui é o próprio Sair, não uma sessão que terminou
    saida.marcar(true);
    try {
      const { error } = await authCliente.signOut();
      if (error) throw error;
    } catch {
      saida.marcar(false);
      setErroSair('Não foi possível sair. Confira a conexão e tente de novo.');
      return;
    }
    // as últimas pesquisas saem com a conta (6.188): a que sai é a real, também de dentro do Laboratório
    const conta = contaDoLaboratorio() ?? queryClient.getQueryData(consultaEu.queryKey)?.usuario.id;
    if (conta) esquecerPesquisas(conta);
    // quem sai da conta sai do Laboratório também: a próxima entrada, nesta aba, é no real
    sairDoModo();
    // as outras abas deste navegador também saem (6.213: voltar a elas não busca mais, e o 401 que as levava ao login não vem)
    avisarOutrasAbasQueSaiu();
    // a tela de entrada abre clara, mesmo de uma tela de fora do app (criar a senha, sem lotação), onde nada a limpou
    esquecerTemaDoAparelho();
    queryClient.clear();
    queryClient.setQueryData(consultaEu.queryKey, null);
    await navigate({ to: '/entrar', ignoreBlocker: true });
  }
  return { sair, erroSair };
}
