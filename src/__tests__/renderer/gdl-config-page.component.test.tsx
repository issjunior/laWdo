import type { ReactNode } from 'react';
import type { RenderOptions } from '@testing-library/react';
import { ConexaoGdlProvider } from '@/contexts/ConexaoGdlContext';
import { act, fireEvent, render as renderOriginal, screen, waitFor } from '@testing-library/react'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIMITE_ANDAMENTO_MS } from '@/components/ui/alerta-andamento'
import { GdlConfigPage } from '@/pages/GdlConfigPage'

const ipcApiOriginal = window.ipcAPI
const configuracoes = new Map<string, string>()
type EstadoGdl = { configuradas: boolean; cpfValido: boolean; login?: string; cpfUsuario?: string; protegida?: boolean; ilegiveis?: boolean }
const obterConfiguracao = vi.fn(async (chave: string) => ({ success: true, data: configuracoes.get(chave) ?? null }))
const salvarConfiguracao = vi.fn(async (chave: string, valor: string) => {
  configuracoes.set(chave, valor)
  return { success: true }
})
const obterEstadoCredenciais = vi.fn<(ambiente: string) => Promise<{ success: boolean; data?: EstadoGdl; error?: string }>>(async ambiente => ({
  success: true,
  data: {
    login: configuracoes.get(`gdl_login_${ambiente}`) ?? '',
    cpfUsuario: configuracoes.get(`gdl_cpf_usuario_${ambiente}`) ?? '',
    protegida: true,
    configuradas: Boolean(configuracoes.get(`gdl_login_${ambiente}`) && configuracoes.get(`gdl_senha_${ambiente}`)),
    cpfValido: Boolean(configuracoes.get(`gdl_cpf_usuario_${ambiente}`) === '52998224725'),
  },
}))
const salvarCredenciais = vi.fn(async (ambiente: string, credenciais: { login: string; senha: string; cpfUsuario: string }) => {
  configuracoes.set(`gdl_login_${ambiente}`, credenciais.login)
  configuracoes.set(`gdl_senha_${ambiente}`, credenciais.senha)
  configuracoes.set(`gdl_cpf_usuario_${ambiente}`, credenciais.cpfUsuario)
  return { success: true }
})

