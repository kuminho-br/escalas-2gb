import { useQuery } from '@tanstack/react-query';
import { consultaPerfisDeTeste } from '@/api/laboratorio';
import { mensagemDe } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { useTrocarDePerfil } from './trocar-de-perfil';

/**
 * Escolher o perfil de teste (6.59): cada um com o nome. Serve para entrar no Laboratório (o cartão da tela inicial); dentro do Laboratório a troca é pela faixa, com o nível e o usuário (6.137), que
 * faz a mesma troca (`useTrocarDePerfil`). Escolher liga o modo, limpa as consultas e leva à tela inicial do Laboratório.
 */
export function EscolherPerfil({ aberto, aoFechar, atual }: { aberto: boolean; aoFechar: () => void; atual?: string }) {
  const perfis = useQuery({ ...consultaPerfisDeTeste(), enabled: aberto });
  const { trocar, trocando, erro } = useTrocarDePerfil(aoFechar);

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
      </DialogContent>
    </Dialog>
  );
}
