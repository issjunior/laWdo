import { ipcMain, app } from 'electron'
import { logDebug, logError } from '../../utils/logger.js'
import { userService } from '../../services/user.service.js'
import { sanitizeInput } from '../../security/index.js'
import { authSessaoService } from '../../services/auth-sessao.service.js'
import { MENSAGEM_ESPERA_SENHA, tentativasSenhaService } from '../../services/tentativas-senha.service.js'
import { withTransaction } from '../../database/sqlite.js'
import bcrypt from 'bcrypt'
import fs from 'fs'
import path from 'path'
import type { UserRow } from '../../types/database.js'

type UserUpdatePayload = Partial<Omit<UserRow, 'id' | 'data_criacao'>>
type UsuarioPublico = Omit<UserRow, 'senha_hash'>

/** Confere a senha da conta local, sujeita ao limite de tentativas comum a todas as telas. */
function verificarSenhaDaConta(senha: string, usuario: UserRow) {
  const senhaHash = usuario.senha_hash || ''
  return tentativasSenhaService.verificar(async () => {
    const senhaCorreta = /^\$2[aby]\$/.test(senhaHash) ? await bcrypt.compare(senha, senhaHash) : senha === senhaHash
    return senhaCorreta || null
  })
}

function removerSenhaHash(usuario: UserRow): UsuarioPublico {
  const { senha_hash: senhaHashRemovida, ...usuarioPublico } = usuario
  void senhaHashRemovida
  return usuarioPublico
}

/**
 * Registra handlers IPC para operações de usuário
 */
