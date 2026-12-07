import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoogleDrivePage } from '@/pages/GoogleDrivePage'
import { TemplatesPage } from '@/pages/TemplatesPage'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CHAVE_HOMOLOGACAO_GDL_HABILITADA } from '@shared/gdl/ambiente'
import { criarDadosB601 } from '@shared/types/b601.types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/components/editor/TinyMceEditor', () => ({ TinyMceEditor: () => null }))
vi.mock('@/components/template/ImportTemplateDialog', () => ({ ImportTemplateDialog: () => null }))

const MARGENS = { top: 3, right: 1, bottom: 1, left: 1 }
const ipcOriginal = window.ipcAPI

afterEach(() => {
  cleanup()
  window.ipcAPI = ipcOriginal
  vi.unstubAllGlobals()
})

function configuracao(valores: Record<string, string>) {
  return { ...ipcOriginal.configuracao, obter: vi.fn(async (chave: string) => ({ success: true, data: valores[chave] ?? null })) }
}

describe('prévia da cópia no Google Drive', () => {
  async function visualizar(ambiente: 'producao' | 'homologacao') {
    const previewPDF = vi.fn().mockResolvedValue({ success: false, error: 'Interceptado no teste' })
    const estado = { conectado: true, email: 'perito@exemplo.test', envioAutomatico: false, pendencias: 0 }
    const copia = { id: 'copia', laudoId: 'laudo', numeroRep: '100/2026', nome: 'copia.laWdo', tamanho: 1, modificadaEm: '2026-07-01T12:00:00.000Z', revisao: 'r1' }
    const campos = {
      b601: { ...criarDadosB601(), pecas: [{
        idLocal: 'peca', origem: 'gdl', alteradaLocalmente: false, tipoCodigo: '101', tipoPeca: 'ESTOJO(S)',
        comuns: {
          identificacao: 'Item 1', quantidade: 1, unidadeMedida: 'UNIDADES', quantidadeDescricao: '', examinadoInLoco: false,
          dataEntrada: '2026-07-01', lacreEntrada: 'L1', lacreSaida: '', dataLiberacao: '', codigoVestigio: '', consumida: 'N', observacao: '',
        },
        personalizados: { '101:origem_coleta': '94' }, extrasGdl: {},
      }] },
      integracaoGdl: { repsMesmoCaso: {
        ambiente: 'homologacao', numeroRep: '100', anoRep: '2026', numeroCaso: '1', consultadoEm: '2026-07-01T12:00:00.000Z',
        reps: [{ numero: '555', ano: '2026', codigoNatureza: 'T001' }],
      } },
    }
    window.ipcAPI = Object.assign({}, ipcOriginal, {
      configuracao: configuracao({ pdf_margins: JSON.stringify(MARGENS), gdl_ambiente: ambiente, [CHAVE_HOMOLOGACAO_GDL_HABILITADA]: 'true' }),
      template: { ...ipcOriginal.template, previewPDF },
      googleDrive: {
        ...ipcOriginal.googleDrive,
        estadoRapido: vi.fn().mockResolvedValue({ success: true, data: estado }),
        resumoCache: vi.fn().mockResolvedValue({ success: true, data: null }),
        resumo: vi.fn().mockResolvedValue({ success: true, data: { estado, copias: [copia], origem: 'drive' } }),
        listarLaudosConcluidos: vi.fn().mockResolvedValue({ success: true, data: [] }),
        onProgressoVerificacao: vi.fn(() => () => undefined),
        prepararVisualizacao: vi.fn().mockResolvedValue({ success: true, data: {
          titulo: 'Laudo', html: '<p>{{b601_tabela_material_coleta}}</p>', apresentacaoJson: null,
          contexto: {
            rep: { numero: '100/2026', data_requisicao: '2026-07-01', campos_especificos: JSON.stringify(campos) },
            solicitante: null, tipoExame: { nome: 'Balística', codigo: 'B-601' }, placeholders: [],
          },
        } }),
      },
    })
    render(<MemoryRouter><TooltipProvider><GoogleDrivePage /></TooltipProvider></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Visualizar' }))
    await waitFor(() => expect(previewPDF).toHaveBeenCalled())
    const [html, margens] = previewPDF.mock.calls[0] as [string, unknown]
    return { html, margens }
  }

  it('imprime com as margens configuradas', async () => {
    expect((await visualizar('homologacao')).margens).toEqual(MARGENS)
  })

  it.each([
    ['homologacao' as const, true],
    ['producao' as const, false],
  ])('só sugere o exame de coleta consultado no ambiente atual (%s)', async (ambiente, esperado) => {
    const { html } = await visualizar(ambiente)
    expect(html).toContain('data-b601-coleta')
    expect(html.includes('555/2026')).toBe(esperado)
  })
})

describe('prévia de template', () => {
  it('resolve cabeçalho e corpo com a mesma sessão, sem revarrer os valores', async () => {
    const previewPDF = vi.fn().mockResolvedValue({ success: false, error: 'Interceptado no teste' })
    const cabecalho = JSON.stringify({ primeiraPaginaHabilitada: true, todasPaginasHabilitadas: false,
      primeiraPagina: '<p>CAB {{tipo_exame_nome}} / {{solicitante_nome}} / {{meu_campo}}</p>', todasPaginas: '' })
    window.ipcAPI = Object.assign({}, ipcOriginal, {
      configuracao: { ...ipcOriginal.configuracao, obter: vi.fn(async (chave: string) => ({ success: true, data: chave.includes('cabecalho') ? cabecalho : null })) },
      template: {
        findAll: vi.fn().mockResolvedValue({ success: true, data: [{ id: 't', nome: 'Modelo', tipo_exame_id: 'e', tipo_exame_nome: 'Exame do modelo', qtd_secoes: 1, created_at: '2026-07-01' }] }),
        findSecoes: vi.fn().mockResolvedValue({ success: true, data: [{ id: 's', template_id: 't', nome: 'Corpo', ordem: 1, conteudo: '<p>CORPO {{meu_campo}} {{local_fato}}</p>' }] }),
        statusIntegrados: vi.fn().mockResolvedValue({ success: true, data: [] }),
        previewPDF,
      },
      tipoExame: { findAllSemFiltroStatus: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'e', codigo: 'X-1', nome: 'Exame do modelo' }] }) },
      categoria: { findAll: vi.fn().mockResolvedValue({ success: true, data: [] }) },
      placeholder: { findAll: vi.fn().mockResolvedValue({ success: true, data: [{ chave: 'meu_campo', valor: 'valor {{numero_rep}}' }] }) },
    })
    render(<MemoryRouter><TooltipProvider><TemplatesPage /></TooltipProvider></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Pré-visualizar' }))
    await waitFor(() => expect(previewPDF).toHaveBeenCalled())
    const html = previewPDF.mock.calls[0][0] as string
    expect(html).toContain('CAB Exame do modelo / Delegacia de Polícia Civil / valor 321.654-2026')
    // Campo sem valor continua visível como chave na prévia.
    expect(html).toContain('CORPO valor 321.654-2026 {{local_fato}}')
  })
})
