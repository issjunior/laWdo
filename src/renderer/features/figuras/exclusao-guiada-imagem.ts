interface OcorrenciaImagemEmUso {
  indice: number;
  ocorrenciaId?: string;
}

interface ResultadoSalvamentoRemocao {
  persistido: boolean;
  semPendencias: boolean;
}

interface ExclusaoGuiadaImagemDependencias {
  obterOcorrencias: () => OcorrenciaImagemEmUso[];
  removerOcorrencia: (ocorrencia: OcorrenciaImagemEmUso) => Promise<boolean>;
  salvar: () => Promise<ResultadoSalvamentoRemocao>;
  restaurarCheckpoint: () => void;
}

export async function executarExclusaoGuiadaImagem({
  obterOcorrencias,
  removerOcorrencia,
  salvar,
  restaurarCheckpoint,
}: ExclusaoGuiadaImagemDependencias): Promise<{ preservarNoPainel: true; salvoSemPendencias: boolean }> {
  let persistido = false;
  try {
    while (true) {
      const ocorrencias = obterOcorrencias();
      const ocorrencia = ocorrencias[0];
      if (!ocorrencia) break;
      if (!await removerOcorrencia(ocorrencia)) {
        throw new Error('Uma das ocorrências da imagem não está mais disponível no documento.');
      }
      if (obterOcorrencias().length >= ocorrencias.length) {
        throw new Error('Não foi possível confirmar a remoção da imagem no documento.');
      }
    }

    const resultadoSalvamento = await salvar();
    persistido = resultadoSalvamento.persistido;
    if (!persistido) throw new Error('Não foi possível salvar a remoção. O conteúdo anterior foi restaurado.');
    return { preservarNoPainel: true, salvoSemPendencias: resultadoSalvamento.semPendencias };
  } catch (erro) {
    if (!persistido) restaurarCheckpoint();
    throw erro;
  }
}
