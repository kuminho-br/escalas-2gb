import { useQuery } from '@tanstack/react-query';
import type { IdDoModuloComSituacao } from 'contratos';
import { Link } from '@tanstack/react-router';
import { consultaPerfisDeTeste } from '@/api/laboratorio';
import { mensagemDe } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { useTrocarDePerfil } from './trocar-de-perfil';

/**
 * Escolher o perfil de teste (6.59): cada um com o nome. Serve para entrar no Laboratório (o cartão da tela inicial); dentro do Laboratório a troca é pela faixa, com o nível e o usuário (6.137), que
 * faz a mesma troca (`useTrocarDePerfil`). Escolher liga o modo, limpa as consultas e leva à tela inicial do Laboratório.
 */
export function EscolherPerfil({ aberto, aoFechar, aoEscolher, atual, modulo, paraRetornos = false }: { aberto: boolean; aoFechar: () => void; /** o que fazer quando o perfil foi trocado (sem ele, o mesmo que `aoFechar`) */ aoEscolher?: () => void; atual?: string; /** 6.244.2: a escolha é para este módulo em desenvolvimento; a pessoa fica na tela em que está */ modulo?: IdDoModuloComSituacao; /** 6.244.3: o administrador vê o atalho para os Retornos do Laboratório (a carta solta saiu da tela inicial) */ paraRetornos?: boolean }) {
  const perfis = useQuery({ ...consultaPerfisDeTeste(), enabled: aberto });
  const { trocar, trocando, erro } = useTrocarDePerfil(aoEscolher ?? aoFechar, modulo);

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Escolha um perfil de teste</DialogTitle>
          <DialogDescription>Você usa o sistema como esse perfil, com dados de teste. Nada do que fizer aqui vale.</DialogDescription>
        </DialogHeader>
        {perfis.isError && <p role="alert" className="text-corpo text-alerta">{mensagemDe(perfis.error)}</p>}
        {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
        <ul className="grid gap-2">
          {perfis.data?.map((p) => (
            <li key={p.perfilId}>
              <Button type="button" variant="secundario" disabled={trocando} aria-current={p.perfilId === atual ? 'true' : undefined} onClick={() => void trocar(p.perfilId)} className="w-full justify-start">
                {p.nome}
              </Button>
            </li>
          ))}
        </ul>
        {paraRetornos && (
          <Link to="/laboratorio/retornos" onClick={aoFechar} className="text-corpo font-medium text-vinho-texto underline underline-offset-2">
            Ver os retornos
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}
