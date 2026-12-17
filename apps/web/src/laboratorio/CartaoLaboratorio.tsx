import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { CartaDoModulo } from '@/componentes/inicio/CartaDoModulo';
import type { TamanhoDaCarta } from '@/lib/cartas-da-inicial';
import { EscolherPerfil } from './EscolherPerfil';

/**
 * A carta do Laboratório na tela inicial (6.59): para o administrador e os liberados (6.244.2). Abre a escolha do perfil de teste. Os Retornos não têm mais carta (6.244.3): o administrador chega a eles
 * por um atalho na janela da escolha (`paraRetornos`), e lá o trilho do Laboratório os traz.
 */
export function CartaoLaboratorio({ tamanho, fotoDaUnidade, emEvidenciaAte, paraRetornos = false }: { tamanho: TamanhoDaCarta; fotoDaUnidade?: string; emEvidenciaAte?: string; paraRetornos?: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <CartaDoModulo nome="Laboratório" situacao="Experimente as ferramentas novas com dados de teste." Icone={FlaskConical} foto={null} modulo="laboratorio" fotoDaUnidade={fotoDaUnidade} emEvidenciaAte={emEvidenciaAte} tamanho={tamanho} aoClicar={() => setAberto(true)} />
      <EscolherPerfil aberto={aberto} aoFechar={() => setAberto(false)} paraRetornos={paraRetornos} />
    </>
  );
}
