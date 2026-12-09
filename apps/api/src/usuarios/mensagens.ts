// Os textos fixos das contas (fase 6): iguais na API e nas telas.
export const MSG_SEM_EMAIL = 'Preencha o e-mail institucional para dar acesso.';
export const MSG_SENHA_VENCIDA = 'Sua senha provisória venceu. Peça uma senha nova ao auxiliar administrativo da sua seção.';
export const MSG_CRIE_A_SENHA = 'Crie a sua senha antes de continuar.';
export const MSG_UNICO_ADMIN = 'Você é o único administrador. Dê o nível a outra pessoa antes.';
export const MSG_ULTIMO_GESTOR = 'Você não pode encerrar o seu último nível de acesso de gestor. Peça a outro gestor ou ao administrador.';
// 6.100 (RN-138): o gestor delegado
export const MSG_ADMIN_DA_DIRETO = 'O administrador dá o nível de gestor direto.';
export const MSG_SO_TITULAR = 'Só o gestor titular dá, delega ou encerra o nível de gestor.';
export const MSG_SO_AUXILIAR_RECEBE = 'Só recebe a delegação quem é auxiliar administrativo nesta unidade.';
export const MSG_DELEGACAO_DESDE_HOJE = 'O início da delegação não pode ser antes de hoje.';
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const msgDelegacaoPassaDoFim = (fim: string) => `A delegação não pode passar do fim do seu nível de gestor (${dataBr(fim)}).`;
export const msgDelegacaoComecaDepoisDoFim = (fim: string) => `A delegação não pode começar depois do fim do seu nível de gestor (${dataBr(fim)}).`;
export const msgDelegacaoComecaDepoisDoAuxiliar = (fim: string) => `A delegação não pode começar depois do fim do nível de auxiliar dessa pessoa (${dataBr(fim)}).`;
export const MSG_AUXILIAR_DE_DELEGADO = 'Esta pessoa é gestor delegado nesta unidade: só o gestor titular encerra o nível de auxiliar dela.';
export const msgDelegacaoJaComecou = (inicio: string) => `Há uma delegação em vigor que começou em ${dataBr(inicio)}. Escolha uma data a partir dela ou encerre antes a delegação.`;
