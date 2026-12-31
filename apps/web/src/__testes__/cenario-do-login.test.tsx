import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { abrir, simularApi } from './apoio';

// O cenário da tela de entrar (6.67; desde a 9.3, a foto do combate e a coluna vinho profundo: o que a tela mostra está em marca-nas-telas.test.tsx). Aqui ficam a foto que não carrega e os arquivos.
const TELAS = [
  { rota: '/entrar', nome: 'o login' },
  { rota: '/primeiro-acesso', nome: 'o primeiro acesso' },
  { rota: '/esqueci-a-senha', nome: 'o esqueci minha senha' },
];

describe.each(TELAS)('$nome', ({ rota }) => {
  it('Review Focus 2: se a foto não carrega, a tela continua utilizável (o fundo é vinho liso)', async () => {
    simularApi({ '/api/eu': { status: 401 } });
    abrir(rota);
    await screen.findByRole('img', { name: 'Brasão do CBMPE' });
    const foto = screen.getByRole('main').querySelector('.cenario-login__fundo img')!;
    fireEvent.error(foto);
    const formulario = screen.getByRole('main').querySelector('form')!;
    expect(formulario).toBeInTheDocument();
    // o primeiro campo aceita o que a pessoa digita; no login, o botão Entrar continua habilitado (nas outras telas ele espera o e-mail)
    expect(formulario.querySelector('input')).toBeEnabled();
    if (rota === '/entrar') expect(formulario.querySelector('button[type="submit"]')).toBeEnabled();
  });
});

describe('os arquivos', () => {
  it('/quartel.png saiu: o arquivo não existe mais e nenhum arquivo do site o cita', () => {
    expect(existsSync(join(process.cwd(), 'public', 'quartel.png'))).toBe(false);
    expect(existsSync(join(process.cwd(), 'public', 'quartel.jpg'))).toBe(true);
    const citam: string[] = [];
    const varrer = (pasta: string) => {
      for (const n of readdirSync(pasta)) {
        const p = join(pasta, n);
        if (statSync(p).isDirectory()) varrer(p);
        else if (/\.(tsx?|css|html)$/.test(n) && !p.includes('__testes__') && readFileSync(p, 'utf8').includes('quartel.png')) citam.push(p);
      }
    };
    varrer(join(process.cwd(), 'src'));
    expect(readFileSync(join(process.cwd(), 'index.html'), 'utf8')).not.toContain('quartel.png');
    expect(citam).toEqual([]);
  });
});
