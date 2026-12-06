import { RESOLVEDORES_NATUREZA } from './naturezas.js';
import { montarBlocoPerito } from './perito.js';
import { segmentarReferencias } from './referencia.js';
import { criarConsultaPlaceholder, obterDefinicao, personalizadoIgnorado } from './registro.js';
import type {
  ContextoPlaceholders, FormatoPlaceholder, MapaPlaceholdersResolvidos, ValorPlaceholderResolvido,
} from './tipos.js';
import { formatarData, HTML_CAMPO_PENDENTE, isRecord, valorComoHtml } from './valores.js';

function formatarDataExtenso(iso: string | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    const dia = data.toLocaleDateString('pt-BR', { day: 'numeric' });
    const mes = data.toLocaleDateString('pt-BR', { month: 'long' });
    const ano = data.toLocaleDateString('pt-BR', { year: 'numeric' });
    return `${dia} dias do mês de ${mes} de ${ano}`;
  } catch {
    return iso;
  }
}

function formatarDataHora(iso: string | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    return data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function extrairDataExecucaoLaudo(camposEspecificos: string | undefined): string | undefined {
  if (!camposEspecificos) return undefined;

  try {
    const conteudo: unknown = JSON.parse(camposEspecificos);
    if (!isRecord(conteudo) || !isRecord(conteudo.integracaoGdl)) return undefined;
    const data = conteudo.integracaoGdl.dataExecucaoLaudo;
    return typeof data === 'string' && data.trim() ? data : undefined;
  } catch {
    return undefined;
  }
}

function extrairDadoSolicitacaoGdl(especificos: unknown, campo: 'orgao' | 'autoridade'): string {
  if (!isRecord(especificos) || !isRecord(especificos.integracaoGdl)) return '';
  const dados = especificos.integracaoGdl.dadosSolicitacao;
  if (!isRecord(dados)) return '';
  const valor = dados[campo];
  return typeof valor === 'string' ? valor.trim() : '';
}

/** Valores crus por chave: núcleo (REP, solicitante, perito, datas) e naturezas. */
export function montarValores(ctx: ContextoPlaceholders): Record<string, string> {
  const repData = ctx.repData;
  const dataExtensoRecebimentoRep = extrairDataExecucaoLaudo(repData.campos_especificos)
    || repData.data_requisicao;

  const mapping: Record<string, string> = {
    ...Object.fromEntries((ctx.placeholdersPersonalizados || [])
      .filter(placeholder => placeholder.chave.trim() && !personalizadoIgnorado(placeholder.chave, placeholder.valor || ''))
      .map(placeholder => [placeholder.chave, placeholder.valor || ''])),
    'solicitante_nome': ctx.solicitanteNome || '',
    'tipo_exame_nome': ctx.tipoExameNome || '',
    'tipo_exame_codigo': ctx.tipoExameCodigo || '',

    'numero_rep': repData.numero || '',
    'prazo_rep': repData.prazo || '',
    'data_recebimento_rep': formatarData(repData.data_requisicao),
    'tipo_solicitacao_rep': repData.tipo_solicitacao || '',
    'numero_solicitacao_rep': repData.numero_documento || '',
    'data_solicitacao_rep': formatarData(repData.data_documento),
    'data_acionamento_local': formatarDataHora(repData.data_acionamento),
    'data_chegada_local': formatarDataHora(repData.data_chegada),
    'data_saida_local': formatarDataHora(repData.data_saida),
    'observacoes_rep': repData.observacoes || '',
    'autoridade_solicitante_rep': repData.autoridade_solicitante || '',
    'local_fato': repData.local_fato || '',
    'latitude': repData.latitude || '',
    'longitude': repData.longitude || '',

    ...montarBlocoPerito(ctx.perito),

    'data_atual': new Date().toLocaleDateString('pt-BR'),
    'data_extenso_recebimento_rep': formatarDataExtenso(dataExtensoRecebimentoRep),
  };

  let orgaoGdl = '';
  const nomeSolicitante = (informadoNoExame?: unknown): string => (
    ctx.solicitanteNome || (typeof informadoNoExame === 'string' ? informadoNoExame.trim() : '') || orgaoGdl
  );

  if (repData.campos_especificos) {
    try {
      const especificos = JSON.parse(repData.campos_especificos) as Record<string, unknown>;
      orgaoGdl = extrairDadoSolicitacaoGdl(especificos, 'orgao');
      mapping.autoridade_solicitante_rep ||= extrairDadoSolicitacaoGdl(especificos, 'autoridade');
      const numeracao = isRecord(especificos) && isRecord(especificos.numeracao)
        ? especificos.numeracao
        : undefined;
      if (numeracao) {
        const textoNumeracao = (chave: string): string => (
          typeof numeracao[chave] === 'string' ? numeracao[chave] : ''
        );
        mapping.veiculo = textoNumeracao('veiculo');
        mapping.placa = textoNumeracao('placa');
        mapping.fabricacao_modelo = textoNumeracao('fabricacao_modelo') || textoNumeracao('fabricacao');
        mapping.cor = textoNumeracao('cor');
        mapping.conservacao = textoNumeracao('conservacao');
        mapping.chassi = textoNumeracao('chassi');
        mapping.chassi_revelado = textoNumeracao('chassi_revelado');
        mapping.motor = textoNumeracao('motor');
        mapping.motor_revelado = textoNumeracao('motor_revelado');
      }

      for (const natureza of RESOLVEDORES_NATUREZA) natureza.resolver({ contexto: ctx, especificos, valores: mapping, nomeSolicitante });
    } catch { /* mantém mapping atual */ }
  }

  if (!mapping.solicitante_nome) mapping.solicitante_nome = nomeSolicitante();
  return mapping;
}

export function lerValoresCadastrados(ctx: ContextoPlaceholders): Map<string, string> {
  return new Map((ctx.placeholdersPersonalizados || []).map(item => [item.chave, item.valor || '']));
}

const PROFUNDIDADE_MAXIMA_PERSONALIZADO = 5;

interface ValorExpandido {
  valor: string;
  formato: FormatoPlaceholder;
}

/**
 * O valor de um personalizado é um modelo e pode referenciar outras chaves.
 * Continua texto enquanto nada exigir marcação; ciclo vira campo pendente.
 */
function criarExpansorPersonalizados(mapping: Record<string, string>, cadastrados: Map<string, string>) {
  const consultar = criarConsultaPlaceholder(Object.fromEntries(Object.keys(mapping).map(chave => [chave, chave])));

  const expandir = (chave: string, visitadas: Set<string>): ValorExpandido => {
    const valor = mapping[chave];
    // Só o valor vindo do sistema tem formato declarado; o do cadastro é sempre texto.
    if (cadastrados.get(chave) !== valor) return { valor, formato: obterDefinicao(chave)?.formato ?? 'texto' };

    const proximas = new Set(visitadas).add(chave);
    let formato: FormatoPlaceholder = 'texto';
    const partes = segmentarReferencias(valor).map((segmento): ValorExpandido => {
      if (segmento.tipo === 'texto') return { valor: segmento.valor, formato: 'texto' };
      const referida = consultar(segmento.chave);
      if (referida === undefined) return { valor: segmento.original, formato: 'texto' };
      const pendente = proximas.has(referida) || proximas.size > PROFUNDIDADE_MAXIMA_PERSONALIZADO || !mapping[referida].trim();
      const parte: ValorExpandido = pendente ? { valor: HTML_CAMPO_PENDENTE, formato: 'html-inline' } : expandir(referida, proximas);
      if (parte.formato === 'html') formato = 'html';
      else if (parte.formato === 'html-inline' && formato === 'texto') formato = 'html-inline';
      return parte;
    });
    return {
      valor: partes.map(parte => formato === 'texto' ? parte.valor : valorComoHtml(parte)).join(''),
      formato,
    };
  };

  return (chave: string) => expandir(chave, new Set());
}

/** Expande os personalizados e declara formato e preenchimento de cada valor montado. */
export function resolverValores(mapping: Record<string, string>, ctx: ContextoPlaceholders): MapaPlaceholdersResolvidos {
  const expandir = criarExpansorPersonalizados(mapping, lerValoresCadastrados(ctx));
  return Object.fromEntries(Object.keys(mapping).map((chave): [string, ValorPlaceholderResolvido] => {
    const { valor, formato } = expandir(chave);
    const valorNormalizado = valor.trim();
    return [chave, { chave, valor, formato, preenchido: Boolean(valorNormalizado) && valorNormalizado !== '-' }];
  }));
}
