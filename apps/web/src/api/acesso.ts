import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AcessoDoMilitar, NovaDelegacao, NovoPapel, SenhaPeloCodigo, SenhaProvisoria } from 'contratos';
import { pedir } from './cliente';

export const consultaAcesso = (militarId: string) =>
  queryOptions({ queryKey: ['acesso', militarId], queryFn: () => pedir<AcessoDoMilitar>('GET', `/api/militares/${militarId}/acesso`) });

export const gerarSenhaProvisoria = (militarId: string) => pedir<SenhaProvisoria>('POST', `/api/militares/${militarId}/senha-provisoria`);
export const desativarAcesso = (militarId: string) => pedir<AcessoDoMilitar>('POST', `/api/militares/${militarId}/desativar-acesso`);
export const darPapel = (militarId: string, d: NovoPapel) => pedir<AcessoDoMilitar>('POST', `/api/militares/${militarId}/papeis`, d);
/** 6.100 (RN-138): o gestor titular dá os poderes de gestor a um auxiliar da unidade dele ou de baixo. A API recusa (400/403) se quem recebe não é auxiliar ali ou se o fim passa do nível de quem delega. */
export const delegarGestor = (militarId: string, d: NovaDelegacao) => pedir<AcessoDoMilitar>('POST', `/api/militares/${militarId}/delegacoes`, d);
export const encerrarPapel = (papelId: string, ate: string) => pedir<AcessoDoMilitar>('POST', `/api/papeis/${papelId}/encerrar`, { ate });
/** A troca da senha provisória pela definitiva (a tela "Crie a sua senha"). */
export const trocarSenha = (novaSenha: string) => pedir<null>('POST', '/api/eu/senha', { novaSenha });

/** Primeiro acesso e "Esqueci minha senha": pede o código ao e-mail institucional da ficha. A resposta é a mesma exista o e-mail ou não. */
export const pedirCodigo = (email: string) => pedir<{ mensagem: string }>('POST', '/api/acesso/codigo', { email });
/** Cria a senha com o código que chegou por e-mail. */
export const criarSenhaComCodigo = (d: SenhaPeloCodigo) => pedir<{ ok: true }>('POST', '/api/acesso/senha', d);

export const atualizarAcesso = (queryClient: QueryClient, militarId: string) => queryClient.invalidateQueries({ queryKey: ['acesso', militarId] });