export const registerUserHandlers = (): void => {
  logDebug('Registrando handlers de usuário...')

  /**
   * Buscar todos os usuários com paginação
   */
  ipcMain.handle('user:findAll', async (event, filters = {}, options = {}) => {
    try {
      authSessaoService.exigir(event.sender.id)
      logDebug('Buscando todos os usuários', { filters, options })
      const users = await userService.findAll(filters, options)
      return {
        success: true,
        data: users.map(removerSenhaHash),
        total: users.length
      }
    } catch (error) {
      logError('Erro ao buscar usuários', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Buscar usuário por ID
   */
  ipcMain.handle('user:findById', async (event, id: string) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id)
      if (!id || typeof id !== 'string') {
        return {
          success: false,
          error: 'ID inválido'
        }
      }
      if (id !== usuarioId) return { success: false, error: 'Usuário não pertence à sessão atual' }

      logDebug('Buscando usuário por ID', { id })
      const user = await userService.findById(id)

      if (!user) {
        return {
          success: false,
          error: 'Usuário não encontrado'
        }
      }

      return {
        success: true,
        data: removerSenhaHash(user)
      }
    } catch (error) {
      logError('Erro ao buscar usuário por ID', { id, error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Criar novo usuário
   */
  ipcMain.handle('user:create', async (event, userData) => {
    try {
      const sanitizedEmail = sanitizeInput(userData.email).toLowerCase()
      const usernameBase = sanitizedEmail.split('@')[0] || 'perito'

      if (!userData.senha || typeof userData.senha !== 'string' || userData.senha.trim().length < 6) {
        return {
          success: false,
          error: 'Senha obrigatória com no mínimo 6 caracteres'
        }
      }
      const senhaHash = await bcrypt.hash(userData.senha, 10)

      if (userData.forma_tratamento !== undefined && userData.forma_tratamento !== 'masculino' && userData.forma_tratamento !== 'feminino') {
        return { success: false, error: 'Forma de tratamento inválida' }
      }

      // Sanitizar dados de entrada
      const sanitizedData = {
        nome: sanitizeInput(userData.nome),
        email: sanitizedEmail,
        matricula: userData.matricula ? sanitizeInput(userData.matricula) : null,
        telefone: userData.telefone ? sanitizeInput(userData.telefone) : null,
        cargo: userData.cargo ? sanitizeInput(userData.cargo) : null,
        lotacao: userData.lotacao ? sanitizeInput(userData.lotacao) : null,
        forma_tratamento: userData.forma_tratamento || 'masculino',
        username: userData.username ? sanitizeInput(userData.username) : usernameBase,
        senha_hash: senhaHash,
        ativo: 1
      }

      logDebug('Criando o primeiro usuário', { email: sanitizedData.email })
      const user = await withTransaction(async () => {
        if (await userService.temUsuarios()) throw new Error('O cadastro inicial já foi concluído. Faça login para continuar.')
        return userService.create(sanitizedData)
      })

      return {
        success: true,
        data: removerSenhaHash(user),
        message: 'Usuário criado com sucesso'
      }
    } catch (error) {
      // Os dados recebidos incluem a senha em texto puro: não registrar.
      logError('Erro ao criar usuário', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Atualizar usuário
   */
  ipcMain.handle('user:update', async (event, id: string, updateData) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id)
      if (!id || typeof id !== 'string') {
        return {
          success: false,
          error: 'ID inválido'
        }
      }
      if (id !== usuarioId) return { success: false, error: 'Usuário não pertence à sessão atual' }

      // Sanitizar dados de entrada
      const sanitizedData: UserUpdatePayload = {}
      if (updateData.nome) sanitizedData.nome = sanitizeInput(updateData.nome)
      if (updateData.matricula) sanitizedData.matricula = sanitizeInput(updateData.matricula)
      if (updateData.telefone) sanitizedData.telefone = sanitizeInput(updateData.telefone)
      if (updateData.cargo) sanitizedData.cargo = sanitizeInput(updateData.cargo)
      if (updateData.lotacao) sanitizedData.lotacao = sanitizeInput(updateData.lotacao)
      if (updateData.forma_tratamento !== undefined) {
        if (updateData.forma_tratamento !== 'masculino' && updateData.forma_tratamento !== 'feminino') return { success: false, error: 'Forma de tratamento inválida' }
        sanitizedData.forma_tratamento = updateData.forma_tratamento
      }

      logDebug('Atualizando usuário', { id })
      const updatedUser = await userService.update(id, sanitizedData)

      if (!updatedUser) {
        return {
          success: false,
          error: 'Usuário não encontrado'
        }
      }

      return {
        success: true,
        data: removerSenhaHash(updatedUser),
        message: 'Usuário atualizado com sucesso'
      }
    } catch (error) {
      logError('Erro ao atualizar usuário', { id, error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Excluir usuário
   */
  ipcMain.handle('user:delete', async (event, id: string) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id)
      if (!id || typeof id !== 'string') {
        return {
          success: false,
          error: 'ID inválido'
        }
      }
      if (id !== usuarioId) return { success: false, error: 'Usuário não pertence à sessão atual' }
      return { success: false, error: 'O usuário local não pode ser excluído.' }
    } catch (error) {
      logError('Erro ao excluir usuário', { id, error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Buscar usuário por email
   */
  ipcMain.handle('user:findByEmail', async (event, email: string) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id)
      if (!email || typeof email !== 'string') {
        return {
          success: false,
          error: 'Email inválido'
        }
      }

      const sanitizedEmail = sanitizeInput(email)
      logDebug('Buscando usuário por email', { email: sanitizedEmail })
      const user = await userService.findByEmail(sanitizedEmail)

      if (!user) {
        return {
          success: false,
          error: 'Usuário não encontrado'
        }
      }
      if (user.id !== usuarioId) return { success: false, error: 'Usuário não pertence à sessão atual' }

      return {
        success: true,
        data: removerSenhaHash(user)
      }
    } catch (error) {
      logError('Erro ao buscar usuário por email', { email, error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Buscar peritos ativos
   */
  ipcMain.handle('user:findActivePeritos', async event => {
    try {
      authSessaoService.exigir(event.sender.id)
      const peritos = await userService.findActivePeritos()
      return { success: true, data: peritos.map(removerSenhaHash), total: peritos.length }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  ipcMain.handle('user:temUsuarios', async () => {
    try {
      const possuiUsuarios = await userService.temUsuarios()
      return { success: true, data: possuiUsuarios }
    } catch (error) {
      logError('Erro ao verificar usuários cadastrados', error)
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' }
    }
  })

  ipcMain.handle('user:updateProfile', async (event, profileData) => {
    try {
      const usuarioId = authSessaoService.exigir(event.sender.id)

      // Sanitizar dados
      const sanitizedData: UserUpdatePayload = {}
      if (profileData.nome) sanitizedData.nome = sanitizeInput(profileData.nome)
      if (profileData.matricula) sanitizedData.matricula = sanitizeInput(profileData.matricula)
      if (profileData.telefone) sanitizedData.telefone = sanitizeInput(profileData.telefone)
      if (profileData.cargo) sanitizedData.cargo = sanitizeInput(profileData.cargo)
      if (profileData.lotacao) sanitizedData.lotacao = sanitizeInput(profileData.lotacao)
      if (profileData.forma_tratamento !== undefined) {
        if (profileData.forma_tratamento !== 'masculino' && profileData.forma_tratamento !== 'feminino') return { success: false, error: 'Forma de tratamento inválida' }
        sanitizedData.forma_tratamento = profileData.forma_tratamento
      }
      if (profileData.email) sanitizedData.email = sanitizeInput(profileData.email).toLowerCase()
      if (profileData.senha) {
        if (typeof profileData.senha !== 'string' || profileData.senha.length < 6) return { success: false, error: 'A nova senha deve ter pelo menos 6 caracteres' }
        if (typeof profileData.senhaAtual !== 'string' || !profileData.senhaAtual) return { success: false, error: 'Informe a senha atual para alterar a senha' }
        const usuario = await userService.findById(usuarioId)
        if (!usuario) return { success: false, error: 'Usuário não encontrado' }
        const verificacao = await verificarSenhaDaConta(profileData.senhaAtual, usuario)
        if (verificacao.situacao !== 'correta') {
          return { success: false, error: verificacao.situacao === 'aguardando' ? MENSAGEM_ESPERA_SENHA : 'Senha atual incorreta.', esperaMs: verificacao.esperaMs }
        }
        sanitizedData.senha_hash = await bcrypt.hash(profileData.senha, 10)
      }

      logDebug('Atualizando perfil de usuário', { usuarioId })
      const updatedProfile = await userService.updateProfile(usuarioId, sanitizedData)

      if (!updatedProfile) {
        return {
          success: false,
          error: 'Usuário não encontrado'
        }
      }

      return {
        success: true,
        data: removerSenhaHash(updatedProfile),
        message: 'Perfil atualizado com sucesso'
      }
    } catch (error) {
      logError('Erro ao atualizar perfil', { error })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }
    }
  })

  /**
   * Upload de avatar do usuário
   */
  ipcMain.handle('user:uploadAvatar', async (event, base64Data: string) => {
    try {
      const userId = authSessaoService.exigir(event.sender.id)
      if (!base64Data || typeof base64Data !== 'string') {
        return { success: false, error: 'Dados da imagem inválidos' }
      }

      const avatarsDir = path.join(app.getPath('userData'), 'avatars')
      if (!fs.existsSync(avatarsDir)) {
        fs.mkdirSync(avatarsDir, { recursive: true })
      }

      const ext = base64Data.startsWith('data:image/png') ? 'png' : 'jpg'
      const fileName = `${userId}.${ext}`
      const filePath = path.join(avatarsDir, fileName)

      const base64Image = base64Data.replace(/^data:image\/\w+;base64,/, '')
      fs.writeFileSync(filePath, Buffer.from(base64Image, 'base64'))

      const avatarData: UserUpdatePayload = { foto_url: filePath }
      await userService.update(userId, avatarData)

      logDebug('Avatar salvo com sucesso', { userId })
      return { success: true, data: { foto_url: filePath }, message: 'Avatar atualizado com sucesso' }
    } catch (error) {
      logError('Erro ao fazer upload de avatar', { error })
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' }
    }
  })

  /**
   * Obter avatar do usuário
   */
  ipcMain.handle('user:getAvatar', async event => {
    try {
      const userId = authSessaoService.exigir(event.sender.id)

      const user = await userService.findById(userId)
      if (!user || !user.foto_url) {
        return { success: false, error: 'Avatar não encontrado' }
      }

      if (!fs.existsSync(user.foto_url)) {
        return { success: false, error: 'Arquivo de avatar não encontrado' }
      }

      const ext = path.extname(user.foto_url).toLowerCase().replace('.', '') || 'png'
      const mimeType = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png'
      const data = fs.readFileSync(user.foto_url)
      const base64 = `data:${mimeType};base64,${data.toString('base64')}`

      return { success: true, data: { foto_url: base64 } }
    } catch (error) {
      logError('Erro ao obter avatar', { error })
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' }
    }
  })

  logDebug('Handlers de usuário registrados com sucesso')
}

export const registerVerifyPasswordHandler = (): void => {
  ipcMain.handle('user:verifyPassword', async (event, senha: string) => {
    try {
      const userId = authSessaoService.exigir(event.sender.id)
      if (!senha) return { success: false, valid: false, error: 'Dados inválidos' };

      const user = await userService.findById(userId);
      if (!user) return { success: false, valid: false, error: 'Usuário não encontrado' };

      const verificacao = await verificarSenhaDaConta(senha, user);
      if (verificacao.situacao === 'aguardando') {
        return { success: false, valid: false, error: MENSAGEM_ESPERA_SENHA, esperaMs: verificacao.esperaMs };
      }
      if (verificacao.situacao === 'incorreta') {
        return { success: true, valid: false, esperaMs: verificacao.esperaMs };
      }

      return { success: true, valid: true };
    } catch (error) {
      logError('Erro ao verificar senha', { error });
      return { success: false, valid: false, error: 'Erro interno' };
    }
  });
};
