import type { Servico } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.265 (RN-174): o campo "Quem tira" na ficha do serviço. Dados fictícios.
const servico = (extra: Partial<Servico> = {}): Servico => ({
  id: 's1', nome: 'Plantão fictício', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, quemTira: 'ambas', ativo: true, fixo: false, turnos: [], ...extra,
});
function api(s: Servico, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/servicos/s1': { status: 200, corpo: s },
    ...extra,
  });
}

describe('"Quem tira" no cadastro do serviço (6.265)', () => {
  it('o campo mostra as três opções, com o valor gravado e a ajuda', async () => {
    api(servico({ quemTira: 'adm' }));
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Quem tira');
    expect(within(campo).getAllByRole('option').map((o) => o.textContent)).toEqual(['Pronto', 'ADM', 'As duas']);
    expect(campo).toHaveValue('adm');
    expect(campo).toHaveAccessibleDescription('Quem pode ser escalado neste serviço, pela jornada.');
  });

  it('mudar o valor e salvar manda quemTira no PATCH', async () => {
    const f = api(servico(), { 'PATCH /api/servicos/s1': { status: 200, corpo: servico({ quemTira: 'pronto' }) } });
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Quem tira');
    expect(campo).toHaveValue('ambas');
    fireEvent.change(campo, { target: { value: 'pronto' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/servicos/s1')).toMatchObject({ quemTira: 'pronto' }));
  });

  it('o serviço de cima (herdado) só se lê: o campo fica desligado', async () => {
    api(servico({ herdadoDe: '2º GB', quemTira: 'pronto' }));
    abrir('/servicos/s1');
    expect(await screen.findByLabelText('Quem tira')).toBeDisabled();
  });

  it('a resposta sem a marca (um servidor antigo) vale "as duas"', async () => {
    api({ ...servico(), quemTira: undefined });
    abrir('/servicos/s1');
    expect(await screen.findByLabelText('Quem tira')).toHaveValue('ambas');
  });
});
