import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelosIAPage } from '@/pages/ModelosIAPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const obter = vi.fn<(chave: string) => Promise<{ success: boolean; data?: unknown }>>();
const salvar = vi.fn();
const obterEstadoCredenciais = vi.fn();
const salvarCredenciais = vi.fn();
const testarConexao = vi.fn();
const cancelar = vi.fn();

let gravado: Record<string, string>;
let chaves: { groqConfigurada: boolean; geminiConfigurada: boolean; protegida: boolean };

beforeEach(() => {
  gravado = {};
  chaves = { groqConfigurada: true, geminiConfigurada: false, protegida: true };
  obter.mockReset().mockImplementation(async chave => ({ success: true, data: gravado[chave] ?? null }));
  salvar.mockReset().mockImplementation(async (chave: string, valor: string) => { gravado[chave] = valor; return { success: true }; });
  obterEstadoCredenciais.mockReset().mockImplementation(async () => ({ success: true, data: chaves }));
  salvarCredenciais.mockReset().mockResolvedValue({ success: true });
  testarConexao.mockReset().mockResolvedValue({ success: true });
  cancelar.mockReset().mockResolvedValue({ success: true });
  Object.assign(window.ipcAPI, {
    configuracao: { obter, salvar },
    ia: { obterEstadoCredenciais, salvarCredenciais, testarConexao, cancelar },
    logInfo: vi.fn(),
    logError: vi.fn(),
  });
});

const abrirPagina = () => render(<MemoryRouter><ModelosIAPage /></MemoryRouter>);
const aba = (nome: string) => screen.getByRole('tab', { name: new RegExp(`^${nome}`) });
// As abas do Radix ativam no mouseDown, e não no click.
const abrirAba = (nome: string) => fireEvent.mouseDown(aba(nome), { button: 0 });
const faixa = () => within(screen.getByRole('region', { name: 'Em uso' }));
const botaoTestar = () => screen.getByRole('button', { name: 'Testar Conexão' });
const botaoSalvar = () => screen.getByRole('button', { name: 'Salvar Configurações' });
const campoChave = () => screen.getByLabelText(/^Chave de API/, { selector: 'input' });
const escolher = (nome: RegExp) => fireEvent.click(screen.getByRole('radio', { name: nome }));
const aguardarLeitura = () => waitFor(() => expect(botaoTestar()).toBeEnabled());

function manterTestePendente() {
  let resolver: (resposta: { success: boolean; error?: string }) => void = () => undefined;
  testarConexao.mockImplementation(() => new Promise(concluir => { resolver = concluir; }));
  return (resposta: { success: boolean; error?: string }) => resolver(resposta);
}

