import { describe, expect, it } from 'vitest';
import { tipoDoLink } from '../src/acervo.ts';

// 6.245.3: o link do material reconhecido pelo endereço (YouTube, Drive, imagem e PDF); o resto é "outro" e só abre em nova aba. Endereços fictícios.
describe('tipoDoLink', () => {
  it('YouTube: watch?v=, youtu.be e shorts viram o endereço de incorporar do youtube-nocookie', () => {
    const embed = 'https://www.youtube-nocookie.com/embed/AbC123_-xyZ';
    for (const link of [
      'https://www.youtube.com/watch?v=AbC123_-xyZ',
      'https://youtube.com/watch?v=AbC123_-xyZ&t=30s',
      'https://m.youtube.com/watch?v=AbC123_-xyZ',
      'https://youtu.be/AbC123_-xyZ',
      'https://youtu.be/AbC123_-xyZ?si=abc',
      'https://www.youtube.com/shorts/AbC123_-xyZ',
      'http://www.youtube.com/watch?v=AbC123_-xyZ',
    ]) expect(tipoDoLink(link), link).toEqual({ tipo: 'youtube', embutir: embed });
  });

  it('um link do YouTube sem id (ou com id que não é id) é "outro"', () => {
    for (const link of ['https://www.youtube.com/watch', 'https://www.youtube.com/', 'https://youtu.be/', 'https://www.youtube.com/watch?v=', 'https://www.youtube.com/watch?v=a"><script>', 'https://www.youtube.com/@canal']) {
      expect(tipoDoLink(link), link).toEqual({ tipo: 'outro', embutir: null });
    }
  });

  it('Drive: /file/d/<id>/... vira o /preview', () => {
    expect(tipoDoLink('https://drive.google.com/file/d/1AbC_dEf-9/view?usp=sharing')).toEqual({ tipo: 'drive', embutir: 'https://drive.google.com/file/d/1AbC_dEf-9/preview' });
    expect(tipoDoLink('https://drive.google.com/file/d/1AbC_dEf-9/edit')).toEqual({ tipo: 'drive', embutir: 'https://drive.google.com/file/d/1AbC_dEf-9/preview' });
    // pasta, documento e o que não é arquivo ficam "outro"
    for (const link of ['https://drive.google.com/drive/folders/1AbC', 'https://docs.google.com/document/d/1AbC/edit', 'https://drive.google.com/file/d//view']) {
      expect(tipoDoLink(link), link).toEqual({ tipo: 'outro', embutir: null });
    }
  });

  it('imagem e PDF pela extensão do endereço, sem contar a query', () => {
    for (const ext of ['png', 'jpg', 'jpeg', 'gif', 'webp', 'PNG', 'JPG']) {
      const link = `https://exemplo.test/fotos/aula.${ext}?v=2#topo`;
      expect(tipoDoLink(link), link).toEqual({ tipo: 'imagem', embutir: link });
    }
    expect(tipoDoLink('https://exemplo.test/manuais/regulamento.pdf')).toEqual({ tipo: 'pdf', embutir: 'https://exemplo.test/manuais/regulamento.pdf' });
    expect(tipoDoLink('https://exemplo.test/manuais/regulamento.PDF?download=1')).toEqual({ tipo: 'pdf', embutir: 'https://exemplo.test/manuais/regulamento.PDF?download=1' });
    // a extensão só na query não conta
    expect(tipoDoLink('https://exemplo.test/ver?arquivo=aula.pdf')).toEqual({ tipo: 'outro', embutir: null });
  });

  it('o resto é "outro", sem embutir; o que não é http(s) ou não é endereço também', () => {
    expect(tipoDoLink('https://exemplo.test/pagina')).toEqual({ tipo: 'outro', embutir: null });
    expect(tipoDoLink('https://exemplo.test/video.mp4')).toEqual({ tipo: 'outro', embutir: null });
    for (const link of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://exemplo.test/a.pdf', 'não é link', '']) {
      expect(tipoDoLink(link), link).toEqual({ tipo: 'outro', embutir: null });
    }
  });

  it('o nome do servidor tem de ser o do YouTube e o do Drive, e não só parecido', () => {
    for (const link of ['https://youtube.com.exemplo.test/watch?v=AbC123_-xyZ', 'https://exemplo.test/youtube.com/watch?v=AbC123_-xyZ', 'https://notyoutube.com/watch?v=AbC123_-xyZ', 'https://drive.google.com.exemplo.test/file/d/1AbC/view']) {
      expect(tipoDoLink(link), link).toEqual({ tipo: 'outro', embutir: null });
    }
  });
});
