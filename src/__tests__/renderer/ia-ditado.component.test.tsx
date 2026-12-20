import { StrictMode, type ComponentProps } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompositorIa } from '@/components/ai/CompositorIa';
import { opcoesModelosIa } from '@shared/catalogos/modelos-ia.catalogo';

const mocks = vi.hoisted(() => ({ encerrar: vi.fn(), iniciar: vi.fn(), fala: { valor: true } }));

vi.mock('@/components/ai/ditado/gravador-voz', () => ({ iniciarGravadorVoz: mocks.iniciar }));
vi.mock('@/components/ai/ditado/audio-wav', () => ({
  decodificarAudio: async () => new Float32Array(10),
  limitarDuracao: (amostras: Float32Array) => amostras,
  possuiFalaAudivel: () => mocks.fala.valor,
  gerarWav: () => new Uint8Array(10),
}));

const transcrever = vi.fn();
const cancelar = vi.fn();
const concluirGravacao = vi.fn();

beforeEach(() => {
  mocks.fala.valor = true;
  concluirGravacao.mockImplementation(async () => new Blob(['voz']));
  mocks.iniciar.mockImplementation(async () => ({ lerNivel: () => 0.2, concluir: concluirGravacao, encerrar: mocks.encerrar }));
  transcrever.mockImplementation(async ({ operationId, modelo }) => ({
    success: true,
    data: { operationId, modelo, transcricao: 'calibre ponto quarenta' },
  }));
  window.ipcAPI = { ia: { transcreverAudio: transcrever, cancelar } } as unknown as typeof window.ipcAPI;
});

afterEach(() => { vi.useRealTimers(); });

const montar = (extra: Partial<ComponentProps<typeof CompositorIa>> = {}) => {
  const enviar = vi.fn();
  const selecionar = vi.fn();
  const montarTela = (troca: Partial<ComponentProps<typeof CompositorIa>> = {}) => (
    <StrictMode>
      <CompositorIa
        loading={false}
        podeEnviar
        onSendMessage={enviar}
        sugestao="Pergunta sugerida"
        rascunho=""
        memoriaConsiderada={0}
        secaoTitulo="Laudo"
        opcoesEscopo={[]}
        escopoSelecionado={-1}
        selecao={null}
        rotuloFigura={null}
        figurasPergunta={null}
        opcoesModelo={opcoesModelosIa('gemini')}
        modeloSelecionado="gemini-3.8-flash"
        onSelecionarModelo={selecionar}
        {...extra}
        {...troca}
      />
    </StrictMode>
  );
  const tela = render(montarTela());
  return { ...tela, enviar, selecionar, trocarModelo: (modelo: string) => tela.rerender(montarTela({ modeloSelecionado: modelo })) };
};

const caixa = () => screen.getByLabelText('Pergunta ao assistente IA') as HTMLTextAreaElement;
const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome });
const gravar = async () => {
  fireEvent.click(botao('Ditar pergunta'));
  return screen.findByRole('button', { name: 'Transcrever' });
};