const esperarAmbiente = (nome: string) => waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Ambiente selecionado: ${nome}`))

describe('GdlConfigPage', () => {
  beforeEach(() => {
    configuracoes.clear()
    obterConfiguracao.mockClear()
    obterConfiguracao.mockImplementation(async (chave: string) => ({ success: true, data: configuracoes.get(chave) ?? null }))
    salvarConfiguracao.mockClear()
    obterEstadoCredenciais.mockClear()
    obterEstadoCredenciais.mockImplementation(async ambiente => ({
      success: true,
      data: {
        login: configuracoes.get(`gdl_login_${ambiente}`) ?? '',
        cpfUsuario: configuracoes.get(`gdl_cpf_usuario_${ambiente}`) ?? '',
        protegida: true,
        configuradas: Boolean(configuracoes.get(`gdl_login_${ambiente}`) && configuracoes.get(`gdl_senha_${ambiente}`)),
        cpfValido: configuracoes.get(`gdl_cpf_usuario_${ambiente}`) === '52998224725',
      },
    }))
    salvarCredenciais.mockClear()
    Object.defineProperty(window, 'ipcAPI', {
      value: {
        ...ipcApiOriginal,
        configuracao: { ...ipcApiOriginal.configuracao, obter: obterConfiguracao, salvar: salvarConfiguracao },
        gdl: {
          ...ipcApiOriginal.gdl,
          onEstadoConexaoAlterado: () => () => undefined,
          obterEstadoConexao: vi.fn().mockResolvedValue({ success: true, data: { ambiente: 'producao', revisao: 0, versaoEstado: 0,
            rede: 'desconhecida', redeVerificadaEm: null, credenciais: 'pendentes', credenciaisValidadasEm: null, web: 'desconhecida', verificando: false } }),
          verificarConexao: vi.fn().mockResolvedValue({ success: false }),
          obterEstadoCredenciais,
          salvarCredenciais,
          excluirCredenciais: vi.fn().mockResolvedValue({ success: true }),
          obterPreferenciaListagem: vi.fn().mockResolvedValue({ success: true, data: { habilitada: false } }),
          definirPreferenciaListagem: vi.fn(async (habilitada: boolean) => ({ success: true, data: { habilitada } })),
          obterValidacaoSessao: vi.fn().mockResolvedValue({ success: true, data: { ambiente: 'Produção', validado: false } }),
          limparValidacaoSessao: vi.fn().mockResolvedValue({ success: true, data: { ambiente: 'Produção', validado: false } }),
        },
      },
      writable: true,
    })
  })

  afterAll(() => {
    Object.defineProperty(window, 'ipcAPI', { value: ipcApiOriginal, writable: true })
  })

  it('ativa a listagem depois de salvar credenciais e ambiente', async () => {
    render(<GdlConfigPage />)
    const salvar = screen.getByRole('button', { name: 'Salvar Configurações' })
    await waitFor(() => expect(salvar).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Login'), { target: { value: 'usuario' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha' } })
    fireEvent.change(screen.getByLabelText('CPF do usuário do GDL'), { target: { value: '529.982.247-25' } })
    fireEvent.click(salvar)
    await waitFor(() => expect(window.ipcAPI.gdl.definirPreferenciaListagem).toHaveBeenCalledWith(true))
    await waitFor(() => expect(salvarCredenciais).toHaveBeenCalledWith('producao', { login: 'usuario', senha: 'senha', cpfUsuario: '52998224725' }))
    expect(configuracoes.get('gdl_ambiente')).toBe('producao')
    expect(configuracoes.get('gdl_cpf_usuario_producao')).toBe('52998224725')
    expect(screen.getByRole('button', { name: 'Desativar listagem' })).toBeEnabled()
  })

  it('avisa que as credenciais ilegíveis precisam ser informadas de novo e retira o aviso ao salvar', async () => {
    obterEstadoCredenciais.mockResolvedValueOnce({ success: true, data: { configuradas: false, cpfValido: false, login: '', cpfUsuario: '', protegida: true, ilegiveis: true } })
    render(<GdlConfigPage />)
    const aviso = await screen.findByText(/não puderam ser lidas neste computador/)
    expect(aviso.closest('[role="alert"]')).toHaveClass('bg-amber-50')
    expect(screen.queryByText('Não há credenciais salvas para este ambiente.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Login')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Login'), { target: { value: 'usuario' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha' } })
    fireEvent.change(screen.getByLabelText('CPF do usuário do GDL'), { target: { value: '529.982.247-25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Configurações' }))
    await waitFor(() => expect(salvarCredenciais).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText(/não puderam ser lidas neste computador/)).not.toBeInTheDocument())
  })

  it('não ativa a listagem quando as credenciais não foram salvas', async () => {
    render(<GdlConfigPage />)
    const salvar = screen.getByRole('button', { name: 'Salvar Configurações' })
    await waitFor(() => expect(salvar).toBeEnabled())
    fireEvent.click(salvar)
    expect(await screen.findByText(/Preencha login, senha e CPF/)).toBeInTheDocument()
    expect(window.ipcAPI.gdl.definirPreferenciaListagem).not.toHaveBeenCalled()
  })

  it.each(['', '529982247', '11111111111', '52998224724', '52998224715'])('bloqueia salvamento com CPF ausente ou inválido: %s', async cpf => {
    render(<GdlConfigPage />)
    const salvar = screen.getByRole('button', { name: 'Salvar Configurações' })
    await waitFor(() => expect(salvar).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Login'), { target: { value: 'usuario' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha' } })
    fireEvent.change(screen.getByLabelText('CPF do usuário do GDL'), { target: { value: cpf } })
    fireEvent.click(salvar)
    expect(await screen.findByText(cpf ? /Informe um CPF válido/ : /Preencha CPF/)).toBeInTheDocument()
    expect(salvarCredenciais).not.toHaveBeenCalled()
    expect(window.ipcAPI.gdl.definirPreferenciaListagem).not.toHaveBeenCalled()
    expect(screen.getByLabelText('CPF do usuário do GDL')).toHaveAttribute('aria-invalid', 'true')
  })

  it('orienta cadastro antigo sem CPF sem desativar a listagem nem alterar credenciais', async () => {
    configuracoes.set('gdl_login_producao', 'usuario')
    configuracoes.set('gdl_senha_producao', 'senha')
    vi.mocked(window.ipcAPI.gdl.obterPreferenciaListagem).mockResolvedValue({ success: true, data: { habilitada: true }, error: '' })
    render(<GdlConfigPage />)
    expect(await screen.findByText(/Complete seu cadastro com um CPF válido/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desativar listagem' })).toBeEnabled()
    expect(salvarConfiguracao).not.toHaveBeenCalled()
    expect(window.ipcAPI.gdl.definirPreferenciaListagem).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Login'), { target: { value: 'usuario' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha' } })
    fireEvent.change(screen.getByLabelText('CPF do usuário do GDL'), { target: { value: '52998224725' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Configurações' }))
    await waitFor(() => expect(salvarCredenciais).toHaveBeenCalledWith('producao', { login: 'usuario', senha: 'senha', cpfUsuario: '52998224725' }))
  })

  it('exclui as credenciais somente após confirmar e limpa os campos', async () => {
    configuracoes.set('gdl_login_producao', 'usuario')
    configuracoes.set('gdl_senha_producao', 'senha')
    configuracoes.set('gdl_cpf_usuario_producao', '12345678901')
    render(<GdlConfigPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Excluir credenciais' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Excluir credenciais' }))
    expect(window.ipcAPI.gdl.excluirCredenciais).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^Excluir$/ }))
    await waitFor(() => expect(screen.getByLabelText('Login')).toHaveValue(''))
    expect(window.ipcAPI.gdl.excluirCredenciais).toHaveBeenCalledWith('producao')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(screen.getByLabelText('CPF do usuário do GDL')).toHaveValue('')
  })

  it('preserva as credenciais e permite tentar novamente quando a exclusão falha', async () => {
    configuracoes.set('gdl_login_producao', 'usuario')
    configuracoes.set('gdl_senha_producao', 'senha')
    vi.mocked(window.ipcAPI.gdl.excluirCredenciais).mockResolvedValueOnce({ success: false, error: 'Banco indisponível' })
    render(<GdlConfigPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Excluir credenciais' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Excluir credenciais' }))
    fireEvent.click(screen.getByRole('button', { name: /^Excluir$/ }))
    expect(await screen.findByText('Banco indisponível')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Excluir$/ })).toBeEnabled()
    expect(screen.getByLabelText('Login')).toHaveValue('usuario')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(screen.getByText(/Preenchida e guardada com segurança/)).toBeInTheDocument()
  })

  it('inicia com Homologação desabilitada quando não há configuração salva', async () => {
    render(<GdlConfigPage />)

    await waitFor(() => expect(obterConfiguracao).toHaveBeenCalledWith('gdl_homologacao_habilitada'))
    expect(screen.getByRole('button', { name: 'Habilitar ambiente de homologação' })).toHaveAttribute('aria-pressed', 'false')
    await esperarAmbiente('Produção')
    expect(screen.queryByRole('button', { name: /Homologação.*Ambiente de testes/s })).not.toBeInTheDocument()
    expect(salvarConfiguracao).not.toHaveBeenCalled()
  })

  it('usa Produção por padrão e libera Homologação pelo botão no cabeçalho', async () => {
    configuracoes.set('gdl_ambiente', 'homologacao')
    render(<GdlConfigPage />)

    await waitFor(() => expect(obterConfiguracao).toHaveBeenCalledWith('gdl_homologacao_habilitada'))
    await esperarAmbiente('Produção')
    expect(screen.queryByRole('button', { name: /Homologação.*Ambiente de testes/s })).not.toBeInTheDocument()

    const botaoHabilitar = screen.getByRole('button', { name: 'Habilitar ambiente de homologação' })
    expect(botaoHabilitar).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(botaoHabilitar)
    await waitFor(() => expect(configuracoes.get('gdl_homologacao_habilitada')).toBe('true'))
    expect(configuracoes.get('gdl_ambiente')).toBe('producao')
    expect(screen.getByRole('button', { name: /Homologação.*Ambiente de testes/s })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desabilitar ambiente de homologação' })).toHaveAttribute('aria-pressed', 'true')
    await esperarAmbiente('Produção')
  })

  it('mostra a falha ao habilitar a Homologação no início do card, junto do botão', async () => {
    render(<GdlConfigPage />)
    const habilitar = await screen.findByRole('button', { name: 'Habilitar ambiente de homologação' })
    await waitFor(() => expect(habilitar).toBeEnabled())
    salvarConfiguracao.mockRejectedValueOnce(new Error('Banco indisponível.'))
    fireEvent.click(habilitar)
    const falha = (await screen.findByText('Banco indisponível.')).closest('[role="alert"]')
    const orientacao = screen.getByText('Solicite seu acesso à API do GDL').closest('[role="alert"]')
    expect(falha?.nextElementSibling).toBe(orientacao)

    await waitFor(() => expect(habilitar).toBeEnabled())
    fireEvent.click(habilitar)
    await screen.findByRole('button', { name: 'Desabilitar ambiente de homologação' })
    expect(screen.queryByText('Banco indisponível.')).not.toBeInTheDocument()
  })

  it('seleciona Produção ao desligar Homologação e preserva as credenciais de teste', async () => {
    configuracoes.set('gdl_homologacao_habilitada', 'true')
    configuracoes.set('gdl_ambiente', 'homologacao')
    configuracoes.set('gdl_login_homologacao', 'usuario-teste')
    configuracoes.set('gdl_senha_homologacao', 'senha-teste')
    render(<GdlConfigPage />)

    await esperarAmbiente('Homologação')
    fireEvent.click(screen.getByRole('button', { name: 'Desabilitar ambiente de homologação' }))

    await waitFor(() => expect(configuracoes.get('gdl_ambiente')).toBe('producao'))
    expect(configuracoes.get('gdl_homologacao_habilitada')).toBe('false')
    expect(configuracoes.get('gdl_login_homologacao')).toBe('usuario-teste')
    expect(configuracoes.get('gdl_senha_homologacao')).toBe('senha-teste')
    await esperarAmbiente('Produção')
  })

  it('ativa e desativa a listagem sem confirmação de alteração de status', async () => {
    render(<GdlConfigPage />)
    const ativar = await screen.findByRole('button', { name: 'Ativar listagem' })
    await waitFor(() => expect(ativar).toBeEnabled())
    fireEvent.click(ativar)
    const definir = window.ipcAPI.gdl.definirPreferenciaListagem as ReturnType<typeof vi.fn>
    await waitFor(() => expect(definir).toHaveBeenCalledWith(true))
    expect(screen.queryByText(/pode marcá-las/)).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar listagem' }))
    await waitFor(() => expect(definir).toHaveBeenCalledWith(false))
  })

  it('não confirma Produção nem libera ações quando as preferências falham', async () => {
    obterConfiguracao.mockImplementation(async (chave: string) => chave === 'gdl_ambiente'
      ? { success: false, data: null }
      : { success: true, data: configuracoes.get(chave) ?? null })
    render(<GdlConfigPage />)

    expect(await screen.findByText('Ambiente não confirmado')).toBeInTheDocument()
    expect(screen.getByText('Não foi possível ler as preferências de ambiente do GDL.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar Configurações' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Testar Rede' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Validar Credenciais' })).toBeDisabled()
    expect(await screen.findByRole('button', { name: 'Ativar listagem' })).toBeEnabled()

    obterConfiguracao.mockImplementation(async (chave: string) => ({ success: true, data: configuracoes.get(chave) ?? null }))
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await esperarAmbiente('Produção')
  })

  it('oferece nova tentativa quando a leitura das preferências não responde e ignora a resposta atrasada', async () => {
    vi.useFakeTimers()
    try {
      let responderAtrasada: ((valor: { success: boolean; data: string | null }) => void) | undefined
      obterConfiguracao.mockImplementation((chave: string) => chave === 'gdl_ambiente'
        ? new Promise(resolve => { responderAtrasada = resolve })
        : Promise.resolve({ success: true, data: configuracoes.get(chave) ?? null }))
      render(<GdlConfigPage />)
      expect(screen.getByText('Carregando preferências de ambiente do GDL...')).toBeInTheDocument()
      await act(async () => { await vi.advanceTimersByTimeAsync(LIMITE_ANDAMENTO_MS) })
      expect(screen.getByText(/Está demorando mais que o esperado/)).toBeInTheDocument()

      obterConfiguracao.mockImplementation(async (chave: string) => ({ success: true, data: configuracoes.get(chave) ?? null }))
      fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
      await act(async () => { await vi.advanceTimersByTimeAsync(0) })
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ambiente selecionado: Produção')

      await act(async () => { responderAtrasada?.({ success: false, data: null }); await vi.advanceTimersByTimeAsync(0) })
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ambiente selecionado: Produção')
    } finally { vi.useRealTimers() }
  })

  it('não aceita preferência de ambiente inválida como Produção confirmada', async () => {
    configuracoes.set('gdl_ambiente', 'ambiente-desconhecido')
    render(<GdlConfigPage />)

    expect(await screen.findByText('A preferência de ambiente do GDL é inválida.')).toBeInTheDocument()
    expect(screen.getByText('Ambiente não confirmado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar Configurações' })).toBeDisabled()
  })

  it('mantém a preferência de listagem independente e oferece nova tentativa', async () => {
    const obterListagem = window.ipcAPI.gdl.obterPreferenciaListagem as ReturnType<typeof vi.fn>
    obterListagem.mockResolvedValue({ success: false, error: 'Falha na preferência de listagem' })
    render(<GdlConfigPage />)

    expect(await screen.findByText('Falha na preferência de listagem')).toBeInTheDocument()
    expect(screen.getByText('Preferência de listagem não confirmada.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ativar listagem' })).toBeDisabled()
    obterListagem.mockResolvedValue({ success: true, data: { habilitada: false } })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ativar listagem' })).toBeEnabled())
  })

  it('preenche login e CPF salvos e indica a senha guardada sem exibi-la', async () => {
    configuracoes.set('gdl_login_producao', 'perito.gdl')
    configuracoes.set('gdl_senha_producao', 'segredo')
    configuracoes.set('gdl_cpf_usuario_producao', '52998224725')
    render(<GdlConfigPage />)

    await waitFor(() => expect(screen.getByLabelText('Login')).toHaveValue('perito.gdl'))
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(screen.getByText(/Preenchida e guardada com segurança/)).toBeInTheDocument()
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText(/CPF/)).toHaveValue('529.982.247-25')
  })

  it('falha ao ler o estado das credenciais e preserva edição na nova tentativa', async () => {
    obterEstadoCredenciais.mockResolvedValueOnce({ success: false, error: 'Falha de leitura' })
    render(<GdlConfigPage />)

    expect(await screen.findByText('Falha de leitura')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar Configurações' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Login'), { target: { value: 'edicao-local' } })
    obterEstadoCredenciais.mockResolvedValue({ success: true, data: { configuradas: true, cpfValido: true } })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar Configurações' })).toBeEnabled())
    expect(screen.getByLabelText('Login')).toHaveValue('edicao-local')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
  })

  it('distingue falha de leitura da validação de sessão e recupera por nova tentativa', async () => {
    const obterValidacao = window.ipcAPI.gdl.obterValidacaoSessao as ReturnType<typeof vi.fn>
    obterValidacao.mockResolvedValue({ success: false, error: 'Falha de leitura' })
    render(<GdlConfigPage />)

    expect(await screen.findByText('Não foi possível ler o estado de validação do GDL.')).toBeInTheDocument()
    expect(screen.getByText('Indisponível')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Validar Credenciais' })).toBeDisabled()
    obterValidacao.mockResolvedValue({ success: true, data: { ambiente: 'Produção', validado: false } })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() => expect(screen.getByText('Pendente')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Validar Credenciais' })).toBeEnabled()
  })

  it('ignora estado de credenciais e validação atrasados do ambiente anterior', async () => {
    configuracoes.set('gdl_homologacao_habilitada', 'true')
    configuracoes.set('gdl_login_producao', 'usuario')
    configuracoes.set('gdl_senha_producao', 'senha')
    let concluirEstadoHomologacao: ((valor: { success: boolean; data: EstadoGdl }) => void) | undefined
    obterEstadoCredenciais.mockImplementation((ambiente: string) => ambiente === 'homologacao'
      ? new Promise(resolve => { concluirEstadoHomologacao = resolve })
      : Promise.resolve({ success: true, data: { configuradas: true, cpfValido: true } }))
    const obterValidacao = window.ipcAPI.gdl.obterValidacaoSessao as ReturnType<typeof vi.fn>
    let concluirValidacaoHomologacao: ((valor: { success: boolean; data: { ambiente: string; validado: boolean } }) => void) | undefined
    obterValidacao.mockImplementation((ambiente: string) => ambiente === 'homologacao'
      ? new Promise(resolve => { concluirValidacaoHomologacao = resolve })
      : Promise.resolve({ success: true, data: { ambiente: 'Produção', validado: false } }))
    render(<GdlConfigPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Excluir credenciais' })).toBeEnabled())

    fireEvent.click(screen.getByRole('button', { name: /Homologação.*Ambiente de testes/s }))
    await waitFor(() => expect(concluirEstadoHomologacao).toBeDefined())
    await waitFor(() => expect(concluirValidacaoHomologacao).toBeDefined())
    fireEvent.click(screen.getByRole('button', { name: /Produção.*Ambiente real/s }))
    concluirEstadoHomologacao?.({ success: true, data: { configuradas: false, cpfValido: false } })
    concluirValidacaoHomologacao?.({ success: true, data: { ambiente: 'Homologação', validado: true } })

    await waitFor(() => expect(screen.getByRole('button', { name: 'Excluir credenciais' })).toBeEnabled())
    expect(screen.getByText('Pendente')).toBeInTheDocument()
    expect(screen.queryByText('Validada')).not.toBeInTheDocument()
  })
})

const render = (ui: ReactNode, opcoes?: RenderOptions) => renderOriginal(<ConexaoGdlProvider>{ui}</ConexaoGdlProvider>, opcoes);
