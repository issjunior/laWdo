import { toast } from 'sonner'
import { identificarNaturezaExame } from '@shared/gdl/natureza-exame'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { REPsPage } from '@/pages/REPsPage'
import type { DadosImportacaoB602, PecaB602, ResultadoImportacaoExame } from '@shared/types/b602-gdl.types'

const { toastInfo } = vi.hoisted(() => ({ toastInfo: vi.fn() }))

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), info: toastInfo, success: vi.fn(), warning: vi.fn() },
}))

vi.mock('@/contexts/AlteracoesPendentesContext', () => ({
  useRegistrarAlteracoesPendentes: () => undefined,
}))

vi.mock('@/components/data-table/data-table', () => ({
  DataTable: ({ data, columns }: { data: unknown[]; columns: Array<{ id?: string; cell?: (contexto: { row: { original: unknown } }) => React.ReactNode }> }) => (
    <div data-testid="tabela-reps">{data.map((rep, indice) => <div key={indice}>{columns.find(coluna => coluna.id === 'actions')?.cell?.({ row: { original: rep } })}</div>)}</div>
  ),
}))

vi.mock('@/components/rep/RepStepper', () => ({
  RepStepper: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useRepStepperContext: () => '',
}))

function criarPeca(): PecaB602 {
  return {
    idLocal: 'peca-gdl-1001',
    origem: 'gdl',
    alteradaLocalmente: false,
    codPecaGdl: 1001,
    tipoCodigo: '476',
    tipoPeca: 'CARABINA(S)',
    comuns: {
      identificacao: 'CARABINA INTEGRADA',
      quantidade: 1,
      unidadeMedida: 'UNIDADE',
      quantidadeDescricao: '',
      examinadoInLoco: false,
      materialIncinerado: 'N',
      dataEntrada: '',
      lacreEntrada: '',
      lacreSaida: '',
      dataLiberacao: '',
      codigoVestigio: '',
      consumida: 'N',
      observacao: '',
    },
    personalizados: { '476:arma_institucional': '98' },
    extrasGdl: {},
  }
}

const resultadoConsulta: ResultadoImportacaoExame<DadosImportacaoB602> = {
  codigoExame: 'B-602',
  naturezaExameGdl: 'B602 - EXAME BALÍSTICO',
  camposGerais: {
    numero: '109026-2026',
    data_requisicao: '2026-07-19',
    tipo_solicitacao: 'BO',
    numero_documento: '3216-2026/JO',
    observacoes: 'Quesito aberto importado do GDL',
    b602_numero_bo: '123/2026',
    b602_envolvidos_0: 'PESSOA TESTE',
    b602_local_cidade: 'CURITIBA',
    b602_local_uf: 'PR',
  },
  camposEspecificos: {
    pecas: [criarPeca()],
    dadosSolicitacao: {
      orgao: 'UNIDADE POLICIAL',
      responsavel: '',
      autoridade: '',
      origensDisponiveis: [{ tipo: 'BO', numero: '123/2026' }],
    },
    dadosInvestigacao: {
      envolvidos: ['PESSOA TESTE'],
      boletinsOcorrencia: [{ tipo: 'BO', numero: '123/2026' }],
      inqueritosPoliciais: [],
    },
  },
  avisos: [{
    codigo: 'FUNCIONAMENTO_NAO_TESTADO_PADRAO',
    mensagem: 'O campo Funcionamento foi definido automaticamente como "NÃO TESTADO" para as peças importadas nas quais essa informação não foi retornada pelo GDL.',
    contexto: { quantidadePecas: 1 },
  }],
}

const ipcApiOriginal = window.ipcAPI
const criarRep = vi.fn()
const consultarRep = vi.fn()
const identificarRep = vi.fn()
const listarMinhasReps = vi.fn()

function obterUfSelecionada(): HTMLElement {
  const controle = screen.getAllByRole('combobox').find(item => ['PR', 'SC'].includes(item.textContent?.trim() ?? ''))
  if (!controle) throw new Error('Controle de UF não encontrado')
  return controle
}

async function clicarAplicacaoGdl(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: /^(Aplicar ao Formulário|Preencher formulário)$/ }))
}

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false
  HTMLElement.prototype.setPointerCapture = () => undefined
  HTMLElement.prototype.releasePointerCapture = () => undefined
  HTMLElement.prototype.scrollIntoView = () => undefined
})