describe('ditado na caixa de pergunta', () => {
  it('transcreve depois do texto digitado, sem enviar', async () => {
    const { enviar } = montar({ rascunho: 'Qual o' });

    fireEvent.click(await gravar());

    await waitFor(() => expect(caixa().value).toBe('Qual o calibre ponto quarenta'));
    expect(enviar).not.toHaveBeenCalled();
    expect(caixa().readOnly).toBe(false);
  });

  it('envia direto o texto completo e limpa a caixa', async () => {
    const { enviar } = montar({ rascunho: 'Qual o' });
    await gravar();

    fireEvent.click(botao('Enviar direto'));

    await waitFor(() => expect(enviar).toHaveBeenCalledWith('Qual o calibre ponto quarenta'));
    expect(caixa().value).toBe('');
    expect(transcrever).toHaveBeenCalledTimes(1);
  });

  it('sem contexto escolhido, não oferece envio direto', async () => {
    montar({ podeEnviar: false });
    await gravar();

    expect(botao('Enviar direto')).toBeDisabled();
  });

  it('não envia o que passa do limite da pergunta e avisa do corte', async () => {
    const { enviar } = montar({ rascunho: 'a'.repeat(9_990) });
    await gravar();

    fireEvent.click(botao('Enviar direto'));

    expect(await screen.findByText(/passou do limite/)).toBeInTheDocument();
    expect(enviar).not.toHaveBeenCalled();
    expect(caixa().value).toHaveLength(10_000);
  });

  it('cancela com Esc e preserva o rascunho', async () => {
    montar({ rascunho: 'rascunho' });

    fireEvent.keyDown(await gravar(), { key: 'Escape' });

    expect(screen.queryByRole('button', { name: 'Transcrever' })).not.toBeInTheDocument();
    expect(mocks.encerrar).toHaveBeenCalled();
    expect(caixa().value).toBe('rascunho');
  });

  it('ignora a resposta que chega depois do cancelamento', async () => {
    let responder: () => void = () => undefined;
    transcrever.mockImplementation(({ operationId, modelo }) => new Promise(resolve => {
      responder = () => resolve({ success: true, data: { operationId, modelo, transcricao: 'atrasada' } });
    }));
    const { enviar } = montar();
    await gravar();
    fireEvent.click(botao('Enviar direto'));
    await screen.findByText('Transcrevendo…');

    fireEvent.click(botao('Cancelar'));
    await act(async () => { responder(); });

    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(enviar).not.toHaveBeenCalled();
    expect(caixa().value).toBe('');
  });

  it('para no limite de 2 minutos e não envia sozinho', async () => {
    vi.useFakeTimers();
    montar();
    await act(async () => { fireEvent.click(botao('Ditar pergunta')); });

    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });

    expect(screen.getByText('Limite de 2 minutos atingido')).toBeInTheDocument();
    expect(concluirGravacao).toHaveBeenCalledTimes(1);
    expect(transcrever).not.toHaveBeenCalled();

    await act(async () => { fireEvent.click(botao('Transcrever')); });

    expect(caixa().value).toBe('calibre ponto quarenta');
  });

  it('tenta de novo com a mesma gravação depois de uma falha', async () => {
    transcrever.mockResolvedValueOnce({ success: false, error: 'SEM_CONEXAO' });
    montar();
    fireEvent.click(await gravar());
    await screen.findByRole('alert');

    fireEvent.click(botao('Tentar novamente'));

    await waitFor(() => expect(caixa().value).toBe('calibre ponto quarenta'));
    expect(mocks.iniciar).toHaveBeenCalledTimes(1);
  });

  it('usa na nova tentativa o modelo escolhido depois da falha', async () => {
    transcrever.mockResolvedValueOnce({ success: false, error: 'MODELO_INDISPONIVEL' });
    const { trocarModelo } = montar();
    fireEvent.click(await gravar());
    await screen.findByRole('alert');

    trocarModelo('gemini-3.5-flash-lite');
    fireEvent.click(botao('Tentar novamente'));

    await waitFor(() => expect(caixa().value).toBe('calibre ponto quarenta'));
    expect(transcrever.mock.calls.map(([pedido]) => pedido.modelo)).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite']);
    expect(mocks.iniciar).toHaveBeenCalledTimes(1);
  });

  it('não envia silêncio e grava de novo na nova tentativa', async () => {
    mocks.fala.valor = false;
    montar();
    fireEvent.click(await gravar());
    expect(await screen.findByText(/Nenhuma fala/)).toBeInTheDocument();
    expect(transcrever).not.toHaveBeenCalled();

    fireEvent.click(botao('Tentar novamente'));

    await screen.findByRole('button', { name: 'Transcrever' });
    expect(mocks.iniciar).toHaveBeenCalledTimes(2);
  });

  it('orienta quando o acesso ao microfone é negado', async () => {
    mocks.iniciar.mockRejectedValueOnce(new Error('MICROFONE_NEGADO'));
    montar();

    fireEvent.click(botao('Ditar pergunta'));

    expect(await screen.findByText(/acesso ao microfone foi negado/)).toBeInTheDocument();
  });

  it('libera o microfone quando o painel é desmontado', async () => {
    const { unmount } = montar();
    await gravar();
    mocks.encerrar.mockClear();

    unmount();

    expect(mocks.encerrar).toHaveBeenCalled();
  });

  it('explica o modelo sem áudio e oferece a troca', async () => {
    const { selecionar } = montar({
      modeloSelecionado: 'openai/gpt-oss-120b',
      opcoesModelo: [...opcoesModelosIa('groq'), ...opcoesModelosIa('gemini')],
    });
    const indisponivel = botao('Ditar pergunta (indisponível)');
    expect(indisponivel).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(indisponivel);
    fireEvent.click(await screen.findByRole('button', { name: /^Usar / }));

    expect(selecionar).toHaveBeenCalledWith('gemini-3.5-flash-lite');
    expect(mocks.iniciar).not.toHaveBeenCalled();
  });
});
