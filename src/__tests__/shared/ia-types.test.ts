import { describe, expect, it } from 'vitest';
import {
  aplicarAtualizacaoPainelIa,
  atualizacaoPainelIaValida,
  comandoPainelIaValido,
  configuracaoImagemIaValida,
  deveMascararConteudoIa,
  estadoPainelIaValido,
  interpretarPrivacidadeIa,
  perfilRespostaIaValido,
  qualidadeImagemIaValida,
  progressoConsultaIaValido,
  solicitacaoConsultaIaValida,
  progressoIaValido,
  solicitacaoIaValida,
  type EstadoPainelIa,
} from '../../shared/types/ia.types';

describe('contratos compartilhados de IA', () => {
  it.each([
    ['ausente', null],
    ['indefinida', undefined],
  ])('mantém o conteúdo integral quando a privacidade está %s', (_cenario, valor) => {
    expect(deveMascararConteudoIa(interpretarPrivacidadeIa(valor))).toBe(false);
  });

  it.each([
    ['vazia', ''],
    ['com JSON inválido', '{invalido'],
    ['em formato desconhecido', '{"versao":2}'],
  ])('não assume um padrão quando a privacidade está %s', (_cenario, valor) => {
    expect(() => interpretarPrivacidadeIa(valor)).toThrow('PRIVACIDADE_INVALIDA');
  });

  it('respeita o modo protegido salvo', () => {
    expect(deveMascararConteudoIa(interpretarPrivacidadeIa('{"versao":1,"enviarConteudoIntegral":false}'))).toBe(true);
  });

  it('valida perfil e solicitação textual sem aceitar fronteiras malformadas', () => {
    expect(perfilRespostaIaValido({
      versao: 1,
      tom: 'tecnico_pericial',
      detalhamento: 'equilibrado',
      instrucoesPersonalizadas: '',
    })).toBe(true);
    expect(perfilRespostaIaValido({ versao: 1, tom: 'livre' })).toBe(false);
    expect(qualidadeImagemIaValida('equilibrada')).toBe(true);
    expect(qualidadeImagemIaValida('sem_reducao')).toBe(false);
    expect(configuracaoImagemIaValida({ versao: 1, qualidade: 'economica' })).toBe(true);
    expect(configuracaoImagemIaValida({ versao: 1, qualidade: 'minima' })).toBe(false);

    const solicitacao = {
      operationId: 'operacao-1',
      acao: 'clareza',
      escopo: 'secao',
      fragmentos: [{ id: 'fragmento-1', texto: 'Texto original.' }],
    };
    expect(solicitacaoIaValida(solicitacao)).toBe(true);
    expect(solicitacaoIaValida({ ...solicitacao, contextoResolvido: 'Conteúdo real da seção.' })).toBe(true);
    expect(solicitacaoIaValida({ ...solicitacao, planoId: 'plano-1', retomadaId: 'retomada-1' })).toBe(true);
    expect(solicitacaoIaValida({ ...solicitacao, planoId: '' })).toBe(false);
    expect(solicitacaoIaValida({ ...solicitacao, contextoResolvido: 'x'.repeat(200_001) })).toBe(false);
    expect(solicitacaoIaValida({
      ...solicitacao,
      fragmentos: [...solicitacao.fragmentos, solicitacao.fragmentos[0]],
    })).toBe(false);
  });

  it('valida snapshots, deltas e comandos identificados por mensagem', () => {
    const estado: EstadoPainelIa = {
      revisao: 1,
      titulo: 'Documento completo',
      carregando: false,
      erro: null,
      editorDisponivel: true,
      rotuloFigura: null,
      modoAplicacao: 'substituir',
      progresso: null,
      planoPendente: null,
      retomada: null,
      mensagens: [{ id: 'mensagem-1', role: 'assistant', content: 'Resposta', timestamp: 1 }],
      escopos: [{ id: -1, titulo: 'Documento completo' }],
    };
    expect(estadoPainelIaValido(estado)).toBe(true);
    expect(estadoPainelIaValido({ ...estado, escopoSelecionado: undefined })).toBe(false);
    expect(estadoPainelIaValido({ ...estado, avisoLimite: { mensagem: 'Limite confirmado', tentarNovamenteEm: undefined } })).toBe(true);
    expect(estadoPainelIaValido({ ...estado, mensagens: [{ content: 'Sem identidade' }] })).toBe(false);
    expect(atualizacaoPainelIaValida({ tipo: 'snapshot', estado })).toBe(true);
    expect(atualizacaoPainelIaValida({
      tipo: 'delta',
      revisao: 2,
      alteracoes: { carregando: true },
    })).toBe(true);
    expect(atualizacaoPainelIaValida({
      tipo: 'delta',
      revisao: 2,
      alteracoes: { campoDesconhecido: true },
    })).toBe(false);
    expect(comandoPainelIaValido({ tipo: 'aplicar_resposta', mensagemId: 'mensagem-1' })).toBe(true);
    expect(comandoPainelIaValido({
      tipo: 'navegar_evidencia',
      evidencia: { id: 'secao-0:1', tipo: 'tabela', ordem: 0, secaoId: 'secao-0', secaoTitulo: 'Armas', titulo: 'Tabela', texto: 'Arma A', ancora: 'tabela-armas' },
    })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'navegar_evidencia', evidencia: { id: 'incompleta' } })).toBe(false);
    expect(comandoPainelIaValido({ tipo: 'aplicar_resposta', indiceMensagem: 0 })).toBe(false);
    expect(comandoPainelIaValido({ tipo: 'confirmar_execucao' })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'limpar_conversa' })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'retomar_operacao' })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'repetir_conversa' })).toBe(true);
    for (const falhaConversa of ['Não foi possível salvar', null]) {
      expect(atualizacaoPainelIaValida({ tipo: 'delta', revisao: 2, alteracoes: { falhaConversa } })).toBe(true);
    }
    expect(atualizacaoPainelIaValida({ tipo: 'delta', revisao: 2, alteracoes: { falhaConversa: 1 } })).toBe(false);
    expect(progressoIaValido({
      operationId: 'operacao-1',
      fase: 'processando',
      loteAtual: 1,
      totalLotes: 2,
      tentativa: 1,
      chamadasConcluidas: 0,
    })).toBe(true);
    expect(progressoIaValido({
      operationId: 'operacao-1',
      fase: 'processando',
      loteAtual: 3,
      totalLotes: 2,
      tentativa: 1,
      chamadasConcluidas: 0,
    })).toBe(false);
    expect(progressoConsultaIaValido({ operationId: 'consulta-1', fase: 'consolidando' })).toBe(true);
    expect(progressoConsultaIaValido({ operationId: 'consulta-1', fase: 'processando' })).toBe(false);
    expect(comandoPainelIaValido({ tipo: 'perguntar_documento_completo', pergunta: 'Quantas armas há?' })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'perguntar_documento_completo', pergunta: '' })).toBe(false);

    const aplicado = aplicarAtualizacaoPainelIa(estado, {
      tipo: 'delta',
      revisao: 2,
      alteracoes: { carregando: true },
    });
    expect(aplicado.estado).toEqual({ ...estado, revisao: 2, carregando: true });
    expect(aplicado.requerRessincronizacao).toBe(false);
    expect(aplicarAtualizacaoPainelIa(estado, {
      tipo: 'delta',
      revisao: 3,
      alteracoes: { carregando: true },
    }).requerRessincronizacao).toBe(true);
  });
});

