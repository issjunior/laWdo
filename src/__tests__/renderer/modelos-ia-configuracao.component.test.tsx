import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelosIAPage } from '@/pages/ModelosIAPage';
import { ImagensPage } from '@/pages/ImagensPage';

const obter = vi.fn<(chave: string) => Promise<{ success: boolean; data?: unknown }>>();
const salvar = vi.fn().mockResolvedValue({ success: true });
const obterEstadoCredenciais = vi.fn();

beforeEach(() => {
  obter.mockReset();
  salvar.mockReset().mockResolvedValue({ success: true });
  obter.mockResolvedValue({ success: true, data: null });
  obterEstadoCredenciais.mockReset().mockResolvedValue({ success: false });
  Object.assign(window.ipcAPI, { configuracao: { obter, salvar }, ia: { obterEstadoCredenciais } });
});

// As abas do Radix ativam no mouseDown, e não no click.
const abrirAba = (nome: string) => fireEvent.mouseDown(screen.getByRole('tab', { name: new RegExp(`^${nome}`) }), { button: 0 });

describe('configurações de IA', () => {
  it('seleciona os padrões econômicos sem gravar configurações ausentes', async () => {
    render(<ImagensPage />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar prévia do editor' })).toBeEnabled());

    expect(within(screen.getByRole('radiogroup', { name: 'Perfil da prévia no editor' }))
      .getByRole('radio', { name: /^Econômico/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(screen.getByRole('radiogroup', { name: 'Qualidade da imagem enviada para descrição' }))
      .getByRole('radio', { name: /^Econômica/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/Limite atual: 480–640 px/)).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
    expect(within(screen.getByRole('radiogroup', { name: 'Perfil da figura do laudo' }))
      .getByRole('radio', { name: /^Máxima economia/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('salva o perfil do laudo e a nova qualidade para IA de forma independente', async () => {
    render(<ImagensPage />);
    const laudo = within(screen.getByRole('radiogroup', { name: 'Perfil da figura do laudo' }));
    const ia = within(screen.getByRole('radiogroup', { name: 'Qualidade da imagem enviada para descrição' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar perfil do laudo' })).toBeEnabled());
    fireEvent.click(laudo.getByRole('radio', { name: /^Nítido/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil do laudo' }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith('perfil_figura_laudo', 'nitido', 'string', 'Perfil da figura do laudo e PDF'));
    expect(ia.getByRole('radio', { name: /^Econômica/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(ia.getByRole('radio', { name: /^Muito econômica/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar qualidade para IA' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Salvar qualidade para IA' }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith('qualidade_imagem_ia', JSON.stringify({ versao: 1, qualidade: 'muito_economica' }), 'json', 'Qualidade da imagem enviada para descrição por IA'));
  });

  it('mostra uma comparação sobreposta por grupo e destaca a escolha atual', async () => {
    render(<ImagensPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar perfil do laudo' })).toBeEnabled());
    expect(screen.getAllByRole('img', { name: /Comparação proporcional dos limites de imagem/ })).toHaveLength(3);
    const laudo = within(screen.getByRole('radiogroup', { name: 'Perfil da figura do laudo' }));
    expect(laudo.getAllByRole('radio').map(opcao => opcao.textContent)).toEqual([
      expect.stringContaining('Nítido'), expect.stringContaining('Equilibrado'),
      expect.stringContaining('Compacto'), expect.stringContaining('Máxima economia'),
    ]);
    const nitido = laudo.getByRole('radio', { name: /^Nítido/ });
    nitido.focus();
    expect(nitido).toHaveFocus();
    fireEvent.click(nitido);
    expect(screen.getByRole('img', { name: 'Comparação proporcional dos limites de imagem. Selecionado: Nítido' })).toBeInTheDocument();
    const ia = within(screen.getByRole('radiogroup', { name: 'Qualidade da imagem enviada para descrição' }));
    fireEvent.click(ia.getByRole('radio', { name: /^Original/ }));
    expect(screen.getByRole('img', { name: /Selecionado: Original, tamanho variável/ })).toBeInTheDocument();
  });

  it('carrega preferências válidas já salvas e conserva os dois grupos independentes', async () => {
    obter.mockImplementation(async chave => ({
      success: true,
      data: chave === 'perfil_previa_editor' ? 'nitido'
        : chave === 'qualidade_imagem_ia' ? JSON.stringify({ versao: 1, qualidade: 'alta' }) : null,
    }));
    render(<ImagensPage />);

    const previa = within(screen.getByRole('radiogroup', { name: 'Perfil da prévia no editor' }));
    const ia = within(screen.getByRole('radiogroup', { name: 'Qualidade da imagem enviada para descrição' }));
    await waitFor(() => expect(previa.getByRole('radio', { name: /^Nítido/ })).toHaveAttribute('aria-checked', 'true'));
    expect(ia.getByRole('radio', { name: /^Alta/ })).toHaveAttribute('aria-checked', 'true');
    expect(salvar).not.toHaveBeenCalled();

    fireEvent.click(previa.getByRole('radio', { name: /^Econômico/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar prévia do editor' }));
    await waitFor(() => expect(salvar).toHaveBeenCalledExactlyOnceWith(
      'perfil_previa_editor', 'economico', 'string', 'Perfil da prévia de imagens do editor',
    ));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar qualidade para IA' })).toBeEnabled());
    expect(ia.getByRole('radio', { name: /^Alta/ })).toHaveAttribute('aria-checked', 'true');

    salvar.mockClear();
    fireEvent.click(ia.getByRole('radio', { name: /^Econômica/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar qualidade para IA' }));
    await waitFor(() => expect(salvar).toHaveBeenCalledExactlyOnceWith(
      'qualidade_imagem_ia', JSON.stringify({ versao: 1, qualidade: 'economica' }), 'json', 'Qualidade da imagem enviada para descrição por IA',
    ));
    expect(previa.getByRole('radio', { name: /^Econômico/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('impede salvar chaves quando uma leitura falha e libera após nova tentativa', async () => {
    render(<ModelosIAPage />);

    await waitFor(() => expect(screen.getByText(/Não foi possível carregar as configurações do provedor/i)).toBeInTheDocument());
    expect(screen.getByRole('tab', { name: /^Conexão/ })).toHaveAccessibleName(/falha de leitura/);
    expect(screen.getByRole('button', { name: 'Salvar Configurações' })).toBeDisabled();
    expect(salvar).not.toHaveBeenCalled();

    obterEstadoCredenciais.mockResolvedValue({ success: true, data: { groqConfigurada: false, geminiConfigurada: false, protegida: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar Configurações' })).toBeEnabled());
    expect(screen.getByRole('tab', { name: /^Conexão/ })).not.toHaveAccessibleName(/falha de leitura/);
  });

  it.each([
    ['perfil_resposta_ia', 'as preferências das respostas', 'Salvar preferências', 'Respostas'],
    ['privacidade_ia', 'a privacidade', 'Salvar privacidade do conteúdo', 'Privacidade'],
  ])('bloqueia o grupo %s quando sua leitura falha', async (chaveComFalha, nomeGrupo, nomeBotao, aba) => {
    obter.mockImplementation(async chave => chave === chaveComFalha
      ? { success: false }
      : { success: true, data: null });
    render(<ModelosIAPage />);
    abrirAba(aba);

    await waitFor(() => expect(screen.getByText(`Não foi possível carregar ${nomeGrupo}`)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: nomeBotao })).toBeDisabled();
    expect(salvar).not.toHaveBeenCalled();
  });

  it('permite regravar a privacidade corrompida, partindo do modo protegido', async () => {
    let privacidade = '{invalido';
    obter.mockImplementation(async chave => ({ success: true, data: chave === 'privacidade_ia' ? privacidade : null }));
    salvar.mockImplementation(async (_chave: string, valor: string) => { privacidade = valor; return { success: true }; });
    render(<ModelosIAPage />);
    abrirAba('Privacidade');
    await screen.findByText(/os envios à IA estão bloqueados/);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar privacidade do conteúdo' }));

    await waitFor(() => expect(screen.queryByText(/os envios à IA estão bloqueados/)).not.toBeInTheDocument());
    expect(salvar).toHaveBeenCalledExactlyOnceWith('privacidade_ia', JSON.stringify({ versao: 1, enviarConteudoIntegral: false }), 'json', expect.any(String));
  });

  it.each([
    ['qualidade_imagem_ia', 'a qualidade para IA', 'Salvar qualidade para IA', 'Salvar prévia do editor'],
    ['perfil_figura_laudo', 'o perfil da figura do laudo', 'Salvar perfil do laudo', 'Salvar qualidade para IA'],
    ['perfil_previa_editor', 'a prévia do editor', 'Salvar prévia do editor', 'Salvar perfil do laudo'],
  ])('bloqueia somente o grupo %s quando a leitura falha e libera após nova tentativa', async (chaveComFalha, nome, bloqueado, permitido) => {
    let falhar = true;
    obter.mockImplementation(async chave => chave === chaveComFalha && falhar
      ? { success: false }
      : { success: true, data: null });
    render(<ImagensPage />);
    await screen.findByText(`Não foi possível carregar ${nome}`);
    expect(screen.getByRole('button', { name: bloqueado })).toBeDisabled();
    await waitFor(() => expect(screen.getByRole('button', { name: permitido })).toBeEnabled());

    falhar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(screen.getByRole('button', { name: bloqueado })).toBeEnabled());
    expect(screen.queryByText(`Não foi possível carregar ${nome}`)).not.toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });

  it('trata a rejeição da leitura como falha apenas do próprio bloco', async () => {
    obter.mockImplementation(async chave => {
      if (chave === 'perfil_figura_laudo') throw new Error('sem acesso');
      return { success: true, data: null };
    });
    render(<ImagensPage />);
    await screen.findByText('Não foi possível carregar o perfil da figura do laudo');
    expect(screen.getByRole('button', { name: 'Salvar perfil do laudo' })).toBeDisabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar qualidade para IA' })).toBeEnabled());
  });

  it.each([
    ['qualidade_imagem_ia', '{invalido', 'Salvar qualidade para IA', JSON.stringify({ versao: 1, qualidade: 'economica' })],
    ['perfil_figura_laudo', 'gigante', 'Salvar perfil do laudo', 'maxima_economia'],
    ['perfil_previa_editor', 'gigante', 'Salvar prévia do editor', 'economico'],
  ])('permite regravar o valor inválido de %s partindo do padrão', async (chaveInvalida, gravado, botao, esperado) => {
    obter.mockImplementation(async chave => ({ success: true, data: chave === chaveInvalida ? gravado : null }));
    render(<ImagensPage />);
    await screen.findByText(/formato inválido/);

    fireEvent.click(screen.getByRole('button', { name: botao }));

    await screen.findByText('Preferência salva.');
    expect(screen.queryByText(/formato inválido/)).not.toBeInTheDocument();
    expect(salvar).toHaveBeenCalledExactlyOnceWith(chaveInvalida, esperado, expect.any(String), expect.any(String));
  });

  it('indica a alteração não salva apenas no bloco editado e remove após salvar', async () => {
    render(<ImagensPage />);
    const botao = screen.getByRole('button', { name: 'Salvar perfil do laudo' });
    await waitFor(() => expect(botao).toBeEnabled());
    expect(screen.queryByText('Alteração não salva')).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Perfil da figura do laudo' })).getByRole('radio', { name: /^Compacto/ }));
    expect(screen.getAllByText('Alteração não salva')).toHaveLength(1);
    fireEvent.click(botao);

    await screen.findByText('Preferência salva.');
    expect(screen.queryByText('Alteração não salva')).not.toBeInTheDocument();
  });

  it.each(['resposta', 'rejeicao'])('mostra falha de gravação %s e permite tentar novamente sem alterar os outros grupos', async falha => {
    if (falha === 'resposta') salvar.mockResolvedValueOnce({ success: false, error: 'Sem permissão' });
    else salvar.mockRejectedValueOnce(new Error('Sem permissão'));
    render(<ImagensPage />);
    const botao = screen.getByRole('button', { name: 'Salvar perfil do laudo' });
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Perfil da figura do laudo' })).getByRole('radio', { name: /^Compacto/ }));
    fireEvent.click(botao);
    await screen.findByText('Sem permissão');
    expect(botao).toBeEnabled();
    fireEvent.click(botao);
    await screen.findByText('Preferência salva.');
    expect(salvar).toHaveBeenCalledTimes(2);
    expect(salvar.mock.calls.every(([chave, valor]) => chave === 'perfil_figura_laudo' && valor === 'compacto')).toBe(true);
  });
});
