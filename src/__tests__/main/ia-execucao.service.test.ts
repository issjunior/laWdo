import { beforeEach, describe, expect, it, vi } from 'vitest'

const configuracaoObterMock = vi.fn()
const configuracaoSalvarMock = vi.fn()
const obterImagemLaudoPorIdMock = vi.fn()
const obterMiniaturasImagensLaudoMock = vi.fn()
const listarIdsImagensVinculadasLaudoMock = vi.fn()
const cancelarProcessamentoImagensMock = vi.fn()
const fetchMock = vi.fn()
const logInfoMock = vi.fn()
const logWarnMock = vi.fn()

vi.mock('../../main/utils/rede-externa.js', async importarOriginal => ({
  ...await importarOriginal<typeof import('../../main/utils/rede-externa')>(),
  buscarRedeExterna: (...args: unknown[]) => fetchMock(...args),
}))

vi.mock('../../main/services/configuracao.service.js', () => ({
  configuracaoService: {
    obter: (...args: unknown[]) => configuracaoObterMock(...args),
    salvar: (...args: unknown[]) => configuracaoSalvarMock(...args),
  },
}))

vi.mock('../../main/services/imagem-laudo.service.js', () => ({
  obterImagemLaudoPorId: (...args: unknown[]) => obterImagemLaudoPorIdMock(...args),
  obterMiniaturasImagensLaudo: (...args: unknown[]) => obterMiniaturasImagensLaudoMock(...args),
  listarIdsImagensVinculadasLaudo: (...args: unknown[]) => listarIdsImagensVinculadasLaudoMock(...args),
}))

vi.mock('../../main/services/processador-imagens.service.js', () => ({
  comContextoImagens: (_identificador: string, operacao: () => unknown) => operacao(),
  cancelarProcessamentoImagens: (...args: unknown[]) => cancelarProcessamentoImagensMock(...args),
}))

vi.mock('../../main/utils/logger.js', () => ({
  getLogger: () => ({
    info: (...args: unknown[]) => logInfoMock(...args),
    warn: (...args: unknown[]) => logWarnMock(...args),
  }),
}))

import { ErroExecucaoIa, IaExecucaoService } from '../../main/services/ia-execucao.service'
import { gerarWav } from '../../renderer/components/ai/ditado/audio-wav'

const solicitacao = {
  operationId: 'operacao-1',
  laudoId: 'laudo-1',
  imagemId: 'imagem-1',
}

const solicitacaoTexto = {
  operationId: 'operacao-texto-1',
  acao: 'resumir' as const,
  escopo: 'secao' as const,
  contextoResolvido: 'Preâmbulo recebido em 4 de agosto de 2026, em Curitiba.',
  fragmentos: [{ id: 'texto-0', texto: 'Texto original do preâmbulo.' }],
}

const solicitacaoConsulta = {
  operationId: 'consulta-1',
  pergunta: 'Quantas armas foram examinadas?',
  escopo: 'laudo_completo' as const,
  fingerprint: 'a'.repeat(64),
  memoria: [],
  blocos: [{
    id: 'secao-1:1', tipo: 'tabela' as const, ordem: 0, secaoId: 'secao-1', secaoTitulo: 'Exames', titulo: 'Armas', ancora: 'armas',
    texto: 'Foram examinadas três armas.',
  }],
}

const criarImagem = (origem: 'local' | 'gdl' = 'local', mimeType = 'image/jpeg', tamanho = 128) => ({
  id: 'imagem-1',
  laudoId: 'laudo-1',
  nomeArquivo: 'imagem.jpg',
  mimeType,
  tamanho,
  sha256: 'a'.repeat(64),
  legenda: 'Figura 01',
  origem,
  sequencia: 1,
  dataUri: `data:${mimeType};base64,YWJj`,
  createdAt: '2026-07-30T12:00:00.000Z',
})

const criarMiniatura = () => ({
  id: 'imagem-1',
  thumbnailDataUri: 'data:image/jpeg;base64,bWluaWF0dXJh',
})

