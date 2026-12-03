import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { consultaCapa } from '@/api/publicacoes';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';

/** A capa de uma publicação (6.102.5). No real, a imagem direta; no Laboratório, o arquivo baixado pela API do modo (a imagem direta não leva o cabeçalho). */
export function CapaDaPublicacao({ id, className }: { id: string; className?: string }) {
  const emLaboratorio = useModoLaboratorio();
  const arquivo = useQuery({ ...consultaCapa(id), enabled: emLaboratorio }).data;
  const [endereco, setEndereco] = useState<string | null>(null);
  useEffect(() => {
    if (!emLaboratorio || !arquivo) return;
    const novo = URL.createObjectURL(arquivo);
    setEndereco(novo);
    return () => URL.revokeObjectURL(novo);
  }, [arquivo, emLaboratorio]);
  const src = emLaboratorio ? endereco : `/api/publicacoes/${id}/capa`;
  return src ? <img src={src} alt="" className={className} /> : null;
}