describe('contratos das figuras nas perguntas', () => {
  const figuras = {
    itens: [{ chave: 'oc-1', numero: 1, legenda: 'Vista', imagemId: 'img-1' }],
    incluir: true,
    incluidas: ['oc-1'],
    limite: 3,
    cabemTodas: true,
    motivo: null,
    qualidade: 'economica',
    qualidadeSalva: 'original',
    modeloCompativel: null,
  };
  const delta = (alteracoes: object) => atualizacaoPainelIaValida({ tipo: 'delta', revisao: 2, alteracoes });

  it('leva as figuras e o resultado do envio à janela destacada', () => {
    expect(delta({ figurasPergunta: figuras })).toBe(true);
    expect(delta({ figurasPergunta: null })).toBe(true);
    expect(delta({ figurasPergunta: { ...figuras, motivo: 'outro' } })).toBe(false);
    expect(delta({ figurasPergunta: { ...figuras, itens: [{ chave: 'oc-1' }] } })).toBe(false);

    const mensagem = {
      id: 'm-1', role: 'assistant', content: 'Resposta', timestamp: 1,
      figurasConsulta: { enviadas: [1], fora: [2], qualidade: 'economica' },
      figurasIlegiveis: [3],
      permiteReenvio: true,
    };
    const estado = {
      revisao: 1, titulo: 'Laudo', carregando: false, erro: null, editorDisponivel: true, rotuloFigura: null,
      modoAplicacao: 'inserir', progresso: null, planoPendente: null, retomada: null, mensagens: [mensagem], escopos: [],
      figurasPergunta: figuras,
    };
    expect(estadoPainelIaValido(estado)).toBe(true);
    expect(estadoPainelIaValido({ ...estado, mensagens: [{ ...mensagem, figurasConsulta: { enviadas: ['1'], fora: [] } }] })).toBe(false);
  });

  it('valida os comandos de figuras', () => {
    expect(comandoPainelIaValido({ tipo: 'definir_figuras', incluir: true, chaves: ['oc-1'] })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'definir_figuras', incluir: false })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'definir_figuras', incluir: true, chaves: [1] })).toBe(false);
    expect(comandoPainelIaValido({ tipo: 'definir_qualidade_figuras', manterOriginal: true })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'definir_qualidade_figuras' })).toBe(false);
    expect(comandoPainelIaValido({ tipo: 'reenviar_mensagem', mensagemId: 'm-1', semIlegiveis: true })).toBe(true);
    expect(comandoPainelIaValido({ tipo: 'reenviar_mensagem', mensagemId: 'm-1', semIlegiveis: 'sim' })).toBe(false);
  });

  it('só aceita figura que corresponda a um bloco da própria pergunta', () => {
    const bloco = {
      id: 'figura-1', tipo: 'figura', ordem: 0, secaoId: 'secao-0', secaoTitulo: 'Exames', titulo: 'Figura 1',
      texto: 'Vista', ancora: 'oc-1', imagemId: 'img-1',
    };
    const item = { blocoId: 'figura-1', imagemId: 'img-1' };
    const pedido = (itens: unknown[]) => ({
      operationId: 'c-1', pergunta: 'O que aparece?', escopo: 'secao', fingerprint: 'a'.repeat(64), memoria: [],
      blocos: [bloco], figuras: { laudoId: 'laudo-1', itens },
    });

    expect(solicitacaoConsultaIaValida(pedido([item]))).toBe(true);
    expect(solicitacaoConsultaIaValida(pedido([]))).toBe(true);
    expect(solicitacaoConsultaIaValida(pedido([{ ...item, imagemId: 'img-de-outro-bloco' }]))).toBe(false);
    expect(solicitacaoConsultaIaValida(pedido([{ ...item, blocoId: 'ausente' }]))).toBe(false);
    expect(solicitacaoConsultaIaValida(pedido([item, item]))).toBe(false);
  });
});