describe('integração da consulta geral GDL com REPsPage', () => {
  beforeEach(() => {
    criarRep.mockResolvedValue({ success: true, data: { id: 'rep-criada' } })
    identificarRep.mockResolvedValue({ success: true, data: {
      consultaId: '11111111-1111-4111-8111-111111111111',
      identificacao: identificarNaturezaExame('B602 - EXAME BALÍSTICO'),
      tiposLocais: [{ id: 'tipo-b602', codigo: 'B-602', nome: 'Balística' }],
      avisos: [],
    } })
    consultarRep.mockResolvedValue({ success: true, data: resultadoConsulta })
    listarMinhasReps.mockResolvedValue({
      success: true,
      data: {
        reps: [{
          idGdl: 1, numero: '109026', ano: '2026', naturezaExame: 'B-602 - EXAME BALÍSTICO',
          naturezaExameComCodigo: 'B-602 - EXAME BALÍSTICO',
          status: 'Laudo em Execução', dataDesignacao: '2026-07-19T14:30', quantidadeFotos: 5,
        }],
        listagemId: '11111111-1111-4111-8111-111111111111',
        paginaAtual: 1,
        temAnterior: false,
        temProxima: false,
      },
    })
    toastInfo.mockReset()

    Object.defineProperty(window, 'ipcAPI', {
      value: {
        ...ipcApiOriginal,
        rep: {
          findAll: vi.fn().mockResolvedValue({ success: true, data: [] }),
          create: criarRep,
        },
        laudo: {
          findAll: vi.fn().mockResolvedValue({ success: true, data: [] }),
        },
        solicitante: {
          findAll: vi.fn().mockResolvedValue({ success: true, data: [] }),
        },
        tipoExame: {
          findAll: vi.fn().mockResolvedValue({
            success: true,
            data: [{ id: 'tipo-b602', codigo: 'B-602', nome: 'Balística' }],
          }),
        },
        template: {
          findByTipoExame: vi.fn().mockResolvedValue({ success: true, data: [] }),
        },
        configuracao: {
          obter: vi.fn().mockResolvedValue({ success: true, data: 'homologacao' }),
        },
        gdl: {
          testarConexao: vi.fn().mockResolvedValue({
            success: true,
            data: {
              sucesso: true,
              latencia: 20,
              ambiente: 'homologacao',
              statusCode: 200,
              autenticado: true,
            },
          }),
          consultarRep,
          identificarRep,
          converterConsultaRep: consultarRep,
          listarMinhasReps,
          obterPreferenciaListagem: vi.fn().mockResolvedValue({ success: true, data: { habilitada: true } }),
          obterMinhasRepsCache: vi.fn().mockResolvedValue({ success: true, data: null }),
          atualizarMinhasRepsCache: vi.fn().mockImplementation(async () => {
            const pagina = await listarMinhasReps()
            return { success: true, data: { reps: pagina.data.reps, atualizadoEm: new Date().toISOString() } }
          }),
          consultarNaturezasMinhasReps: vi.fn().mockResolvedValue({
            success: true, data: [{ idGdl: 1, naturezaExameComCodigo: 'B-602 - EXAME BALÍSTICO' }],
          }),
        },
      },
      writable: true,
    })
  })

  afterAll(() => {
    Object.defineProperty(window, 'ipcAPI', { value: ipcApiOriginal, writable: true })
  })

  it.each(['com-tabela', 'sem-tabela'])('cria sem consultar as REPs do caso: %s', async cenario => {
    vi.mocked(sessionStorage.getItem).mockReturnValue(JSON.stringify({ id: 'perito-1', username: 'perito', name: 'Perito', email: 'p@teste.local' }));
    const criar = vi.fn().mockResolvedValue({ success: true, data: { id: 'laudo-novo', conteudo: cenario === 'sem-tabela' ? '<p>Outro template</p>' : '{{b601_tabela_material_coleta}}' } });
    const consultar = vi.fn();
    Object.defineProperty(window, 'ipcAPI', { writable: true, value: {
      ...window.ipcAPI,
      rep: { ...window.ipcAPI.rep, findAll: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'rep-1', numero: '100/2026', tipo_exame_id: 'tipo-b602', status: 'Pendente' }] }) },
      laudo: { ...window.ipcAPI.laudo, create: criar },
      template: { findByTipoExame: vi.fn().mockResolvedValue({ success: true, data: [{ id: 'template-1', nome: 'Laudo Padrão B-602' }] }) },
      gdl: { ...window.ipcAPI.gdl, consultarRepsMesmoCaso: consultar },
    } });
    render(<MemoryRouter><REPsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Criar laudo para REP 100/2026' }));
    const botao = await screen.findByRole('button', { name: 'Criar Laudo' });
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.click(botao);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Laudo criado com sucesso!'));
    expect(consultar).not.toHaveBeenCalled();
    expect(criar).toHaveBeenCalledTimes(1);
    vi.mocked(sessionStorage.getItem).mockReturnValue(null);
  });

  it.each(['B-601', 'B-602'])('seleciona o template padrão de %s após importar e oculta somente o aviso informativo B601', async codigo => {
    const tipoId = codigo === 'B-601' ? 'tipo-b601' : 'tipo-b602';
    vi.mocked(window.ipcAPI.tipoExame.findAll).mockResolvedValue({ success: true, error: '', data: [{ id: tipoId, codigo, nome: 'Balística' }] });
    vi.mocked(window.ipcAPI.template.findByTipoExame).mockResolvedValue({ success: true, error: '', data: [
      { id: 'template-outro', nome: 'Outro modelo' },
      { id: 'template-padrao', nome: `Laudo Padrão ${codigo}` },
    ] });
    identificarRep.mockResolvedValue({ success: true, data: {
      consultaId: '11111111-1111-4111-8111-111111111111', identificacao: identificarNaturezaExame(codigo + ' - EXAME'),
      tiposLocais: [{ id: tipoId, codigo, nome: 'Balística' }], avisos: [],
    } });
    consultarRep.mockResolvedValue({ success: true, data: {
      ...resultadoConsulta, codigoExame: codigo,
      camposGerais: Object.fromEntries(Object.entries(resultadoConsulta.camposGerais)
        .filter(([chave]) => chave !== 'b602_local_uf')
        .map(([chave, valor]) => [chave.replace('b602_', codigo === 'B-601' ? 'b601_' : 'b602_'), valor])),
      avisos: [{ codigo: 'CAMPOS_B601_PARA_REVISAO', mensagem: 'Peça 3: confira incinerado.' }],
    } });
    render(<MemoryRouter><REPsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }));
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }));
    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Preencher formulário' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('combobox', { name: /template/i })).toHaveTextContent(`Laudo Padrão ${codigo}`));
    expect(obterUfSelecionada()).toHaveTextContent('PR');
    expect(screen.queryByText('Peça 3: confira incinerado.') !== null).toBe(codigo !== 'B-601');
    expect(criarRep).not.toHaveBeenCalled();
  });

  it('seleciona o template integrado I-801 após importar', async () => {
    vi.mocked(window.ipcAPI.tipoExame.findAll).mockResolvedValue({ success: true, error: '', data: [
      { id: 'tipo-i801', codigo: 'I-801', nome: 'Numerações identificadoras' },
    ] });
    vi.mocked(window.ipcAPI.template.findByTipoExame).mockResolvedValue({ success: true, error: '', data: [
      { id: 'template-outro', nome: 'Outro modelo' },
      { id: 'template-i801', nome: 'Laudo Padrão I-801', chave_integrada: 'laudo-padrao-i801' },
    ] });
    identificarRep.mockResolvedValue({ success: true, data: {
      consultaId: '11111111-1111-4111-8111-111111111111', identificacao: identificarNaturezaExame('I801 - EXAME NAS NUMERAÇÕES IDENTIFICADORAS'),
      tiposLocais: [{ id: 'tipo-i801', codigo: 'I-801', nome: 'Numerações identificadoras' }], avisos: [],
    } });
    consultarRep.mockResolvedValue({ success: true, data: {
      ...resultadoConsulta, codigoExame: 'I-801',
      camposGerais: Object.fromEntries(Object.entries(resultadoConsulta.camposGerais)
        .map(([chave, valor]) => [chave.replace('b602_', 'i801_'), valor])),
    } });

    render(<MemoryRouter><REPsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }));
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }));
    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Preencher formulário' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('combobox', { name: /template/i })).toHaveTextContent('Laudo Padrão I-801'));
    expect(criarRep).not.toHaveBeenCalled();
  });

  it('preserva a UF informada pelo GDL durante a importação', async () => {
    consultarRep.mockResolvedValue({ success: true, data: {
      ...resultadoConsulta,
      camposGerais: { ...resultadoConsulta.camposGerais, b602_local_uf: 'SC' },
    } });

    render(<MemoryRouter><REPsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }));
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }));
    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }));
    await clicarAplicacaoGdl();

    await waitFor(() => expect(obterUfSelecionada()).toHaveTextContent('SC'));
  });

  it('preenche o mesmo formulário, importa as peças e não salva automaticamente', async () => {
    render(
      <MemoryRouter>
        <REPsPage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }))
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }))

    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }))
    expect(await screen.findAllByText('109026-2026')).not.toHaveLength(0)
    expect(screen.getByText('3216-2026/JO')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Preencher PESSOA TESTE automaticamente' })).toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: 'Preencher formulário' }))

    await waitFor(() => expect(screen.getByDisplayValue('109.026-2026')).toBeInTheDocument())
    expect(screen.getByDisplayValue('3216-2026/JO')).toBeInTheDocument()
    expect(screen.getByLabelText('Quesito Aberto')).toHaveValue('Quesito aberto importado do GDL')
    expect(screen.getByRole('combobox', { name: /tipo de exame/i })).toHaveTextContent('B-602 - Balística')
    expect(await screen.findByText('CARABINA(S)')).toBeInTheDocument()
    expect(screen.getByText('Importada do GDL')).toBeInTheDocument()
    expect(screen.getByText(/CARABINA INTEGRADA/)).toBeInTheDocument()
    expect(toastInfo).toHaveBeenCalledWith(
      'O campo Funcionamento foi definido automaticamente como "NÃO TESTADO" para as peças importadas nas quais essa informação não foi retornada pelo GDL.',
      { duration: 12000 },
    )
    expect(identificarRep).toHaveBeenCalledWith('109026', '2026', undefined)
    expect(criarRep).not.toHaveBeenCalled()
  }, 20_000)

  it('vincula B602 sem hífen ao formulário específico sem alterar o cadastro', async () => {
    const tipoLocal = { id: 'tipo-b602', codigo: 'B602', nome: 'Balística' };
    vi.mocked(window.ipcAPI.tipoExame.findAll).mockResolvedValueOnce({ success: true, error: '', data: [tipoLocal] });
    render(<MemoryRouter><REPsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }));
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }));
    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Preencher formulário' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('CARABINA(S)')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /tipo de exame/i })).toHaveTextContent('B-602 - Balística');
    expect(tipoLocal.codigo).toBe('B602');
    expect(criarRep).not.toHaveBeenCalled();
  });

  it('encaminha a REP selecionada ao fluxo de importação já existente', async () => {
    render(<MemoryRouter><REPsPage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: 'Listar REPs' }))
    expect(await screen.findByText('REP 109.026/2026')).toBeInTheDocument()
    expect(screen.getByText('Designação: 19/07/2026 14:30')).toBeInTheDocument()
    expect(screen.getByText('5 fotos')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /REP 109.026\/2026/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Importar selecionada' }))

    expect(await screen.findByLabelText('Nº da REP')).toHaveValue('109.026')
    expect(consultarRep).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }))
    await waitFor(() => expect(identificarRep).toHaveBeenCalledWith('109026', '2026', 'B-602 - EXAME BALÍSTICO'))
    expect(criarRep).not.toHaveBeenCalled()
  }, 20_000)

  it('abre o importador para a REP escolhida no dashboard', async () => {
    render(<MemoryRouter initialEntries={[{ pathname: '/reps', state: { importarGdl: { numero: '109026', ano: '2026' } } }]}><REPsPage /></MemoryRouter>)
    expect(await screen.findByLabelText('Nº da REP')).toHaveValue('109.026')
    expect(consultarRep).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }))
    await waitFor(() => expect(identificarRep).toHaveBeenCalledWith('109026', '2026', undefined))
  }, 20_000)

  it('preserva o quesito local ao mesclar uma consulta GDL', async () => {
    render(<MemoryRouter><REPsPage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }))
    fireEvent.change(screen.getByLabelText('Quesito Aberto'), { target: { value: 'Quesito editado localmente.' } })
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }))
    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }))
    await clicarAplicacaoGdl()

    expect(screen.getByLabelText('Quesito Aberto')).toHaveValue('Quesito editado localmente.')
  })

  it('substitui o quesito local quando o usuário escolhe substituir', async () => {
    render(<MemoryRouter><REPsPage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: 'Nova REP' }))
    fireEvent.change(screen.getByLabelText('Quesito Aberto'), { target: { value: 'Quesito editado localmente.' } })
    fireEvent.click(screen.getByRole('button', { name: 'GDL' }))
    fireEvent.change(await screen.findByLabelText('Nº da REP'), { target: { value: '109026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar tipo e revisar dados' }))
    fireEvent.click((await screen.findAllByRole('radio'))[1])
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar ao Formulário' }))

    expect(screen.getByLabelText('Quesito Aberto')).toHaveValue('Quesito aberto importado do GDL')
  })
})