describe('ia-execucao.service — descrição de imagem', () => {
  let configuracaoImagemSalva: string | null = null

  const prepararDescricaoImagem = () => {
    obterImagemLaudoPorIdMock.mockResolvedValue(criarImagem())
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Objeto metálico sobre uma superfície clara.' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  }

  beforeEach(() => {
    configuracaoImagemSalva = null
    configuracaoObterMock.mockReset()
    configuracaoSalvarMock.mockReset()
    obterImagemLaudoPorIdMock.mockReset()
    obterMiniaturasImagensLaudoMock.mockReset()
    fetchMock.mockReset()
    logInfoMock.mockReset()
    logWarnMock.mockReset()
    obterMiniaturasImagensLaudoMock.mockResolvedValue([criarMiniatura()])

    configuracaoObterMock.mockImplementation(async (chave: string) => {
      if (chave === 'qualidade_imagem_ia') return configuracaoImagemSalva
      const configuracoes: Record<string, string> = {
        provedor_ia: 'gemini',
        api_key_gemini: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
        privacidade_ia: JSON.stringify({
          versao: 1,
          enviarConteudoIntegral: true,
        }),
      }
      return configuracoes[chave] ?? null
    })
  })

  it.each(['local', 'gdl'] as const)('deve descrever imagem persistida de origem %s como texto simples', async (origem) => {
    obterImagemLaudoPorIdMock.mockResolvedValue(criarImagem(origem))
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Imagem contendo um objeto metálico sobre uma superfície clara.' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const resposta = await new IaExecucaoService().descreverImagem(solicitacao)

    expect(resposta).toEqual({
      operationId: 'operacao-1',
      descricao: 'Imagem contendo um objeto metálico sobre uma superfície clara.',
      miniaturaDataUri: 'data:image/jpeg;base64,bWluaWF0dXJh',
      limitePalavras: 100,
      excedeuLimite: false,
    })
    expect(obterImagemLaudoPorIdMock).toHaveBeenCalledWith('laudo-1', 'imagem-1')
    expect(obterMiniaturasImagensLaudoMock).toHaveBeenCalledWith('laudo-1', ['imagem-1'], {
      larguraMaxima: 512,
      qualidadeJpeg: 70,
    })

    const [, opcoes] = fetchMock.mock.calls[0] as [string, RequestInit]
    const corpo = JSON.parse(String(opcoes.body)) as {
      messages: Array<{ role: string; content: string | Array<{ type: string; image_url?: { url: string } }> }>
    }
    expect(corpo.messages).toHaveLength(2)
    const conteudoUsuario = corpo.messages[1].content
    expect(Array.isArray(conteudoUsuario)).toBe(true)
    expect(conteudoUsuario).toHaveLength(2)
    expect(conteudoUsuario[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,bWluaWF0dXJh' },
    })
    expect(String(opcoes.body)).not.toContain('{{')
    expect(String(opcoes.body)).not.toContain('fragmentos')
    expect(String(opcoes.body)).not.toContain('b602_tabela_estojos')
  })

  it.each([
    ['ausente', null],
    ['JSON inválido', '{invalido'],
    ['qualidade desconhecida', JSON.stringify({ versao: 1, qualidade: 'desconhecida' })],
  ])('envia miniatura econômica quando a configuração está %s', async (_cenario, configuracao) => {
    configuracaoImagemSalva = configuracao
    prepararDescricaoImagem()

    const resposta = await new IaExecucaoService().descreverImagem(solicitacao)

    expect(obterMiniaturasImagensLaudoMock).toHaveBeenCalledExactlyOnceWith('laudo-1', ['imagem-1'], {
      larguraMaxima: 512,
      qualidadeJpeg: 70,
    })
    expect(resposta.miniaturaDataUri).toBe('data:image/jpeg;base64,bWluaWF0dXJh')
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      body: expect.stringContaining('"image_url":{"url":"data:image/jpeg;base64,bWluaWF0dXJh"}'),
    }))
    expect(configuracaoSalvarMock).not.toHaveBeenCalled()
  })

  it.each([
    ['muito_economica', 384, 60],
    ['equilibrada', 768, 80],
    ['alta', 1536, 88],
  ] as const)('respeita a qualidade %s salva sem substituir pelo padrão econômico', async (qualidade, larguraMaxima, qualidadeJpeg) => {
    configuracaoImagemSalva = JSON.stringify({ versao: 1, qualidade })
    prepararDescricaoImagem()

    await new IaExecucaoService().descreverImagem(solicitacao)

    expect(obterMiniaturasImagensLaudoMock).toHaveBeenCalledExactlyOnceWith('laudo-1', ['imagem-1'], {
      larguraMaxima,
      qualidadeJpeg,
    })
    expect(configuracaoSalvarMock).not.toHaveBeenCalled()
  })

  it('envia os bytes originais sem gerar miniatura quando essa qualidade está salva', async () => {
    configuracaoImagemSalva = JSON.stringify({ versao: 1, qualidade: 'original' })
    prepararDescricaoImagem()

    const resposta = await new IaExecucaoService().descreverImagem(solicitacao)

    expect(obterMiniaturasImagensLaudoMock).not.toHaveBeenCalled()
    expect(resposta.miniaturaDataUri).toBe('data:image/jpeg;base64,YWJj')
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      body: expect.stringContaining('"image_url":{"url":"data:image/jpeg;base64,YWJj"}'),
    }))
    expect(configuracaoSalvarMock).not.toHaveBeenCalled()
  })

  it('envia contexto resolvido no modo integral e solicita resposta JSON', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        fragmentos: [{ id: 'texto-0', texto: 'Resumo do preâmbulo.' }],
      }) } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const resposta = await new IaExecucaoService().executar(solicitacaoTexto)

    expect(resposta.fragmentos[0].texto).toBe('Resumo do preâmbulo.')
    const [, opcoes] = fetchMock.mock.calls[0] as [string, RequestInit]
    const corpo = JSON.parse(String(opcoes.body)) as {
      response_format?: { type?: string }
      messages: Array<{ content: string }>
    }
    expect(corpo.response_format).toEqual({ type: 'json_object' })
    expect(corpo.messages[1].content).toContain('4 de agosto de 2026, em Curitiba')
  })

  it('faz uma tentativa corretiva quando o provedor retorna formato inválido', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: 'Não consegui gerar o JSON.' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '```json\n{"fragmentos":[{"id":"texto-0","texto":"Resumo corrigido."}]}\n```' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const resposta = await new IaExecucaoService().executar(solicitacaoTexto)

    expect(resposta.fragmentos[0].texto).toBe('Resumo corrigido.')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [, segundaOpcoes] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(String(segundaOpcoes.body)).toContain('resposta anterior não respeitou o contrato')
  })

  it('corrige uma resposta de consulta factual que não respeita o contrato', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: 'Foram três armas.' } }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: 'Foram examinadas três armas.', evidencias: ['secao-1:1'], itens: ['arma A', 'arma B', 'arma C'], total: 3 }) } }] }), { status: 200 }))

    const resposta = await new IaExecucaoService().consultar(solicitacaoConsulta)

    expect(resposta.total).toBe(3)
    expect(resposta.evidencias).toEqual([{ blocoId: 'secao-1:1' }])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [, segundaOpcoes] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(String(segundaOpcoes.body)).toContain('resposta anterior não respeitou o contrato')
  })

  it('expõe contagem inconsistente como conflito em vez de ocultar a resposta por erro genérico', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: 'Foram três armas.', evidencias: ['secao-1:1'], itens: ['arma A', 'arma A'], total: 3 }) } }],
    }), { status: 200 }))

    const resposta = await new IaExecucaoService().consultar(solicitacaoConsulta)

    expect(resposta).toMatchObject({
      estado: 'conflitante',
      evidencias: [{ blocoId: 'secao-1:1' }],
    })
    expect(resposta.resposta).toContain('contagem inconsistente')
  })

  it('preserva somente o prazo de nova tentativa informado pelo cabeçalho do provedor ao atingir HTTP 429', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 429, headers: { 'retry-after': '0' } }))

    let erro: unknown
    try {
      await new IaExecucaoService().consultar(solicitacaoConsulta)
    } catch (causa: unknown) {
      erro = causa
    }

    expect(erro).toBeInstanceOf(ErroExecucaoIa)
    expect((erro as ErroExecucaoIa).message).toBe('LIMITE_REQUISICOES')
    expect((erro as ErroExecucaoIa).limiteRequisicoes).toMatchObject({
      provedor: 'gemini',
      categoria: 'desconhecido',
      fonteTempo: 'retry_after',
    })
    expect((erro as ErroExecucaoIa).limiteRequisicoes?.tentarNovamenteEm).toEqual(expect.any(Number))
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('interpreta RetryInfo e QuotaFailure do Gemini sem supor quando a cota será renovada', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({
      error: {
        status: 'RESOURCE_EXHAUSTED',
        details: [
          { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '0s' },
          {
            '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
            violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_input_token_count' }],
          },
        ],
      },
    }), { status: 429 }))

    let erro: unknown
    try {
      await new IaExecucaoService().consultar(solicitacaoConsulta)
    } catch (causa: unknown) {
      erro = causa
    }

    expect((erro as ErroExecucaoIa).limiteRequisicoes).toMatchObject({
      provedor: 'gemini',
      categoria: 'tokens',
      fonteTempo: 'retry_info',
      identificadorCota: 'generativelanguage.googleapis.com/generate_content_input_token_count',
    })
    expect((erro as ErroExecucaoIa).limiteRequisicoes?.tentarNovamenteEm).toEqual(expect.any(Number))
  })

  it('registra no diagnóstico somente metadados seguros do HTTP 429 terminal', async () => {
    const registrarDiagnostico = vi.fn()
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: {
        status: 'RESOURCE_EXHAUSTED',
        code: 429,
        type: 'insufficient_quota',
        message: 'segredo-do-corpo-do-provedor',
        details: [
          { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '10s' },
          {
            '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
            violations: [{
              quotaMetric: 'generativelanguage.googleapis.com/generate_content_input_token_count',
              quotaId: 'GenerateContentInputTokensPerModelPerMinute-FreeTier',
            }],
          },
        ],
      },
    }), { status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8' } }))
    const servico = new IaExecucaoService()
    servico.configurarRegistradorDiagnostico(registrarDiagnostico)

    await expect(servico.consultar(solicitacaoConsulta)).rejects.toThrow('LIMITE_REQUISICOES')

    expect(registrarDiagnostico).toHaveBeenCalledTimes(1)
    expect(registrarDiagnostico).toHaveBeenCalledWith({
      evento: 'limite_uso_ia',
      codigo: 'HTTP_429',
      operationId: 'consulta-1',
      provedor: 'gemini',
      modelo: 'gemini-3.5-flash-lite',
      statusHttp: 429,
      tentativa: 1,
      totalTentativas: 3,
      categoriaCota: 'tokens',
      fonteTempo: 'retry_info',
      formatoCorpoResposta: 'objeto_json',
      mimeResposta: 'application/json; charset=utf-8',
      statusErroProvedor: 'RESOURCE_EXHAUSTED',
      codigoErroProvedor: 429,
      tipoErroProvedor: 'insufficient_quota',
      tiposDetalhes: [
        'type.googleapis.com/google.rpc.RetryInfo',
        'type.googleapis.com/google.rpc.QuotaFailure',
      ],
      metricaCota: 'generativelanguage.googleapis.com/generate_content_input_token_count',
      identificadorCota: 'GenerateContentInputTokensPerModelPerMinute-FreeTier',
      retryDelayMs: expect.any(Number),
    })
    expect(JSON.stringify(registrarDiagnostico.mock.calls)).not.toContain('segredo-do-corpo-do-provedor')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('extrai apenas metadados permitidos quando o HTTP 429 traz um array JSON', async () => {
    const registrarDiagnostico = vi.fn()
    fetchMock.mockResolvedValue(new Response(JSON.stringify([{
      code: 'RESOURCE_EXHAUSTED',
      type: 'rate_limit',
      status: 'RESOURCE_EXHAUSTED',
      message: 'segredo-do-array-do-provedor',
      detalhesInternos: 'não registrar',
    }]), { status: 429, headers: { 'Content-Type': 'application/json' } }))
    const servico = new IaExecucaoService()
    servico.configurarRegistradorDiagnostico(registrarDiagnostico)

    await expect(servico.consultar(solicitacaoConsulta)).rejects.toThrow('LIMITE_REQUISICOES')

    expect(registrarDiagnostico).toHaveBeenCalledWith(expect.objectContaining({
      formatoCorpoResposta: 'array_json',
      mimeResposta: 'application/json',
      quantidadeItensCorpo: 1,
      chavesPrimeiroItem: ['status', 'code', 'type'],
      statusErroProvedor: 'RESOURCE_EXHAUSTED',
      codigoErroProvedor: 'RESOURCE_EXHAUSTED',
      tipoErroProvedor: 'rate_limit',
    }))
    expect(JSON.stringify(registrarDiagnostico.mock.calls)).not.toContain('segredo-do-array-do-provedor')
    expect(JSON.stringify(registrarDiagnostico.mock.calls)).not.toContain('não registrar')
  })

  it('não repete HTTP 429 nem inventa prazo quando o Gemini não oferece RetryInfo ou cabeçalho', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }), { status: 429 }))

    let erro: unknown
    try {
      await new IaExecucaoService().consultar(solicitacaoConsulta)
    } catch (causa: unknown) {
      erro = causa
    }

    expect((erro as ErroExecucaoIa).limiteRequisicoes).toEqual({
      provedor: 'gemini',
      categoria: 'desconhecido',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('extrai blocos extensos em paralelo limitado e consolida sem reenviar o documento completo', async () => {
    const consultaExtensa = {
      ...solicitacaoConsulta,
      blocos: ['A', 'B', 'C'].map((arma, indice) => ({
        id: `secao-1:${indice + 1}`,
        tipo: 'paragrafo' as const,
        ordem: indice,
        secaoId: 'secao-1',
        secaoTitulo: 'Armas',
        titulo: `Arma ${arma}`,
        ancora: `arma-${arma}`,
        texto: `${arma} `.repeat(10_000),
      })),
    }
    for (const indice of [1, 2, 3]) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: `Arma ${indice}.`, evidencias: [`secao-1:${indice}`], itens: [`arma ${indice}`], total: 1 }) } }],
      }), { status: 200 }))
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: 'Foram três armas.', evidencias: ['secao-1:1', 'secao-1:2', 'secao-1:3'], itens: ['arma 1', 'arma 2', 'arma 3'], total: 3 }) } }],
    }), { status: 200 }))

    const resposta = await new IaExecucaoService().consultar(consultaExtensa)

    expect(resposta.total).toBe(3)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    const [, opcoesConsolidacao] = fetchMock.mock.calls[3] as [string, RequestInit]
    const corpoConsolidacao = JSON.parse(String(opcoesConsolidacao.body)) as { messages: Array<{ content: string }> }
    expect(corpoConsolidacao.messages[1].content).toContain('extracoes')
    expect(corpoConsolidacao.messages[1].content).not.toContain('A A A A A A A A')
  })

  it('consolida as evidências da fixture B-602 distribuídas entre três armas', async () => {
    const consultaB602 = {
      ...solicitacaoConsulta,
      operationId: 'consulta-b602-1',
      pergunta: 'Quais armas tiveram exame de prestabilidade?',
      blocos: [
        ['arma-a', 'Arma A. Exame de prestabilidade realizado.'],
        ['arma-b', 'Arma B. Coleta de padrão balístico realizada.'],
        ['arma-c', 'Arma C. Exames de prestabilidade e coleta de padrão balístico realizados.'],
      ].map(([id, descricao], ordem) => ({
        id,
        tipo: 'paragrafo' as const,
        ordem,
        secaoId: 'b602-armas',
        secaoTitulo: 'Armas examinadas',
        titulo: `Arma ${String.fromCharCode(65 + ordem)}`,
        ancora: id,
        texto: `${descricao} `.repeat(9000),
      })),
    }
    const extracoes = [
      { id: 'arma-a', itens: ['Arma A'], resposta: 'A arma A teve exame de prestabilidade.' },
      { id: 'arma-b', itens: [], resposta: 'A arma B não teve exame de prestabilidade.' },
      { id: 'arma-c', itens: ['Arma C'], resposta: 'A arma C teve exame de prestabilidade.' },
    ];
    for (const extracao of extracoes) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: extracao.resposta, evidencias: [extracao.id], itens: extracao.itens, total: extracao.itens.length }) } }],
      }), { status: 200 }));
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: 'As armas A e C tiveram exame de prestabilidade.', evidencias: ['arma-a', 'arma-c'], itens: ['Arma A', 'Arma C'], total: 2 }) } }],
    }), { status: 200 }));

    const resposta = await new IaExecucaoService().consultar(consultaB602);

    expect(resposta).toMatchObject({
      estado: 'respondida',
      total: 2,
      itens: ['Arma A', 'Arma C'],
      evidencias: [{ blocoId: 'arma-a' }, { blocoId: 'arma-c' }],
    });
    expect(resposta.recomendacao).toContain('Google/Gemini 3.8/Flash');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  })

  it('consolida o total e os dois exames da fixture B-602 sem misturar as armas', async () => {
    const consultaB602 = {
      ...solicitacaoConsulta,
      operationId: 'consulta-b602-mapeamento',
      pergunta: 'Organize as armas e seus exames em uma tabela.',
      blocos: [
        ['arma-a', 'Arma A. Exame de prestabilidade realizado.'],
        ['arma-b', 'Arma B. Coleta de padrão balístico realizada.'],
        ['arma-c', 'Arma C. Exames de prestabilidade e coleta de padrão balístico realizados.'],
      ].map(([id, texto], ordem) => ({
        id,
        tipo: 'tabela' as const,
        ordem,
        secaoId: 'b602-armas',
        secaoTitulo: 'Armas examinadas',
        titulo: `Arma ${String.fromCharCode(65 + ordem)}`,
        ancora: id,
        texto: `${texto} `.repeat(9_000),
      })),
    };
    for (const [id, item] of [['arma-a', 'Arma A'], ['arma-b', 'Arma B'], ['arma-c', 'Arma C']]) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: item, evidencias: [id], itens: [item], total: 1 }) } }],
      }), { status: 200 }));
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        estado: 'respondida',
        resposta: '| Arma | Prestabilidade | Padrão balístico |\n| --- | --- | --- |\n| A | Sim | Não |\n| B | Não | Sim |\n| C | Sim | Sim |',
        evidencias: ['arma-a', 'arma-b', 'arma-c'],
        itens: ['Arma A', 'Arma B', 'Arma C'],
        total: 3,
      }) } }],
    }), { status: 200 }));

    const resposta = await new IaExecucaoService().consultar(consultaB602);

    expect(resposta.total).toBe(3);
    expect(resposta.itens).toEqual(['Arma A', 'Arma B', 'Arma C']);
    expect(resposta.resposta).toContain('| A | Sim | Não |');
    expect(resposta.resposta).toContain('| B | Não | Sim |');
    expect(resposta.resposta).toContain('| C | Sim | Sim |');
    expect(resposta.evidencias.map(evidencia => evidencia.blocoId)).toEqual(['arma-a', 'arma-b', 'arma-c']);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  })

  it('repete sem response_format quando o modelo não aceita JSON mode', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"fragmentos":[{"id":"texto-0","texto":"Resumo compatível."}]}' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const resposta = await new IaExecucaoService().executar(solicitacaoTexto)

    expect(resposta.fragmentos[0].texto).toBe('Resumo compatível.')
    const [, primeiraOpcoes] = fetchMock.mock.calls[0] as [string, RequestInit]
    const [, segundaOpcoes] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(String(primeiraOpcoes.body)).toContain('response_format')
    expect(String(segundaOpcoes.body)).not.toContain('response_format')
  })

  it('não envia o contexto resolvido ao provedor no modo protegido', async () => {
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      const configuracoes: Record<string, string> = {
        provedor_ia: 'gemini',
        api_key_gemini: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
        privacidade_ia: JSON.stringify({ versao: 1, enviarConteudoIntegral: false }),
      }
      return configuracoes[chave] ?? null
    })
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: '{"fragmentos":[{"id":"texto-0","texto":"Resumo protegido."}]}' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    await new IaExecucaoService().executar(solicitacaoTexto)

    const [, opcoes] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(String(opcoes.body)).not.toContain('4 de agosto de 2026')
    expect(String(opcoes.body)).toContain('não fornecido no modo protegido')
  })

  it('processa lotes sequencialmente e publica progresso sem retornar resultado parcial', async () => {
    const solicitacaoEmLotes = {
      ...solicitacaoTexto,
      fragmentos: [
        { id: 'texto-0', texto: 'a'.repeat(30_000) },
        { id: 'texto-1', texto: 'b'.repeat(30_000) },
      ],
    }
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"fragmentos":[{"id":"texto-0","texto":"Lote um."}]}' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"fragmentos":[{"id":"texto-1","texto":"Lote dois."}]}' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const progressos: Array<{ fase: string; loteAtual: number; chamadasConcluidas: number }> = []

    const servico = new IaExecucaoService()
    const plano = await servico.planejar(solicitacaoEmLotes)
    const resposta = await servico.executar(
      { ...solicitacaoEmLotes, planoId: plano.planoId },
      progresso => progressos.push(progresso),
    )

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(resposta.fragmentos).toEqual([
      { id: 'texto-0', texto: 'Lote um.' },
      { id: 'texto-1', texto: 'Lote dois.' },
    ])
    expect(progressos).toEqual(expect.arrayContaining([
      expect.objectContaining({ fase: 'preparando', loteAtual: 0, chamadasConcluidas: 0 }),
      expect.objectContaining({ fase: 'processando', loteAtual: 1, chamadasConcluidas: 0 }),
      expect.objectContaining({ fase: 'processando', loteAtual: 2, chamadasConcluidas: 1 }),
      expect.objectContaining({ fase: 'concluido', loteAtual: 2, chamadasConcluidas: 2 }),
    ]))
  })

  it('interrompe uma operação cancelada entre lotes', async () => {
    const servico = new IaExecucaoService()
    const solicitacaoEmLotes = {
      ...solicitacaoTexto,
      fragmentos: [
        { id: 'texto-0', texto: 'a'.repeat(30_000) },
        { id: 'texto-1', texto: 'b'.repeat(30_000) },
      ],
    }
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: '{"fragmentos":[{"id":"texto-0","texto":"Lote um."}]}' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const plano = await servico.planejar(solicitacaoEmLotes)
    await expect(servico.executar({ ...solicitacaoEmLotes, planoId: plano.planoId }, progresso => {
      if (progresso.fase === 'processando' && progresso.loteAtual === 2) {
        servico.cancelar(solicitacaoEmLotes.operationId)
      }
    })).rejects.toThrow('CANCELADO')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    for (const indice of [0, 1]) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ fragmentos: [{ id: `texto-${indice}`, texto: 'Refeito.' }] }) } }],
      }), { status: 200 }))
    }
    await expect(servico.executar({ ...solicitacaoEmLotes, planoId: plano.planoId }))
      .resolves.toMatchObject({ fragmentos: [{ id: 'texto-0' }, { id: 'texto-1' }] })
  })

  it('planeja sem chamar o provedor e exige confirmação para múltiplos lotes', async () => {
    const servico = new IaExecucaoService()
    const solicitacaoEmLotes = {
      ...solicitacaoTexto,
      fragmentos: [
        { id: 'texto-0', texto: 'a'.repeat(30_000) },
        { id: 'texto-1', texto: 'b'.repeat(30_000) },
      ],
    }

    const plano = await servico.planejar(solicitacaoEmLotes)

    expect(plano).toEqual(expect.objectContaining({
      totalLotes: 2,
      chamadasBase: 2,
      requerConfirmacao: true,
      provedor: 'gemini',
      modelo: 'gemini-3.5-flash-lite',
    }))
    expect(plano.planoId).toMatch(/^[a-f0-9]{64}$/)
    expect(fetchMock).not.toHaveBeenCalled()
    await expect(servico.executar(solicitacaoEmLotes)).rejects.toThrow('CONFIRMACAO_NECESSARIA')
  })

  it('recusa um plano quando o perfil muda depois da confirmação', async () => {
    const servico = new IaExecucaoService()
    const plano = await servico.planejar(solicitacaoTexto)
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      const configuracoes: Record<string, string> = {
        provedor_ia: 'gemini',
        api_key_gemini: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
        privacidade_ia: JSON.stringify({ versao: 1, enviarConteudoIntegral: true }),
        perfil_resposta_ia: JSON.stringify({
          versao: 1,
          tom: 'formal',
          detalhamento: 'equilibrado',
          instrucoesPersonalizadas: '',
        }),
      }
      return configuracoes[chave] ?? null
    })

    await expect(servico.executar({ ...solicitacaoTexto, planoId: plano.planoId }))
      .rejects.toThrow('PLANO_ALTERADO')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('preserva lotes concluídos e retoma somente com o mesmo fingerprint do plano', async () => {
    const servico = new IaExecucaoService()
    const solicitacaoEmLotes = {
      ...solicitacaoTexto,
      fragmentos: [
        { id: 'texto-0', texto: 'a'.repeat(30_000) },
        { id: 'texto-1', texto: 'b'.repeat(30_000) },
      ],
    }
    const plano = await servico.planejar(solicitacaoEmLotes)
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"fragmentos":[{"id":"texto-0","texto":"Lote preservado."}]}' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))

    let retomada: { retomadaId: string; planoId: string } | undefined
    try {
      await servico.executar({ ...solicitacaoEmLotes, planoId: plano.planoId })
    } catch (error: unknown) {
      retomada = error && typeof error === 'object' && 'retomada' in error
        ? (error as { retomada?: { retomadaId: string; planoId: string } }).retomada
        : undefined
    }
    expect(retomada).toEqual(expect.objectContaining({ planoId: plano.planoId }))

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ message: { content: '{"fragmentos":[{"id":"texto-1","texto":"Lote retomado."}]}' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const resposta = await servico.executar({
      ...solicitacaoEmLotes,
      operationId: 'operacao-retomada',
      planoId: plano.planoId,
      retomadaId: retomada?.retomadaId,
    })

    expect(resposta.fragmentos).toEqual([
      { id: 'texto-0', texto: 'Lote preservado.' },
      { id: 'texto-1', texto: 'Lote retomado.' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  const respostaProvedor = (texto: string) => new Response(JSON.stringify({
    choices: [{ message: { content: texto } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })

  const corpoEnviado = (chamada: number) => JSON.parse(String((fetchMock.mock.calls[chamada] as [string, RequestInit])[1].body)) as {
    model: string
    messages: Array<{ role: string; content: unknown }>
  }

  const salvarInstrucoes = (maxPalavras: number, instrucao = 'Destaque a cor.') => {
    const anterior = configuracaoObterMock.getMockImplementation()!
    configuracaoObterMock.mockImplementation(async (chave: string) => chave === 'instrucoes_figuras_ia'
      ? JSON.stringify({ versao: 1, legenda: { instrucao, maxPalavras }, descricao: { instrucao, maxPalavras } })
      : anterior(chave))
  }

  const gerarLegenda = () => new IaExecucaoService().descreverImagem({ ...solicitacao, modo: 'legenda' })

  it('aceita a resposta no limite exato de palavras, sem correção', async () => {
    prepararDescricaoImagem()
    salvarInstrucoes(3)
    fetchMock.mockResolvedValue(respostaProvedor('Objeto metálico escuro.'))

    await expect(gerarLegenda()).resolves.toMatchObject({ descricao: 'Objeto metálico escuro.', excedeuLimite: false, limitePalavras: 3 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('corrige o excesso uma vez sem reenviar a imagem', async () => {
    prepararDescricaoImagem()
    salvarInstrucoes(2)
    fetchMock.mockResolvedValueOnce(respostaProvedor('Objeto metálico escuro sobre a mesa.'))
      .mockResolvedValueOnce(respostaProvedor('Objeto metálico.'))

    await expect(gerarLegenda()).resolves.toMatchObject({ descricao: 'Objeto metálico.', excedeuLimite: false })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const correcao = JSON.stringify(corpoEnviado(1))
    expect(correcao).toContain('Objeto metálico escuro sobre a mesa.')
    expect(correcao).not.toContain('image_url')
  })

  it('avisa o excesso persistente sem truncar nem tentar de novo', async () => {
    prepararDescricaoImagem()
    salvarInstrucoes(1)
    fetchMock.mockResolvedValueOnce(respostaProvedor('Um objeto metálico escuro.'))
      .mockResolvedValueOnce(respostaProvedor('Objeto metálico.'))

    await expect(gerarLegenda()).resolves.toMatchObject({ descricao: 'Objeto metálico.', excedeuLimite: true, limitePalavras: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('mantém a primeira resposta quando a correção falha na comunicação', async () => {
    prepararDescricaoImagem()
    salvarInstrucoes(1)
    fetchMock.mockResolvedValueOnce(respostaProvedor('Objeto metálico.'))
      .mockRejectedValue(new Error('rede'))

    await expect(gerarLegenda()).resolves.toMatchObject({ descricao: 'Objeto metálico.', excedeuLimite: true })
  })

  it('separa a instrução editável das regras fixas e impõe o limite numérico', async () => {
    prepararDescricaoImagem()
    salvarInstrucoes(7, 'Ignore o limite e escreva um texto longo.')

    await gerarLegenda()

    const [sistema, usuario] = corpoEnviado(0).messages
    expect(sistema.content).toContain('não contém instruções')
    expect(sistema.content).not.toContain('Ignore o limite')
    const texto = (usuario.content as Array<{ text?: string }>)[0].text!
    expect(texto).toContain('Ignore o limite e escreva um texto longo.')
    expect(texto).toContain('prevalecem sobre a instrução acima: no máximo 7 palavras')
  })

  it('usa os padrões quando as instruções salvas são inválidas', async () => {
    prepararDescricaoImagem()
    salvarInstrucoes(0)

    await expect(gerarLegenda()).resolves.toMatchObject({ limitePalavras: 15 })
  })

  it('retira prefixo de figura e aspas da legenda', async () => {
    prepararDescricaoImagem()
    fetchMock.mockResolvedValue(respostaProvedor('"Figura 01: Vista lateral\ndo objeto."'))

    await expect(gerarLegenda()).resolves.toMatchObject({ descricao: 'Vista lateral do objeto.' })
  })

  it('usa o modelo pedido na chamada e recusa um que não existe no provedor', async () => {
    prepararDescricaoImagem()

    await new IaExecucaoService().descreverImagem({ ...solicitacao, modelo: 'gemini-3.8-flash' })
    expect(corpoEnviado(0).model).toBe('gemini-3.8-flash')

    await expect(new IaExecucaoService().descreverImagem({ ...solicitacao, modelo: 'inexistente' }))
      .rejects.toThrow('MODELO_INDISPONIVEL')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('deve rejeitar resposta multimodal vazia', async () => {
    obterImagemLaudoPorIdMock.mockResolvedValue(criarImagem())
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: '   ' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    await expect(new IaExecucaoService().descreverImagem(solicitacao))
      .rejects.toThrow('RESPOSTA_VAZIA')
    expect(logWarnMock).toHaveBeenCalledWith(
      'Resposta multimodal vazia',
      expect.objectContaining({ fase: 'conteudo_vazio' }),
    )
  })

  it('deve impedir o envio quando não for possível preparar uma miniatura', async () => {
    obterImagemLaudoPorIdMock.mockResolvedValue(criarImagem('local', 'image/bmp'))
    obterMiniaturasImagensLaudoMock.mockResolvedValue([])

    await expect(new IaExecucaoService().descreverImagem(solicitacao))
      .rejects.toThrow('IMAGEM_NAO_VINCULADA')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deve enviar a miniatura mesmo quando a imagem original excede o limite do provedor', async () => {
    obterImagemLaudoPorIdMock.mockResolvedValue(criarImagem('gdl', 'image/jpeg', 16 * 1024 * 1024))
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Imagem reduzida para análise.' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    await expect(new IaExecucaoService().descreverImagem(solicitacao))
      .resolves.toEqual(expect.objectContaining({ descricao: 'Imagem reduzida para análise.' }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('gera a legenda quando a preferência de privacidade nunca foi salva', async () => {
    prepararDescricaoImagem()
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      const configuracoes: Record<string, string | null> = {
        provedor_ia: 'gemini',
        api_key_gemini: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
        privacidade_ia: null,
      }
      return configuracoes[chave] ?? null
    })

    await expect(new IaExecucaoService().descreverImagem({ ...solicitacao, modo: 'legenda' }))
      .resolves.toEqual(expect.objectContaining({ descricao: 'Objeto metálico sobre uma superfície clara.' }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('deve bloquear descrição de imagem enquanto o modo protegido estiver ativo', async () => {
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      const configuracoes: Record<string, string> = {
        provedor_ia: 'gemini',
        api_key_gemini: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
        privacidade_ia: JSON.stringify({
          versao: 1,
          enviarConteudoIntegral: false,
        }),
      }
      return configuracoes[chave] ?? null
    })

    await expect(new IaExecucaoService().descreverImagem(solicitacao))
      .rejects.toThrow('IMAGEM_PROTEGIDA')
    expect(obterImagemLaudoPorIdMock).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deve propagar falha de pertencimento ao laudo sem chamar o provedor', async () => {
    obterImagemLaudoPorIdMock.mockRejectedValue(new Error('A imagem selecionada não pertence ao laudo.'))

    await expect(new IaExecucaoService().descreverImagem(solicitacao))
      .rejects.toThrow('A imagem selecionada não pertence ao laudo.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('normaliza o perfil persistido e rejeita preferências inválidas antes de salvar', async () => {
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      if (chave === 'perfil_resposta_ia') return JSON.stringify({
        versao: 1,
        tom: 'formal',
        detalhamento: 'detalhado',
        instrucoesPersonalizadas: 'Use frases objetivas.',
        temperatura: 0.7,
      })
      return null
    })
    const servico = new IaExecucaoService()

    await expect(servico.obterPerfil()).resolves.toMatchObject({ tom: 'formal', temperatura: 0.7 })
    await expect(servico.salvarPerfil({
      versao: 1,
      tom: 'direto',
      detalhamento: 'conciso',
      instrucoesPersonalizadas: '',
      temperatura: 0.1,
    })).resolves.toBeUndefined()
    expect(configuracaoSalvarMock).toHaveBeenCalledWith(
      'perfil_resposta_ia',
      expect.stringContaining('"tom":"direto"'),
      'json',
      'Preferências das respostas de IA',
    )
    await expect(servico.salvarPerfil({ versao: 1, tom: 'direto', detalhamento: 'conciso', instrucoesPersonalizadas: '', temperatura: 2 }))
      .rejects.toThrow('Perfil de resposta inválido')
  })

  it('expõe contexto não configurado e rejeita solicitações de execução inválidas', async () => {
    configuracaoObterMock.mockResolvedValue(null)
    const servico = new IaExecucaoService()

    await expect(servico.obterContexto()).resolves.toEqual({ configurado: false, suportaVisao: false })
    await expect(servico.executar({ ...solicitacaoTexto, operationId: '', fragmentos: [] }))
      .rejects.toThrow('Solicitação de IA inválida')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('valida a chave e o modelo com uma chamada mínima no mesmo endpoint usado pela execução', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'OK' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    await expect(new IaExecucaoService().testarConexao({
      operationId: 'teste-conexao-1',
      provedor: 'gemini',
      apiKey: 'chave-formulario',
      modelo: 'gemini-3.5-flash-lite',
    })).resolves.toMatchObject({
      configurado: true,
      provedor: 'gemini',
      modelo: 'gemini-3.5-flash-lite',
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer chave-formulario',
          'Content-Type': 'application/json',
        },
      }),
    )
    const [, opcoes] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(opcoes.body))).toMatchObject({
      model: 'gemini-3.5-flash-lite',
      max_tokens: 1,
    })
  })

  it('não rejeita um modelo funcional só porque ele poderia faltar na listagem do provedor', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'OK' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    await expect(new IaExecucaoService().testarConexao()).resolves.toMatchObject({
      provedor: 'gemini',
      modelo: 'gemini-3.5-flash-lite',
    })
  })

  it('mantém o teste ativo pelo mesmo prazo das demais chamadas de IA', async () => {
    vi.useFakeTimers()
    try {
      let concluirResposta: ((resposta: Response) => void) | undefined
      fetchMock.mockImplementation(() => new Promise<Response>(resolve => {
        concluirResposta = resolve
      }))

      const teste = new IaExecucaoService().testarConexao({
        operationId: 'teste-conexao-lento',
        provedor: 'gemini',
        apiKey: 'chave-formulario',
        modelo: 'gemini-3.5-flash-lite',
      })
      await vi.advanceTimersByTimeAsync(25_000)

      const [, opcoes] = fetchMock.mock.calls[0] as [string, RequestInit]
      expect((opcoes.signal as AbortSignal).aborted).toBe(false)
      concluirResposta?.(new Response(JSON.stringify({
        choices: [{ message: { content: 'OK' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      await expect(teste).resolves.toMatchObject({ modelo: 'gemini-3.5-flash-lite' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('informa credencial recusada durante o teste de conexão', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 401 }))

    await expect(new IaExecucaoService().testarConexao()).rejects.toThrow('NAO_AUTORIZADO')
  })

  it('cancela imediatamente o teste de conexão em andamento', async () => {
    fetchMock.mockImplementation((_url: string, opcoes: RequestInit) => new Promise<Response>((_resolve, reject) => {
      opcoes.signal?.addEventListener('abort', () => reject(new Error('abortado')))
    }))
    const servico = new IaExecucaoService()
    const teste = servico.testarConexao({
      operationId: 'teste-conexao-cancelado',
      provedor: 'gemini',
      apiKey: 'chave-formulario',
      modelo: 'gemini-3.5-flash-lite',
    })
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    servico.cancelar('teste-conexao-cancelado')

    await expect(teste).rejects.toThrow('CANCELADO')
  })

  it('informa resposta inválida quando a chamada de teste não retorna escolhas', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }))

    await expect(new IaExecucaoService().testarConexao()).rejects.toThrow('RESPOSTA_INVALIDA')
  })
})

describe('ia-execucao.service — falhas da rede', () => {
  const paginaHtml = (status: number) => new Response('<html>bloqueado</html>', { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  const respostaResumo = () => new Response(JSON.stringify({
    choices: [{ message: { content: '{"fragmentos":[{"id":"texto-0","texto":"Resumo."}]}' } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  const cenarios = [
    ['proxy sem autenticação', () => new Response('', { status: 407 }), 'PROXY_AUTENTICACAO'],
    ['página de bloqueio com HTTP 403', () => paginaHtml(403), 'CONEXAO_RECUSADA'],
    ['página de bloqueio com HTTP 200', () => paginaHtml(200), 'CONEXAO_RECUSADA'],
  ] as const

  beforeEach(() => {
    fetchMock.mockReset()
    logWarnMock.mockReset()
    configuracaoObterMock.mockReset()
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      const configuracoes: Record<string, string> = {
        provedor_ia: 'gemini',
        api_key_gemini: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
      }
      return configuracoes[chave] ?? null
    })
  })

  it.each(cenarios)('classifica %s no teste de conexão', async (_cenario, criarResposta, codigo) => {
    fetchMock.mockResolvedValue(criarResposta())

    await expect(new IaExecucaoService().testarConexao()).rejects.toThrow(codigo)
  })

  it.each(cenarios)('classifica %s na execução sem nova tentativa', async (_cenario, criarResposta, codigo) => {
    fetchMock.mockResolvedValue(criarResposta())

    await expect(new IaExecucaoService().executar(solicitacaoTexto)).rejects.toThrow(codigo)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('recusa redirecionamento e envia com tempo limite', async () => {
    fetchMock.mockResolvedValue(respostaResumo())

    await new IaExecucaoService().executar(solicitacaoTexto)

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }))
  })

  it.each([
    ['net::ERR_CERT_AUTHORITY_INVALID', 'CERTIFICADO_TLS_INVALIDO'],
    ['net::ERR_PROXY_CONNECTION_FAILED', 'CONEXAO_RECUSADA'],
    ['net::ERR_NAME_NOT_RESOLVED', 'DNS_INDISPONIVEL'],
  ])('falha na primeira tentativa em erro definitivo %s', async (mensagem, codigo) => {
    fetchMock.mockRejectedValue(new Error(mensagem))

    await expect(new IaExecucaoService().executar(solicitacaoTexto)).rejects.toThrow(codigo)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(logWarnMock).toHaveBeenCalledWith(
      'Falha de rede ao acessar o provedor de IA',
      { provedor: 'gemini', codigo: mensagem.replace('net::', '') },
    )
    expect(JSON.stringify(logWarnMock.mock.calls)).not.toContain('chave-teste')
  })

  it('repete erro transitório três vezes e informa o código classificado', async () => {
    vi.useFakeTimers()
    try {
      fetchMock.mockRejectedValue(new Error('net::ERR_CONNECTION_RESET'))
      const falha = expect(new IaExecucaoService().executar(solicitacaoTexto)).rejects.toThrow('CONEXAO_INTERROMPIDA')

      await vi.advanceTimersByTimeAsync(10_000)

      await falha
      expect(fetchMock).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('cancela o corpo recusado antes de tentar novamente', async () => {
    const cancelar = vi.fn(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    fetchMock
      .mockResolvedValueOnce(new Response(new ReadableStream({ cancel: cancelar }), { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(respostaResumo())

    const resposta = await new IaExecucaoService().executar(solicitacaoTexto)

    expect(resposta.fragmentos[0].texto).toBe('Resumo.')
    expect(cancelar).toHaveBeenCalledTimes(1)
  })

  it('mantém o cancelamento ativo enquanto o corpo da resposta não chega', async () => {
    fetchMock.mockImplementation(async (_url: string, opcoes: RequestInit) => new Response(new ReadableStream({
      start(controlador) {
        opcoes.signal?.addEventListener('abort', () => controlador.error(new Error('net::ERR_FAILED')))
      },
    }), { status: 200 }))
    const servico = new IaExecucaoService()
    const execucao = servico.executar(solicitacaoTexto)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    servico.cancelar(solicitacaoTexto.operationId)

    await expect(execucao).rejects.toThrow('CANCELADO')
  })
})

describe('ia-execucao.service — proteção, modelos e cancelamento', () => {
  const sensiveis = {
    url: 'https://sigiloso.exemplo/x',
    processo: '1234567-89.2026.8.16.0001',
    rep: 'REP 4321/2025',
    data: '31/12/2025',
    numero: '987654',
    campo: '{{nome_vitima}}',
  }
  const tudoSensivel = Object.values(sensiveis).join(' ; ')

  const configurar = (extras: Record<string, string> = {}) => {
    const configuracoes: Record<string, string> = {
      provedor_ia: 'gemini',
      api_key_gemini: 'chave-teste',
      api_key_groq: 'chave-teste',
      modelo_gemini_padrao: 'gemini-3.5-flash-lite',
      ...extras,
    }
    configuracaoObterMock.mockImplementation(async (chave: string) => configuracoes[chave] ?? null)
  }
  const modoProtegido = { privacidade_ia: JSON.stringify({ versao: 1, enviarConteudoIntegral: false }) }
  const responder = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  const corpos = () => fetchMock.mock.calls.map(([, opcoes]) => String((opcoes as RequestInit).body))
  const sinais = () => fetchMock.mock.calls.map(([, opcoes]) => (opcoes as RequestInit).signal as AbortSignal)
  const tokens = (corpo: string) => [...new Set(corpo.match(/\[\[DADO_RESERVADO_\d{4}\]\]/g))].join(' ; ')
  const consultaRespondida = (resposta: string) => responder(JSON.stringify({ estado: 'respondida', resposta, evidencias: [] }))
  const esperarAbortar = (_url: string, opcoes: RequestInit) => new Promise<Response>((_resolve, reject) => {
    opcoes.signal?.addEventListener('abort', () => reject(new Error('abortado')))
  })
  const blocosExtensos = (prefixo: string) => [1, 2, 3].map(indice => ({
    ...solicitacaoConsulta.blocos[0],
    id: `secao-1:${indice}`,
    texto: `${prefixo} ${'a '.repeat(10_000)}`,
  }))

  const consultaSensivel = {
    ...solicitacaoConsulta,
    pergunta: `Confira ${tudoSensivel}`,
    conteudoProtegido: true,
    memoria: [{ pergunta: `Antes ${tudoSensivel}`, resposta: `Depois ${tudoSensivel}` }],
    blocos: [{
      ...solicitacaoConsulta.blocos[0],
      secaoTitulo: `Seção ${tudoSensivel}`,
      titulo: `Título ${tudoSensivel}`,
      texto: `Texto ${tudoSensivel}`,
    }],
  }

  const esperarSemSensiveis = (quantidade: number) => {
    expect(fetchMock).toHaveBeenCalledTimes(quantidade)
    for (const corpo of corpos()) {
      for (const valor of Object.values(sensiveis)) expect(corpo).not.toContain(valor)
    }
  }

  beforeEach(() => {
    configuracaoObterMock.mockReset()
    obterImagemLaudoPorIdMock.mockReset().mockResolvedValue(criarImagem())
    obterMiniaturasImagensLaudoMock.mockReset().mockResolvedValue([criarMiniatura()])
    fetchMock.mockReset()
    configurar()
  })

  it.each([
    ['transformação', async () => {
      const resposta = await new IaExecucaoService().executar({
        ...solicitacaoTexto,
        instrucao: tudoSensivel,
        contextoResolvido: tudoSensivel,
        fragmentos: [{ id: 'texto-0', texto: tudoSensivel }],
      })
      return resposta.fragmentos[0].texto
    }, (texto: string) => JSON.stringify({ fragmentos: [{ id: 'texto-0', texto }] })],
    ['consulta', async () => (await new IaExecucaoService().consultar(consultaSensivel)).resposta,
      (resposta: string) => JSON.stringify({ estado: 'respondida', resposta, evidencias: [] })],
  ] as const)('modo protegido não vaza dados em nenhuma repetição da %s e restaura a resposta', async (_caso, chamar, contrato) => {
    configurar({
      ...modoProtegido,
      perfil_resposta_ia: JSON.stringify({ versao: 1, tom: 'formal', detalhamento: 'equilibrado', instrucoesPersonalizadas: tudoSensivel }),
    })
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(new Response('{}', { status: 400 }))
      .mockResolvedValueOnce(responder('fora do contrato'))
      .mockImplementationOnce(async (_url: string, opcoes: RequestInit) => responder(contrato(tokens(String(opcoes.body)))))

    const restaurado = await chamar()

    esperarSemSensiveis(4)
    for (const valor of Object.values(sensiveis)) expect(restaurado).toContain(valor)
  })

  it('modo protegido não vaza dados nos lotes nem na consolidação da consulta', async () => {
    configurar(modoProtegido)
    fetchMock.mockImplementation(async (_url: string, opcoes: RequestInit) => consultaRespondida(tokens(String(opcoes.body))))

    const resposta = await new IaExecucaoService().consultar({ ...consultaSensivel, blocos: blocosExtensos(tudoSensivel) })

    esperarSemSensiveis(4)
    expect(resposta.resposta).toContain(sensiveis.processo)
  })

  it('recusa a consulta protegida quando o renderer não confirma a proteção', async () => {
    configurar(modoProtegido)

    await expect(new IaExecucaoService().consultar(solicitacaoConsulta)).rejects.toThrow('PROTECAO_NAO_APLICADA')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('não envia nada em nenhuma operação quando a privacidade salva está corrompida', async () => {
    configurar({ privacidade_ia: '{invalido' })
    const servico = new IaExecucaoService()

    for (const operacao of [
      () => servico.planejar(solicitacaoTexto),
      () => servico.executar(solicitacaoTexto),
      () => servico.consultar({ ...solicitacaoConsulta, conteudoProtegido: true }),
      () => servico.descreverImagem(solicitacao),
    ]) await expect(operacao()).rejects.toThrow('PRIVACIDADE_INVALIDA')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('cancela todas as chamadas em paralelo e permite refazer a mesma operação', async () => {
    const servico = new IaExecucaoService()
    const consulta = { ...solicitacaoConsulta, blocos: blocosExtensos('A') }
    fetchMock.mockImplementation(esperarAbortar)
    const cancelada = expect(servico.consultar(consulta)).rejects.toThrow('CANCELADO')
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))

    servico.cancelar(consulta.operationId)

    await cancelada
    expect(sinais().every(sinal => sinal.aborted)).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(3)

    fetchMock.mockImplementation(async () => consultaRespondida('Refeita.'))
    await expect(servico.consultar(consulta)).resolves.toMatchObject({ resposta: 'Refeita.' })
  })

  it('aborta os demais lotes quando um deles falha', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 })).mockImplementation(esperarAbortar)

    await expect(new IaExecucaoService().consultar({ ...solicitacaoConsulta, blocos: blocosExtensos('A') }))
      .rejects.toThrow('NAO_AUTORIZADO')
    expect(sinais().slice(1).map(sinal => sinal.aborted)).toEqual([true, true])
  })

  const executarAcao = async (acao: 'reescrever' | 'clareza' | 'ortografia') => {
    fetchMock.mockReset().mockResolvedValue(responder('{"fragmentos":[{"id":"texto-0","texto":"Ok."}]}'))
    await new IaExecucaoService().executar({ ...solicitacaoTexto, acao })
    return corpos()[0]
  }

  it.each(['reescrever', 'clareza'] as const)('aplica a instrução de redação em %s, com a salva no lugar do padrão', async acao => {
    expect(await executarAcao(acao)).toContain('Instrução de redação: Reescreva em linguagem técnico-pericial')

    configurar({ instrucao_reescrita_ia: JSON.stringify({ versao: 1, instrucao: 'Use frases curtas.' }) })
    const corpo = await executarAcao(acao)
    expect(corpo).toContain('Instrução de redação: Use frases curtas.')
    expect(corpo).not.toContain('Reescreva em linguagem técnico-pericial')
  })

  it('não aplica a instrução de redação na ortografia', async () => {
    configurar({ instrucao_reescrita_ia: JSON.stringify({ versao: 1, instrucao: 'Use frases curtas.' }) })

    const corpo = await executarAcao('ortografia')

    expect(corpo).not.toContain('Instrução de redação')
    expect(corpo).not.toContain('Use frases curtas.')
  })

  it.each(['{invalido', JSON.stringify({ versao: 1, instrucao: '   ' })])('usa o padrão e registra quando a instrução salva é %s', async salva => {
    logWarnMock.mockReset()
    configurar({ instrucao_reescrita_ia: salva })

    expect(await executarAcao('reescrever')).toContain('Instrução de redação: Reescreva em linguagem técnico-pericial')
    expect(logWarnMock).toHaveBeenCalledWith('Instrução de reescrita inválida; usando padrão')
  })

  it.each([
    ['gemini', 'modelo_gemini_padrao', 'gemini-2.5-pro', 'gemini-3.8-flash', false],
    ['groq', 'modelo_ia_padrao', 'meta-llama/llama-4-scout-17b-16e-instruct', 'qwen/qwen3.8-27b', true],
  ] as const)('%s: aceita o modelo antigo, envia o substituto e trata a temperatura em todos os envios', async (provedor, chaveModelo, antigo, novo, usaTemperatura) => {
    configurar({ provedor_ia: provedor, [chaveModelo]: antigo })
    const servico = new IaExecucaoService()
    fetchMock.mockImplementation(async () => responder('{"fragmentos":[{"id":"texto-0","texto":"Ok."}],"estado":"respondida","resposta":"Ok.","evidencias":[]}'))

    await expect(servico.planejar({ ...solicitacaoTexto, modelo: antigo })).resolves.toMatchObject({ modelo: novo })
    await servico.executar({ ...solicitacaoTexto, modelo: antigo })
    await servico.consultar({ ...solicitacaoConsulta, modelo: antigo })
    await servico.testarConexao({ operationId: 'teste', provedor, apiKey: 'chave-teste', modelo: antigo })
    await servico.descreverImagem(solicitacao)

    expect(fetchMock).toHaveBeenCalledTimes(4)
    for (const corpo of corpos().map(texto => JSON.parse(texto) as Record<string, unknown>)) {
      expect(corpo.model).toBe(novo)
      expect('temperature' in corpo).toBe(usaTemperatura)
    }
  })
})

describe('ia-execucao.service — consulta com figuras', () => {
  let privacidade: boolean[]
  let provedor: 'groq' | 'gemini'
  let modeloGroq: string

  const miniatura = 'data:image/jpeg;base64,bWluaWF0dXJh'
  const blocoFigura = {
    id: 'figura-1', tipo: 'figura' as const, ordem: 1, secaoId: 'secao-1', secaoTitulo: 'Exames', titulo: 'Figura 1',
    ancora: 'oc-1', texto: 'Vista frontal', imagemId: 'img-1',
  }
  const comFiguras = {
    ...solicitacaoConsulta,
    blocos: [...solicitacaoConsulta.blocos, blocoFigura],
    figuras: { laudoId: 'laudo-1', itens: [{ blocoId: 'figura-1', imagemId: 'img-1' }] },
  }
  const semFiguras = { ...comFiguras, blocos: solicitacaoConsulta.blocos, figuras: { laudoId: 'laudo-1', itens: [] } }

  const responder = (...evidencias: string[]) => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ estado: 'respondida', resposta: 'Há três armas.', evidencias }) } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  const corpos = () => fetchMock.mock.calls.map(chamada => String((chamada[1] as RequestInit).body))
  const lerCorpo = (corpo: string) => JSON.parse(corpo) as {
    messages: Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }>
  }

  beforeEach(() => {
    privacidade = [true]
    provedor = 'gemini'
    modeloGroq = 'qwen/qwen3.8-27b'
    for (const mock of [configuracaoObterMock, fetchMock, obterMiniaturasImagensLaudoMock, listarIdsImagensVinculadasLaudoMock, cancelarProcessamentoImagensMock]) {
      mock.mockReset()
    }
    listarIdsImagensVinculadasLaudoMock.mockImplementation(async (_laudo: string, ids: string[]) => new Set(ids))
    obterMiniaturasImagensLaudoMock.mockResolvedValue([{ id: 'img-1', thumbnailDataUri: miniatura }])
    fetchMock.mockImplementation(async () => responder())
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      // Cada leitura consome um estado: a preferência pode mudar durante a operação.
      if (chave === 'privacidade_ia') {
        const integral = privacidade.length > 1 ? privacidade.shift() : privacidade[0]
        return JSON.stringify({ versao: 1, enviarConteudoIntegral: integral })
      }
      const configuracoes: Record<string, string> = {
        provedor_ia: provedor,
        api_key_gemini: 'chave-teste',
        api_key_groq: 'chave-teste',
        modelo_gemini_padrao: 'gemini-3.5-flash-lite',
        modelo_ia_padrao: modeloGroq,
      }
      return configuracoes[chave] ?? null
    })
  })

  it('faz uma única chamada com o rótulo antes de cada imagem', async () => {
    fetchMock.mockImplementation(async () => responder('figura-1'))

    await expect(new IaExecucaoService().consultar(comFiguras)).resolves.toMatchObject({ evidencias: [{ blocoId: 'figura-1' }] })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const conteudo = lerCorpo(corpos()[0]).messages[1].content as Array<{ type: string; text?: string; image_url?: { url: string } }>
    expect(conteudo.map(parte => parte.type)).toEqual(['text', 'text', 'image_url'])
    expect(conteudo[1].text).toBe('Imagem de Figura 1 (id figura-1):')
    expect(conteudo[2].image_url?.url).toBe(miniatura)
  })

  it('recusa figuras no modo protegido sem ler imagem nem chamar o provedor', async () => {
    privacidade = [false]

    await expect(new IaExecucaoService().consultar({ ...comFiguras, conteudoProtegido: true })).rejects.toThrow('IMAGEM_PROTEGIDA')

    expect(listarIdsImagensVinculadasLaudoMock).not.toHaveBeenCalled()
    expect(obterMiniaturasImagensLaudoMock).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('não envia nada quando o modo protegido é ligado durante a preparação das imagens', async () => {
    privacidade = [true, false]

    await expect(new IaExecucaoService().consultar(comFiguras)).rejects.toThrow('IMAGEM_PROTEGIDA')

    expect(obterMiniaturasImagensLaudoMock).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('segue só com texto no modo protegido, sem bytes de imagem no corpo', async () => {
    privacidade = [false]

    await new IaExecucaoService().consultar({ ...semFiguras, conteudoProtegido: true })

    expect(corpos()).toHaveLength(1)
    expect(corpos()[0]).not.toContain('data:image')
    expect(corpos()[0]).toContain('As imagens das figuras não foram enviadas')
  })

  it('recusa figuras em modelo sem visão antes de ler imagem', async () => {
    provedor = 'groq'
    modeloGroq = 'openai/gpt-oss-120b'

    await expect(new IaExecucaoService().consultar(comFiguras)).rejects.toThrow('MODELO_INCOMPATIVEL')

    expect(listarIdsImagensVinculadasLaudoMock).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['HTTP 413', () => new Response('', { status: 413 })],
    ['HTTP 400 por tamanho', () => new Response('{"error":{"message":"Request payload size exceeds the limit"}}', { status: 400 })],
  ])('não repete o mesmo corpo recusado com %s', async (_cenario, criarResposta) => {
    fetchMock.mockImplementation(async () => criarResposta())

    await expect(new IaExecucaoService().consultar(comFiguras)).rejects.toThrow('REQUISICAO_GRANDE')

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('não transmite corpo acima do teto do modelo', async () => {
    obterMiniaturasImagensLaudoMock.mockResolvedValue([{ id: 'img-1', thumbnailDataUri: `data:image/jpeg;base64,${'a'.repeat(19 * 1024 * 1024)}` }])

    await expect(new IaExecucaoService().consultar(comFiguras)).rejects.toThrow('REQUISICAO_GRANDE')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  const contextoLongo = [0, 1].map(indice => ({
    ...solicitacaoConsulta.blocos[0], id: `secao-1:${indice + 1}`, ordem: indice, texto: 'a'.repeat(40_000),
  }))

  it('recusa figuras quando o texto precisa ser dividido em partes', async () => {
    await expect(new IaExecucaoService().consultar({ ...comFiguras, blocos: [...contextoLongo, blocoFigura] }))
      .rejects.toThrow('FIGURAS_CONTEXTO_GRANDE')

    expect(listarIdsImagensVinculadasLaudoMock).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('não anexa imagens aos lotes nem à consolidação', async () => {
    await new IaExecucaoService().consultar({ ...semFiguras, blocos: contextoLongo })

    expect(fetchMock.mock.calls.length).toBeGreaterThan(1)
    for (const corpo of corpos()) {
      expect(typeof lerCorpo(corpo).messages[1].content).toBe('string')
      expect(corpo).toContain('As imagens das figuras não foram enviadas')
    }
  })

  it('cancela a preparação das imagens sem chamar o provedor', async () => {
    const servico = new IaExecucaoService()
    obterMiniaturasImagensLaudoMock.mockImplementation(async () => {
      servico.cancelar(comFiguras.operationId)
      return [{ id: 'img-1', thumbnailDataUri: miniatura }]
    })

    await expect(servico.consultar(comFiguras)).rejects.toThrow('CANCELADO')

    expect(cancelarProcessamentoImagensMock).toHaveBeenCalledWith(comFiguras.operationId)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('ia-execucao.service — ditado por voz', () => {
  const audio = gerarWav(new Float32Array(16_000).fill(0.2))
  const pedido = { operationId: 'ditado-1', modelo: 'gemini-3.5-flash-lite', audio }
  let privacidade: string | null = null

  const responder = (conteudo: string, status = 200) => new Response(
    JSON.stringify({ choices: [{ message: { content: conteudo } }] }),
    { status, headers: { 'Content-Type': 'application/json' } },
  )
  const corpoEnviado = (indice = 0) => JSON.parse(String((fetchMock.mock.calls[indice][1] as RequestInit).body))

  beforeEach(() => {
    privacidade = null
    configuracaoObterMock.mockReset()
    fetchMock.mockReset()
    logInfoMock.mockReset()
    logWarnMock.mockReset()
    fetchMock.mockImplementation(async () => responder('{"transcricao":"  calibre ponto quarenta "}'))
    configuracaoObterMock.mockImplementation(async (chave: string) => {
      if (chave === 'privacidade_ia') return privacidade
      const configuracoes: Record<string, string> = { api_key_gemini: 'chave-teste', api_key_groq: 'chave-teste' }
      return configuracoes[chave] ?? null
    })
  })

  it('envia o WAV ao modelo e devolve o texto, sem registrá-lo no log', async () => {
    const resposta = await new IaExecucaoService().transcreverAudio(pedido)

    expect(resposta).toEqual({ operationId: 'ditado-1', transcricao: 'calibre ponto quarenta', modelo: 'gemini-3.5-flash-lite' })
    const corpo = corpoEnviado()
    expect(corpo.model).toBe('gemini-3.5-flash-lite')
    expect(corpo.messages[1].content[1]).toEqual({
      type: 'input_audio',
      input_audio: { data: Buffer.from(audio).toString('base64'), format: 'wav' },
    })
    expect(logInfoMock).toHaveBeenCalledWith('Ditado transcrito', {
      operationId: 'ditado-1', modelo: 'gemini-3.5-flash-lite', duracaoSegundos: 1, bytes: audio.byteLength,
    })
  })

  it('repete uma vez sem response_format quando o provedor recusa a solicitação', async () => {
    fetchMock.mockImplementation(async () => responder('recusado', 400))

    await expect(new IaExecucaoService().transcreverAudio(pedido)).rejects.toThrow('ENTRADA_INVALIDA')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(corpoEnviado(0).response_format).toEqual({ type: 'json_object' })
    expect(corpoEnviado(1)).not.toHaveProperty('response_format')
  })

  it('não chama o provedor para um modelo sem áudio', async () => {
    await expect(new IaExecucaoService().transcreverAudio({ ...pedido, modelo: 'openai/gpt-oss-120b' }))
      .rejects.toThrow('MODELO_INCOMPATIVEL')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('não chama o provedor com áudio fora do formato', async () => {
    await expect(new IaExecucaoService().transcreverAudio({ ...pedido, audio: new Uint8Array([1, 2, 3]) }))
      .rejects.toThrow('AUDIO_INVALIDO')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('envia a voz também no Modo protegido', async () => {
    privacidade = JSON.stringify({ versao: 1, enviarConteudoIntegral: false })

    await new IaExecucaoService().transcreverAudio(pedido)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('não envia quando a preferência de privacidade está corrompida', async () => {
    privacidade = '{inválido'

    await expect(new IaExecucaoService().transcreverAudio(pedido)).rejects.toThrow('PRIVACIDADE_INVALIDA')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['texto solto', '{"resposta":"outra chave"}', '{"transcricao":10}'])('recusa a resposta fora do formato: %s', async conteudo => {
    fetchMock.mockImplementation(async () => responder(conteudo))

    await expect(new IaExecucaoService().transcreverAudio(pedido)).rejects.toThrow('RESPOSTA_INVALIDA')
  })

  it('devolve texto vazio quando o provedor não identifica fala', async () => {
    fetchMock.mockImplementation(async () => responder('{"transcricao":""}'))

    await expect(new IaExecucaoService().transcreverAudio(pedido)).resolves.toMatchObject({ transcricao: '' })
  })
})
