import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VisorDoMaterial } from '@/componentes/acervo/VisorDoMaterial';

// 6.245.3: o material abre na tela, pelo tipo do link (YouTube, Drive, imagem e PDF); o resto fica só no "Abrir em nova aba". Endereços fictícios.
const abrirEmNovaAba = (link: string) => {
  const a = screen.getByRole('link', { name: 'Abrir em nova aba' });
  expect(a).toHaveAttribute('href', link);
  expect(a).toHaveAttribute('target', '_blank');
  expect(a).toHaveAttribute('rel', 'noopener noreferrer');
};

describe('o visor do material', () => {
  it('YouTube: um quadro com o endereço de incorporar sem cookies, e o botão de abrir em nova aba', () => {
    const link = 'https://www.youtube.com/watch?v=AbC123_-xyZ';
    const { container } = render(<VisorDoMaterial titulo="Aula em vídeo" link={link} />);
    const quadro = container.querySelector('iframe')!;
    expect(quadro).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/AbC123_-xyZ');
    expect(quadro).toHaveAttribute('title', 'Aula em vídeo');
    // o quadro não manda na aba: sem `allow-top-navigation`; o YouTube abre as janelas dele fora da proteção
    expect(quadro.getAttribute('sandbox')).toContain('allow-popups-to-escape-sandbox');
    expect(quadro.getAttribute('sandbox')).not.toContain('allow-top-navigation');
    abrirEmNovaAba(link);
    expect(screen.queryByText(/qualquer pessoa com o link/)).toBeNull();
  });

  it('Drive: o quadro de visualização, a frase do compartilhamento e o botão', () => {
    const link = 'https://drive.google.com/file/d/1AbC_dEf-9/view?usp=sharing';
    const { container } = render(<VisorDoMaterial titulo="Manual" link={link} />);
    expect(container.querySelector('iframe')).toHaveAttribute('src', 'https://drive.google.com/file/d/1AbC_dEf-9/preview');
    expect(screen.getByText('Se não abrir, o arquivo precisa estar compartilhado como "qualquer pessoa com o link".')).toBeInTheDocument();
    abrirEmNovaAba(link);
  });

  it('PDF: o quadro com o próprio endereço; se o quadro der erro de carga, fica só o botão', () => {
    const link = 'https://exemplo.test/manuais/regulamento.pdf';
    const { container } = render(<VisorDoMaterial titulo="Regulamento" link={link} />);
    const quadro = container.querySelector('iframe')!;
    expect(quadro).toHaveAttribute('src', link);
    // o PDF vem de um servidor qualquer: o quadro tem proteção e não troca a aba do sistema
    expect(quadro.getAttribute('sandbox')).toContain('allow-scripts');
    expect(quadro.getAttribute('sandbox')).not.toContain('allow-top-navigation');
    abrirEmNovaAba(link);
    fireEvent.error(quadro);
    expect(container.querySelector('iframe')).toBeNull();
    abrirEmNovaAba(link);
  });

  it('imagem: a imagem na tela, com o título como descrição, e o botão', () => {
    const link = 'https://exemplo.test/fotos/aula.png?v=2';
    const { container } = render(<VisorDoMaterial titulo="Foto da aula" link={link} />);
    expect(screen.getByRole('img', { name: 'Foto da aula' })).toHaveAttribute('src', link);
    expect(container.querySelector('iframe')).toBeNull();
    abrirEmNovaAba(link);
  });

  it('o resto: só o botão de abrir em nova aba, sem quadro nem imagem', () => {
    const link = 'https://exemplo.test/pagina';
    const { container } = render(<VisorDoMaterial titulo="Página" link={link} />);
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    abrirEmNovaAba(link);
  });
});
