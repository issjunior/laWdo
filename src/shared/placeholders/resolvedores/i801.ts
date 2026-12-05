import { CAMPOS_PERSONALIZADOS_I801 } from '../../catalogos/i801.catalogo.js';
import { promoverCamposConfirmadosI801 } from '../../gdl/i801-campos-adicionais.js';
import type { PecaI801 } from '../../types/i801.types.js';
import { definicoesPorExame } from '../registro.js';
import { buildTabelaPecasI801 } from '../tabelas.js';
import type { EntradaResolvedor, ResolvedorNatureza } from '../tipos.js';
import { formatarData, isRecord } from '../valores.js';

function resolver({ especificos, valores: mapping }: EntradaResolvedor): void {
  const i801 = especificos.i801 as Record<string, unknown> | undefined;
  if (i801) {
    // Sem solicitante local, vale o órgão importado do GDL, como nos exames balísticos.
    const integracaoGdl = isRecord(especificos.integracaoGdl) ? especificos.integracaoGdl : undefined;
    const dadosSolicitacao = isRecord(integracaoGdl?.dadosSolicitacao) ? integracaoGdl.dadosSolicitacao : undefined;
    if (!mapping.solicitante_nome && typeof dadosSolicitacao?.orgao === 'string') {
      mapping.solicitante_nome = dadosSolicitacao.orgao.trim();
    }
    const pecas = Array.isArray(i801.pecas) ? i801.pecas.filter(item => typeof item === 'object' && item !== null) as Array<Record<string, unknown>> : [];
    mapping.i801_tabela_pecas = buildTabelaPecasI801(pecas);
    pecas.forEach((peca, indice) => {
      const item = indice + 1;
      const { comuns, personalizados } = promoverCamposConfirmadosI801({
        ...(peca as unknown as PecaI801),
        tipoCodigo: String(peca.tipoCodigo || ''),
        comuns: (isRecord(peca.comuns) ? peca.comuns : {}) as unknown as PecaI801['comuns'],
        personalizados: (isRecord(peca.personalizados) ? peca.personalizados : {}) as PecaI801['personalizados'],
        extrasGdl: isRecord(peca.extrasGdl) ? peca.extrasGdl : {},
      });
      mapping[`i801_item_${item}_tipo`] = String(peca.tipoPeca || '');
      mapping[`i801_item_${item}_identificacao`] = String(comuns.identificacao || '');
      mapping[`i801_item_${item}_quantidade`] = String(comuns.quantidade || '');
      mapping[`i801_item_${item}_medida`] = String(comuns.unidadeMedida || '');
      mapping[`i801_item_${item}_data_entrada`] = formatarData(String(comuns.dataEntrada || ''));
      for (const campo of Object.keys(CAMPOS_PERSONALIZADOS_I801)) mapping[`i801_item_${item}_${campo}`] = String(personalizados[campo] || '');
      mapping[`i801_item_${item}_incinerado`] = comuns.materialIncinerado === 'S' ? 'Sim' : comuns.materialIncinerado === 'N' ? 'Não' : '';
    });
  }
}

export const RESOLVEDOR_I801: ResolvedorNatureza = { codigo: 'I-801', definicoes: definicoesPorExame('I-801'), resolver };
