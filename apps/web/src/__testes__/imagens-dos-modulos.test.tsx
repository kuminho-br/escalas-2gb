import type { ImagemDoModulo } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { aplicarTema } from '@/lib/tema-da-inicial';
import { guardarUnidade } from '@/lib/unidade-de-trabalho';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.183, Tarefa 5: "Imagens dos módulos" nas Configurações do Sistema. Dados fictícios: o gestor do 2º GB, trabalhando na 1ª SB.
const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, ...EU_EXEMPLO.unidades] };
const ROTA = '/api/unidades/u-1sb/imagens-dos-modulos';
const MODULOS = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes', 'laboratorio'];
const arte = (modulo: string): ImagemDoModulo => ({ modulo, origem: 'arte', daUnidade: null, postaPor: null, postaEm: null }) as ImagemDoModulo;
const lista = (extra: Record<string, Partial<ImagemDoModulo>> = {}): ImagemDoModulo[] => MODULOS.map((m) => ({ ...arte(m), ...extra[m] }) as ImagemDoModulo);
const PROPRIA = { origem: 'propria', daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, postaPor: '1º SGT NOGUEIRA', postaEm: '2026-12-02T15:00:00.000Z' } as const;
const HERDADA = { origem: 'herdada', daUnidade: { id: 'u-gb', sigla: '2º GB' }, postaPor: 'CAP MOURA', postaEm: '2026-12-01T15:00:00.000Z' } as const;

function api(imagens: ImagemDoModulo[], extra: Parameters<typeof simularApi>[0] = {}, tema: 'padrao' | 'claro' | 'escuro' = 'padrao') {
  return simularApi({ '/api/eu': { status: 200, corpo: { ...GESTOR, tema } }, [`GET ${ROTA}`]: { status: 200, corpo: imagens }, ...extra });
}
const abrirSecao = async () => {
  guardarUnidade('u-1sb');
  abrir('/configuracoes?aba=imagens');
  return screen.findByRole('region', { name: 'Imagens dos módulos' });
};
const item = (s: HTMLElement, nome: string) => within(s).getByRole('listitem', { name: nome });
const foto = (nome = 'fachada.png', tipo = 'image/png') => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], nome, { type: tipo });

