import { Button } from '@/components/ui/button'
import { AlertaAndamento } from '@/components/ui/alerta-andamento'
import { FalhaArea } from '@/components/ui/falha-area'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { AssistenteIaPanel } from '@/components/ai/AssistenteIaPanel'
import { PainelIaErrorBoundary } from '@/components/ai/PainelIaErrorBoundary'
import {
  aplicarAtualizacaoPainelIa,
  atualizacaoPainelIaValida,
  type EstadoPainelIa,
} from '@shared/types/ia.types'
import { opcoesModelosIa } from '@shared/catalogos/modelos-ia.catalogo'

export default function PainelIaWindow() {
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('sessionId')
  const [estado, setEstado] = useState<EstadoPainelIa | null>(null)

  useEffect(() => {
    if (!sessionId) return

    const remover = window.ipcAPI.ia.onPainelEstado((atualizacao: unknown) => {
      if (!atualizacaoPainelIaValida(atualizacao)) return

      setEstado((atual) => {
        const resultado = aplicarAtualizacaoPainelIa(atual, atualizacao)
        if (resultado.requerRessincronizacao) {
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'solicitar_ressincronizacao' })
        }
        return resultado.estado
      })
    })

    window.ipcAPI.ia.painelPronto()
    return remover
  }, [sessionId])

  if (!sessionId) {
    return (
      <FalhaArea className="h-screen bg-background" titulo="Sessão do painel inválida"
        acao={<Button type="button" variant="outline" onClick={() => window.close()}>Fechar janela</Button>}>
        Abra o painel novamente pelo editor do laudo.
      </FalhaArea>
    )
  }

  if (!estado) {
    return (
      <main className="flex h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md">
          <AlertaAndamento aoTentarNovamente={() => window.ipcAPI.ia.painelPronto()}>Conectando ao editor...</AlertaAndamento>
        </div>
      </main>
    )
  }

  return (
    <main className="h-screen min-w-0 bg-background">
      <PainelIaErrorBoundary>
      <AssistenteIaPanel
        secaoTitulo={estado.titulo}
        editorId={estado.editorDisponivel ? 'editor-destacado' : ''}
        messages={estado.mensagens}
        rascunho={estado.rascunho}
        onRascunho={(texto) => window.ipcAPI.ia.painelEnviarComando({ tipo: 'atualizar_rascunho', texto })}
        memoriaConsiderada={estado.memoriaConsiderada}
        loading={estado.carregando}
        progresso={estado.progresso}
        progressoConsulta={estado.progressoConsulta}
        retomada={estado.retomada}
        error={estado.erro}
        avisoLimite={estado.avisoLimite}
        modoAplicacao={estado.modoAplicacao}
        rotuloFigura={estado.rotuloFigura}
        onRemoverFigura={() => window.ipcAPI.ia.painelEnviarComando({ tipo: 'remover_figura' })}
        opcoesEscopo={estado.escopos}
        escopoSelecionado={estado.escopoSelecionado}
        modeloSelecionado={estado.modeloSelecionado}
        opcoesModelo={estado.provedoresIa?.flatMap(opcoesModelosIa)}
        onSelecionarModelo={(modelo) => window.ipcAPI.ia.painelEnviarComando({ tipo: 'selecionar_modelo', modelo })}
        onSelecionarEscopo={(indice) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'selecionar_escopo', indice })
        }
        onPerguntarDocumentoCompleto={(pergunta) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'perguntar_documento_completo', pergunta })
        }
        selecao={estado.selecao}
        onExecutarAcao={(acao, complemento) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'executar_acao', acao, ...(complemento ? { complemento } : {}) })
        }
        onDescreverImagens={() =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'descrever_imagem' })
        }
        onInserirDescricao={(mensagemId, destino, texto) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'inserir_descricao', mensagemId, destino, texto })
        }
        onLiberarInsercao={(mensagemId) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'liberar_insercao', mensagemId })
        }
        onSendMessage={(mensagem) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'enviar_pedido_livre', mensagem })
        }
        onReenviarMensagem={(mensagemId, semIlegiveis) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'reenviar_mensagem', mensagemId, ...(semIlegiveis ? { semIlegiveis: true } : {}) })
        }
        figurasPergunta={estado.figurasPergunta}
        onDefinirFiguras={(incluir, chaves) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'definir_figuras', incluir, ...(chaves ? { chaves } : {}) })
        }
        onDefinirQualidadeFiguras={(manterOriginal) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'definir_qualidade_figuras', manterOriginal })
        }
        onNavegarEvidencia={(evidencia) =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'navegar_evidencia', evidencia })
        }
        onLimparConversa={() =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'limpar_conversa' })
        }
        onApplyResponse={(mensagem) =>
          window.ipcAPI.ia.painelEnviarComando({
            tipo: 'aplicar_resposta',
            mensagemId: mensagem.id,
          })
        }
        onCancelarOperacao={() =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'cancelar_operacao' })
        }
        onRetomarOperacao={() =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'retomar_operacao' })
        }
        falhaConversa={estado.falhaConversa}
        onRepetirConversa={() =>
          window.ipcAPI.ia.painelEnviarComando({ tipo: 'repetir_conversa' })
        }
        onReencaixar={() => window.ipcAPI.ia.painelReencaixar()}
      />
      </PainelIaErrorBoundary>
    </main>
  )
}
