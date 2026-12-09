import { useContext } from 'react';
import { SoConsulta } from '@/componentes/minha-ficha/CartaoDaSecao';
import { DentroDaFichaNova } from './contexto';

/** "Quem muda: o Pecúlio": o cadeado à direita do título de uma seção que a pessoa não pode mudar. Só aparece na ficha refeita (6.130); nas outras telas não desenha nada. */
export function CadeadoDaSecao({ quem }: { quem: string }) {
  return useContext(DentroDaFichaNova) ? <SoConsulta texto={`Quem muda: ${quem}`} /> : null;
}
