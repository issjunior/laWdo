/**
 * Prepara as imagens que acompanham uma pergunta: confere o vínculo com o laudo, reduz pela mesma
 * transformação da descrição de figura (e pelo mesmo cache) e junta fotos iguais. Ou todas as
 * figuras pedidas ficam prontas, ou nada é enviado.
 */
import type { ModeloIaCatalogo } from '../../shared/catalogos/modelos-ia.catalogo.js';
import { qualidadeEfetivaFiguras } from '../../shared/ia-figuras-consulta.js';
import type { BlocoContextoIa, FiguraConsultaIa, QualidadeImagemIa } from '../../shared/types/ia.types.js';
import {
  listarIdsImagensVinculadasLaudo,
  obterImagemLaudoPorId,
  obterMiniaturasImagensLaudo,
} from './imagem-laudo.service.js';

export const OPCOES_REDUCAO_IMAGEM_IA: Record<Exclude<QualidadeImagemIa, 'original'>, { larguraMaxima: number; qualidadeJpeg: number }> = {
  alta: { larguraMaxima: 1_536, qualidadeJpeg: 88 },
  equilibrada: { larguraMaxima: 768, qualidadeJpeg: 80 },
  economica: { larguraMaxima: 512, qualidadeJpeg: 70 },
  muito_economica: { larguraMaxima: 384, qualidadeJpeg: 60 },
};

// Teto do serviço de miniaturas; não é o limite de imagens do modelo.
const MINIATURAS_POR_PEDIDO = 30;

export class ErroFigurasIlegiveis extends Error {
  constructor(readonly blocos: string[]) {
    super('FIGURA_ILEGIVEL');
  }
}

export interface ImagemConsultaIa {
  dataUri: string;
  /** Ocorrências que mostram a mesma foto, na ordem do laudo. */
  figuras: Array<{ blocoId: string; rotulo: string }>;
}

interface EntradaPreparacao {
  laudoId: string;
  itens: FiguraConsultaIa[];
  blocos: BlocoContextoIa[];
  modelo: ModeloIaCatalogo;
  qualidadeSalva: QualidadeImagemIa;
  manterOriginal: boolean;
  verificarCancelamento: () => void;
}

export async function prepararFigurasConsulta(entrada: EntradaPreparacao): Promise<{ imagens: ImagemConsultaIa[]; qualidade: QualidadeImagemIa }> {
  const { laudoId, itens, modelo, verificarCancelamento } = entrada;
  const ids = [...new Set(itens.map(item => item.imagemId))];
  const qualidade = qualidadeEfetivaFiguras(entrada.qualidadeSalva, ids.length, entrada.manterOriginal);
  if (qualidade !== 'original' && !modelo.mimesImagem.includes('image/jpeg')) throw new Error('MODELO_INCOMPATIVEL');

  const vinculadas = await listarIdsImagensVinculadasLaudo(laudoId, ids);
  const dados = new Map<string, string>();
  const disponiveis = ids.filter(id => vinculadas.has(id));
  if (qualidade === 'original') {
    for (const id of disponiveis) {
      verificarCancelamento();
      let imagem: Awaited<ReturnType<typeof obterImagemLaudoPorId>>;
      try {
        imagem = await obterImagemLaudoPorId(laudoId, id);
      } catch {
        continue;
      }
      if (!modelo.mimesImagem.includes(imagem.mimeType)) throw new Error('FORMATO_IMAGEM_NAO_SUPORTADO');
      if (imagem.tamanho > modelo.limiteBytesImagem) throw new Error('IMAGEM_MUITO_GRANDE');
      dados.set(id, imagem.dataUri);
    }
  } else {
    for (let inicio = 0; inicio < disponiveis.length; inicio += MINIATURAS_POR_PEDIDO) {
      verificarCancelamento();
      const lote = await obterMiniaturasImagensLaudo(laudoId, disponiveis.slice(inicio, inicio + MINIATURAS_POR_PEDIDO), OPCOES_REDUCAO_IMAGEM_IA[qualidade]);
      lote.forEach(miniatura => dados.set(miniatura.id, miniatura.thumbnailDataUri));
    }
  }
  verificarCancelamento();

  const ilegiveis = itens.filter(item => !dados.has(item.imagemId)).map(item => item.blocoId);
  if (ilegiveis.length) throw new ErroFigurasIlegiveis(ilegiveis);

  const rotulos = new Map(entrada.blocos.map(bloco => [bloco.id, bloco.titulo]));
  // Agrupa pelo conteúdo: a mesma foto registrada duas vezes também sai uma só vez.
  const porConteudo = new Map<string, ImagemConsultaIa>();
  for (const item of itens) {
    const dataUri = dados.get(item.imagemId)!;
    const imagem = porConteudo.get(dataUri) ?? { dataUri, figuras: [] };
    imagem.figuras.push({ blocoId: item.blocoId, rotulo: rotulos.get(item.blocoId) ?? item.blocoId });
    porConteudo.set(dataUri, imagem);
  }
  if (porConteudo.size > modelo.limiteImagensPorRequisicao) throw new Error('REQUISICAO_GRANDE');
  return { imagens: [...porConteudo.values()], qualidade };
}