describe('Imagens dos módulos (6.183)', () => {
  it('a origem de cada uma: Arte do sistema, Foto da 1ª SB (posta por … em …) e Foto do 2º GB (vem da unidade de cima), com os botões de cada caso', async () => {
    api(lista({ escalas: PROPRIA, instrucoes: HERDADA }));
    const s = await abrirSecao();
    // o Quiz não tem bloco na tela inicial desde a 6.244.3 (é item do menu das Instruções): a API ainda o lista, e a tela não
    expect(within(s).getAllByRole('listitem')).toHaveLength(9);
    expect(within(s).queryByRole('listitem', { name: 'Quiz da instrução' })).toBeNull();
    const propria = item(s, 'Confecção de escalas');
    expect(propria).toHaveTextContent('Foto da 1ª SB, posta por 1º SGT NOGUEIRA em 02/12/2026');
    expect(within(propria).getByRole('button', { name: 'Trocar a foto' })).toBeInTheDocument();
    expect(within(propria).getByRole('button', { name: 'Voltar à arte' })).toBeInTheDocument();
    expect(within(propria).queryByRole('button', { name: /Pôr a foto/ })).toBeNull();
    const herdada = item(s, 'Instruções');
    expect(herdada).toHaveTextContent('Foto do 2º GB, vem da unidade de cima');
    expect(within(herdada).getByRole('button', { name: 'Pôr a foto da 1ª SB' })).toBeInTheDocument();
    expect(within(herdada).queryByRole('button', { name: 'Voltar à arte' })).toBeNull();
    const sistema = item(s, 'Pecúlio Digital');
    expect(sistema).toHaveTextContent('Arte do sistema');
    expect(within(sistema).getByRole('button', { name: 'Pôr a foto da 1ª SB' })).toBeInTheDocument();
  });

  it('a amostra do bloco mostra a foto sob o véu (a da unidade ou a herdada) ou a arte do módulo', async () => {
    api(lista({ escalas: PROPRIA, instrucoes: HERDADA }));
    const s = await abrirSecao();
    const comFoto = item(s, 'Confecção de escalas');
    expect(comFoto.querySelector('img')).toHaveAttribute('src', '/api/modulos/escalas/imagem?unidade=u-1sb&v=2026-12-02T15%3A00%3A00.000Z');
    expect(comFoto.querySelector('.veu')).not.toBeNull();
    expect(comFoto.querySelector('svg.arte-do-modulo')).toBeNull();
    expect(item(s, 'Instruções').querySelector('img')).not.toBeNull();
    const semFoto = item(s, 'Pecúlio Digital');
    expect(semFoto.querySelector('img')).toBeNull();
    expect(semFoto.querySelector('svg.arte-do-modulo')).not.toBeNull();
  });

  it('o campo do arquivo aceita JPG, PNG e WebP; "Pôr a foto da 1ª SB" manda o arquivo como está, num PUT do formulário', async () => {
    const f = api(lista(), { [`PUT ${ROTA}/instrucoes`]: { status: 204 } });
    const s = await abrirSecao();
    const campo = within(s).getByLabelText('Foto do módulo') as HTMLInputElement;
    expect(campo).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
    await userEvent.click(within(item(s, 'Instruções')).getByRole('button', { name: 'Pôr a foto da 1ª SB' }));
    const arquivo = foto();
    fireEvent.change(campo, { target: { files: [arquivo] } });
    await waitFor(() => expect(chamadasA(f, `PUT ${ROTA}/instrucoes`)).toBe(1));
    const chamada = f.mock.calls.find(([e, i]) => String(e).endsWith(`${ROTA}/instrucoes`) && i?.method === 'PUT')!;
    const corpo = chamada[1]!.body as FormData;
    expect(corpo).toBeInstanceOf(FormData);
    expect((corpo.get('arquivo') as File).name).toBe('fachada.png');
  });

  it('Trocar a foto manda o PUT do módulo certo; Voltar à arte manda o DELETE', async () => {
    const f = api(lista({ escalas: PROPRIA }), { [`PUT ${ROTA}/escalas`]: { status: 204 }, [`DELETE ${ROTA}/escalas`]: { status: 204 } });
    const s = await abrirSecao();
    const campo = within(s).getByLabelText('Foto do módulo') as HTMLInputElement;
    await userEvent.click(within(item(s, 'Confecção de escalas')).getByRole('button', { name: 'Trocar a foto' }));
    fireEvent.change(campo, { target: { files: [foto('nova.webp', 'image/webp')] } });
    await waitFor(() => expect(chamadasA(f, `PUT ${ROTA}/escalas`)).toBe(1));
    await userEvent.click(within(item(s, 'Confecção de escalas')).getByRole('button', { name: 'Voltar à arte' }));
    await waitFor(() => expect(chamadasA(f, `DELETE ${ROTA}/escalas`)).toBe(1));
  });

  it('o erro da API (a foto que não é imagem) aparece', async () => {
    api(lista(), { [`PUT ${ROTA}/instrucoes`]: { status: 400, corpo: { erro: 'Escolha uma imagem JPG, PNG ou WebP.' } } });
    const s = await abrirSecao();
    await userEvent.click(within(item(s, 'Instruções')).getByRole('button', { name: 'Pôr a foto da 1ª SB' }));
    fireEvent.change(within(s).getByLabelText('Foto do módulo'), { target: { files: [foto('relatorio.jpg', 'image/jpeg')] } });
    expect(await within(s).findByRole('alert')).toHaveTextContent('Escolha uma imagem JPG, PNG ou WebP.');
  });
});

// 6.212: a amostra mostra o bloco como a tela inicial vai mostrá-lo no tema da conta (no Claro, o bloco claro).
describe('Imagens dos módulos: a pré-visualização segue o tema da conta (6.212)', () => {
  afterEach(() => aplicarTema('padrao'));

  it('no Claro, as amostras levam a marca da amostra clara; no Padrão e no Escuro, não', async () => {
    api(lista(), {}, 'claro');
    const s = await abrirSecao();
    const amostras = Array.from(s.querySelectorAll('.v5-carta'));
    expect(amostras).toHaveLength(9);
    for (const a of amostras) expect(a).toHaveAttribute('data-amostra', 'clara');
  });

  it('no Padrão, as amostras ficam como estão (escuras)', async () => {
    api(lista());
    const s = await abrirSecao();
    for (const a of Array.from(s.querySelectorAll('.v5-carta'))) expect(a).not.toHaveAttribute('data-amostra');
  });

  it('o CSS do bloco claro vale também para a amostra: o fundo, a arte, o véu, a luz e a cor do texto', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'estilo-inicio-v5.css'), 'utf8').replace(/\r\n/g, '\n');
    for (const parte of ['.v5-carta', '.v5-carta .fundo', '.v5-carta .fundo .arte-do-modulo', '.v5-carta .fundo::after', '.v5-carta .fundo .veu', '.v5-carta .luz']) {
      const dentro = parte.replace('.v5-carta', ".v5-carta[data-amostra='clara']");
      expect(css, parte).toContain(`${dentro}, :root[data-inicial='clara'] ${parte} {`);
    }
  });
});
