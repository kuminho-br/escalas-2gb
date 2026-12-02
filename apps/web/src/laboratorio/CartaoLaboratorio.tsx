import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { CartaDoModulo } from '@/componentes/inicio/CartaDoModulo';
import type { TamanhoDaCarta } from '@/lib/cartas-da-inicial';
import { EscolherPerfil } from './EscolherPerfil';

/** A carta do Laboratório na tela inicial (6.59): para todo militar com conta. Abre a escolha do perfil de teste. */
export function CartaoLaboratorio({ tamanho }: { tamanho: TamanhoDaCarta }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <CartaDoModulo nome="Laboratório" situacao="Experimente as ferramentas novas com dados de teste." Icone={FlaskConical} foto={null} arte="faixa-do-laboratorio" tamanho={tamanho} aoClicar={() => setAberto(true)} />
      <EscolherPerfil aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}
