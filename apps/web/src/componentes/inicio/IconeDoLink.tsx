import type { IconeDaGaleria, LinkUtil } from 'contratos';
import { Banknote, CalendarDays, Cross, FileText, Flame, Folder, Globe, Link as Corrente, Mail, Map as Mapa, MessagesSquare, Newspaper, Phone, Plus, Shield, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A galeria de ícones dos links úteis (6.102.3): o desenho e o nome que a leitura de tela ouve. A ordem é a do contrato. */
export const DESENHO_DA_GALERIA: Record<IconeDaGaleria, { Icone: LucideIcon; nome: string }> = {
  documento: { Icone: FileText, nome: 'Documento' },
  email: { Icone: Mail, nome: 'E-mail' },
  portal: { Icone: Globe, nome: 'Portal' },
  link: { Icone: Corrente, nome: 'Link' },
  dinheiro: { Icone: Banknote, nome: 'Dinheiro' },
  jornal: { Icone: Newspaper, nome: 'Jornal' },
  telefone: { Icone: Phone, nome: 'Telefone' },
  calendario: { Icone: CalendarDays, nome: 'Calendário' },
  mapa: { Icone: Mapa, nome: 'Mapa' },
  pasta: { Icone: Folder, nome: 'Pasta' },
  escudo: { Icone: Shield, nome: 'Escudo' },
  cruz: { Icone: Cross, nome: 'Cruz' },
  chama: { Icone: Flame, nome: 'Chama' },
  conversa: { Icone: MessagesSquare, nome: 'Conversa' },
};

/**
 * O ícone de um link, num quadrado chanfrado: o desenho da galeria, as iniciais sobre a cor escolhida, ou o PNG da pessoa (ajustado ao quadrado, sem cortar). `src` troca a imagem do servidor pela
 * do arquivo ainda não enviado (a prévia da janela). É decoração: o nome do link é dito ao lado.
 */
export function IconeDoLink({ link, tamanho = 48, src, className }: { link: Pick<LinkUtil, 'id' | 'icone'>; tamanho?: number; src?: string | null; className?: string }) {
  const { icone } = link;
  const medida = { width: tamanho, height: tamanho };
  const quadro = cn('chanfrado-menor grid flex-none place-items-center overflow-hidden', className);
  if (icone.tipo === 'iniciais') {
    return (
      <span aria-hidden data-icone-do-link="iniciais" className={cn(quadro, 'font-cond text-bloco font-bold tracking-wide text-white')} style={{ ...medida, background: icone.cor }}>
        {icone.iniciais}
      </span>
    );
  }
  if (icone.tipo === 'imagem') {
    const origem = src === undefined ? `/api/eu/links/${link.id}/imagem` : src;
    return (
      <span aria-hidden data-icone-do-link="imagem" className={cn(quadro, 'bg-casco2')} style={medida}>
        {/* sem imagem ainda (a prévia antes de escolher o arquivo), o lugar dela */}
        {origem ? <img src={origem} alt="" className="size-full object-contain" /> : <Plus className="size-1/2 text-apagado" />}
      </span>
    );
  }
  const { Icone } = DESENHO_DA_GALERIA[icone.galeria];
  return (
    <span aria-hidden data-icone-do-link="galeria" className={cn(quadro, 'bg-casco2 text-tinta', className)} style={medida}>
      <Icone className="size-1/2" />
    </span>
  );
}