describe('faixa "Em uso" e salvamento da conexão', () => {
  it('mostra o que está gravado e não o rascunho', async () => {
    abrirPagina();
    await aguardarLeitura();

    escolher(/^Google Gemini/);

    expect(faixa().getByText('OpenAI/GPT-OSS/120B')).toBeInTheDocument();
    expect(faixa().getByText('Salva')).toBeInTheDocument();
    expect(aba('Conexão')).toHaveAccessibleName(/alteração não salva/);
  });

  it('envia só a chave digitada, limpa o campo e atualiza a faixa', async () => {
    abrirPagina();
    await aguardarLeitura();
    escolher(/^Google Gemini/);
    fireEvent.change(campoChave(), { target: { value: ' chave-de-teste ' } });

    fireEvent.click(botaoSalvar());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Configurações salvas com sucesso!'));
    expect(salvarCredenciais).toHaveBeenCalledExactlyOnceWith({ gemini: 'chave-de-teste' });
    expect(campoChave()).toHaveValue('');
    expect(faixa().getByText('Google/Gemini 3.5/Flash-Lite')).toBeInTheDocument();
    expect(faixa().getByText('Salva')).toBeInTheDocument();
    expect(aba('Conexão')).not.toHaveAccessibleName(/alteração não salva/);
  });

  it('salva sem alteração e mantém as chaves guardadas quando o campo está em branco', async () => {
    abrirPagina();
    await aguardarLeitura();

    fireEvent.click(botaoSalvar());

    await waitFor(() => expect(salvarCredenciais).toHaveBeenCalledExactlyOnceWith({}));
  });

  it('após falha parcial relê o gravado, preserva o rascunho e mostra o erro', async () => {
    salvar.mockImplementation(async (chave: string, valor: string) => {
      if (chave === 'modelo_gemini_padrao') return { success: false, error: 'Disco cheio' };
      gravado[chave] = valor;
      return { success: true };
    });
    abrirPagina();
    await aguardarLeitura();
    escolher(/^Google Gemini/);
    escolher(/Gemini 3\.8/);

    fireEvent.click(botaoSalvar());

    await screen.findByText('Disco cheio');
    await waitFor(() => expect(faixa().getByText('Google/Gemini 3.5/Flash-Lite')).toBeInTheDocument());
    expect(screen.getByRole('radio', { name: /Gemini 3\.8/ })).toHaveAttribute('aria-checked', 'true');
    expect(aba('Conexão')).toHaveAccessibleName(/alteração não salva/);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('remove a chave somente após a confirmação', async () => {
    abrirPagina();
    await aguardarLeitura();

    fireEvent.click(screen.getByRole('button', { name: 'Remover chave' }));
    expect(salvarCredenciais).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(faixa().getByText('Não configurada')).toBeInTheDocument());
    expect(salvarCredenciais).toHaveBeenCalledExactlyOnceWith({ groq: '' });
  });
});

describe('teste de conexão', () => {
  it('continua ao trocar de aba e pode ser cancelado', async () => {
    const concluir = manterTestePendente();
    abrirPagina();
    await aguardarLeitura();
    fireEvent.click(botaoTestar());

    abrirAba('Privacidade');
    abrirAba('Conexão');
    expect(screen.getByText(/Testando conexão/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancelar teste/ }));
    expect(cancelar).toHaveBeenCalledTimes(1);
    await act(async () => { concluir({ success: false, error: 'CANCELADO' }); });

    expect(screen.getByText('Teste cancelado')).toBeInTheDocument();
  });

  it.each([
    ['provedor', () => escolher(/^Google Gemini/)],
    ['modelo', () => escolher(/^Alibaba\/Qwen/)],
    ['chave', () => fireEvent.change(campoChave(), { target: { value: 'outra' } })],
  ])('descarta o resultado ao mudar %s', async (_campo, mudar) => {
    abrirPagina();
    await aguardarLeitura();
    fireEvent.click(botaoTestar());
    await screen.findByText('Conexão validada');

    mudar();

    expect(screen.queryByText('Conexão validada')).not.toBeInTheDocument();
  });

  it('cancela e ignora a resposta quando o provedor muda durante o teste', async () => {
    const concluir = manterTestePendente();
    abrirPagina();
    await aguardarLeitura();
    fireEvent.click(botaoTestar());

    escolher(/^Google Gemini/);
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Testando conexão/)).not.toBeInTheDocument();
    await act(async () => { concluir({ success: true }); });

    expect(screen.queryByText('Conexão validada')).not.toBeInTheDocument();
  });

  it('cancela o teste em andamento ao sair da página', async () => {
    manterTestePendente();
    const pagina = abrirPagina();
    await aguardarLeitura();
    fireEvent.click(botaoTestar());

    pagina.unmount();

    expect(cancelar).toHaveBeenCalledTimes(1);
  });

  it('oferece configurar o proxy quando ele exige autenticação', async () => {
    testarConexao.mockResolvedValue({ success: false, error: 'PROXY_AUTENTICACAO' });
    abrirPagina();
    await aguardarLeitura();

    fireEvent.click(botaoTestar());

    await screen.findByText('Proxy exige autenticação');
    expect(screen.getByRole('button', { name: 'Configurar proxy' })).toBeInTheDocument();
  });
});

describe('demais abas', () => {
  it('limpa o marcador e atualiza a faixa ao regravar a privacidade corrompida', async () => {
    gravado.privacidade_ia = '{invalido';
    abrirPagina();
    await waitFor(() => expect(aba('Privacidade')).toHaveAccessibleName(/falha de leitura/));
    expect(faixa().getByText(/Corrompida/)).toBeInTheDocument();
    abrirAba('Privacidade');

    fireEvent.click(screen.getByRole('button', { name: 'Salvar privacidade do conteúdo' }));

    await waitFor(() => expect(aba('Privacidade')).not.toHaveAccessibleName(/falha de leitura/));
    expect(faixa().getByText('Modo protegido')).toBeInTheDocument();
  });

  it('marca o rascunho de privacidade sem alterar a faixa até salvar', async () => {
    abrirPagina();
    await aguardarLeitura();
    abrirAba('Privacidade');

    escolher(/^Modo protegido/);

    expect(aba('Privacidade')).toHaveAccessibleName(/alteração não salva/);
    expect(faixa().getByText('Conteúdo integral')).toBeInTheDocument();
  });

  it('mostra a falha de gravação de uma tarefa junto do botão e mantém o rascunho', async () => {
    abrirPagina();
    await aguardarLeitura();
    abrirAba('Tarefas');
    fireEvent.change(screen.getByLabelText('Instrução de redação'), { target: { value: 'Seja breve.' } });
    salvar.mockResolvedValue({ success: false, error: 'Sem permissão' });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar instrução de reescrita' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem permissão');
    expect(screen.getByLabelText('Instrução de redação')).toHaveValue('Seja breve.');
    expect(aba('Tarefas')).toHaveAccessibleName(/alteração não salva/);
  });
});
