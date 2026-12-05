import { limparConteudoInterativo } from './conteudo-interativo-limpeza';
import { projetarB601ParaLaudo } from '@shared/utils/b601-pecas-projecao';
import { CAMPOS_PERSONALIZADOS_I801 } from '@shared/catalogos/i801.catalogo';
import { promoverCamposConfirmadosI801 } from '@shared/gdl/i801-campos-adicionais';
import type { PecaI801 } from '@shared/types/i801.types';
import { CAMPOS_ESPECIFICOS_PLACEHOLDERS } from '@/components/rep/exam-fields/placeholders';
import { buildDadosInvestigacaoTable, buildNumberedTable, buildArmasTabela, buildTabelaPecasI801, MarcacaoTabela } from '@/lib/tabelas-placeholder';
import { projetarB602ParaLaudo } from '@shared/utils/b602-pecas-projecao';
import { lerUsuarioSessao } from '@/lib/usuario-sessao';
import { obterFormasPerito, type FormaTratamentoLaudo } from '@/lib/perito-tratamento';
import { numeroInteiroPorExtenso } from '@/lib/numero-extenso';
import { TEXTOS_ESTOJOS_B602 } from '@shared/catalogos/b602-textos-estojos.catalogo';
import { TEXTOS_CARTUCHOS_B602 } from '@shared/catalogos/b602-textos-cartuchos.catalogo';
import { normalizarCodigoPlaceholders } from '@/lib/utils';
import { normalizarApresentacaoTabelas } from '@/lib/tabelas-apresentacao';
import { ajustarTabelasBalistica } from '@/lib/tabelas-balistica-layout';
import { descreverPlaceholderPendente } from '@/lib/placeholder-pendente';
import { limparInteracaoCamposB601 } from '@/lib/b601-campos-projetil';
import { criarHtmlCampoReservado } from '@shared/utils/campo-reservado';
import { esquemaRepsMesmoCasoGdl, sugerirRepColeta } from '@shared/gdl/reps-mesmo-caso';
import { limparInteracaoColetaB601 } from '@/lib/b601-coleta';
import { aplicarMapaNoDocumento, valorComoHtml, HTML_CAMPO_PENDENTE } from '@/lib/placeholders/aplicacao';
import { escaparHtml } from '@shared/placeholders/escape';
import { obterDefinicao } from '@shared/placeholders/registro';
import { criarConsultaPorChave, segmentarReferencias, substituirReferencias } from '@shared/placeholders/referencia';
import type { FormatoPlaceholder, MapaPlaceholdersResolvidos, ValorPlaceholderResolvido } from '@shared/placeholders/tipos';

export type { MapaPlaceholdersResolvidos, ValorPlaceholderResolvido } from '@shared/placeholders/tipos';

function numToLetra(n: number): string {
  if (n < 26) return String.fromCharCode(65 + n);
  return numToLetra(Math.floor(n / 26) - 1) + String.fromCharCode(65 + (n % 26));
}

function formatarData(iso: string | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    return data.toLocaleDateString('pt-BR');
  } catch {
    return iso;
  }
}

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

interface RepExportacaoData {
  numero?: string;
  data_requisicao?: string;
  prazo?: string;
  tipo_solicitacao?: string;
  numero_documento?: string;
  data_documento?: string;
  data_acionamento?: string;
  data_chegada?: string;
  data_saida?: string;
  observacoes?: string;
  local_fato?: string;
  autoridade_solicitante?: string;
  latitude?: string;
  longitude?: string;
  campos_especificos?: string;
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

interface PeritoSessaoData {
  nome?: string;
  cargo?: string;
  especialidade?: string;
  lotacao?: string;
  matricula?: string;
  forma_tratamento?: FormaTratamentoLaudo;
}

function isRecord(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function lerPeritoSessao(): PeritoSessaoData | null {
  const parsed = lerUsuarioSessao();
  if (!parsed) return null;
  return {
    nome: typeof parsed.nome === 'string' ? parsed.nome : undefined,
    cargo: typeof parsed.cargo === 'string' ? parsed.cargo : undefined,
    especialidade: typeof parsed.especialidade === 'string' ? parsed.especialidade : undefined,
    lotacao: typeof parsed.lotacao === 'string' ? parsed.lotacao : undefined,
    matricula: typeof parsed.matricula === 'string' ? parsed.matricula : undefined,
    forma_tratamento: parsed.forma_tratamento,
  };
}

export interface ExportacaoContext {
  larguraUtilTabelasCm?: number;
  ambienteGdl?: 'producao' | 'homologacao' | null;
  repData: RepExportacaoData;
  solicitanteNome?: string;
  tipoExameNome?: string;
  tipoExameCodigo?: string;
  placeholdersPersonalizados?: Array<{ chave: string; valor: string }>;
}

function juntarComE(itens: string[]): string {
  if (itens.length <= 1) return itens[0] || '';
  if (itens.length === 2) return `${itens[0]} e ${itens[1]}`;
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

function formatarNumeroLacre(valor: unknown, chaveRep?: string): string {
  const lacre = typeof valor === 'string' ? valor.trim() : '';
  return lacre ? escaparHtml(lacre) : criarCampoReservado(chaveRep);
}

function criarResumoLacresSaidaB602(
  armas: Array<Record<string, unknown>>,
  estojos: Array<Record<string, unknown>>,
): string {
  const partes: string[] = [];

  if (armas.length > 0) {
    const lacresArmas = armas.map((arma, indice) => (
      `nº ${formatarNumeroLacre(arma.lacre_saida)}, referente à Arma “${numToLetra(indice)}”`
    ));
    partes.push(`${armas.length === 1 ? 'o lacre' : 'os lacres'} ${juntarComE(lacresArmas)}`);
  }

  if (estojos.length > 0) {
    const lacresEstojos = estojos.map(estojo => `nº ${formatarNumeroLacre(estojo.lacre_saida)}`);
    const referencia = estojos.length === 1
      ? 'referente ao Estojo recebido deflagrado'
      : 'referentes aos Estojos recebidos deflagrados';
    partes.push(`${estojos.length === 1 ? 'o lacre' : 'os lacres'} ${juntarComE(lacresEstojos)}, ${referencia}`);
  }

  return juntarComE(partes);
}

export function buildPlaceholderMapping(ctx: ExportacaoContext): Record<string, string> {
  const repData = ctx.repData;
  const perito = lerPeritoSessao();
  const formasPerito = obterFormasPerito(perito?.cargo, perito?.forma_tratamento);
  const dataExtensoRecebimentoRep = extrairDataExecucaoLaudo(repData.campos_especificos)
    || repData.data_requisicao;

  const mapping: Record<string, string> = {
    ...Object.fromEntries((ctx.placeholdersPersonalizados || [])
      .filter(placeholder => placeholder.chave.trim())
      .map(placeholder => [placeholder.chave, placeholder.valor || ''])),
    'rep_numero': repData.numero || '',
    'rep_data_requisicao': formatarData(repData.data_requisicao),
    'rep_prazo': repData.prazo || '',
    'rep_tipo_solicitacao': repData.tipo_solicitacao || '',
    'rep_numero_documento': repData.numero_documento || '',
    'rep_data_documento': formatarData(repData.data_documento),
    'rep_data_acionamento': formatarDataHora(repData.data_acionamento),
    'rep_data_chegada': formatarDataHora(repData.data_chegada),
    'rep_data_saida': formatarDataHora(repData.data_saida),
    'rep_observacoes': repData.observacoes || '',

    'rep.numero': repData.numero || '',
    'rep.documento': repData.numero_documento || '',
    'rep.local': repData.local_fato || '',
    'rep.data': formatarData(repData.data_requisicao),
    'rep.autoridade': repData.autoridade_solicitante || '',
    'rep.requisicao': repData.numero_documento || '',

    'solicitante_nome': ctx.solicitanteNome || '',
    'tipo_exame_nome': ctx.tipoExameNome || '',
    'tipo_exame_codigo': ctx.tipoExameCodigo || '',

    'NUMERO_REP': repData.numero || '',
    'NUMERO': repData.numero || '',
    'LOCAL_FATO': repData.local_fato || '',
    'AUTORIDADE': repData.autoridade_solicitante || '',

    'numero_rep': repData.numero || '',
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

    'perito.nome': perito?.nome || '',
    'perito.cargo': formasPerito.perito_cargo,
    'perito.especialidade': perito?.especialidade || '',

    'perito_nome': perito?.nome || '',
    ...formasPerito,
    'perito_lotacao': perito?.lotacao || '',
    'perito_matricula': perito?.matricula || '',

    'data_atual': new Date().toLocaleDateString('pt-BR'),
    'data_extenso_recebimento_rep': formatarDataExtenso(dataExtensoRecebimentoRep),
  };

  if (repData.campos_especificos) {
    try {
      const especificos = JSON.parse(repData.campos_especificos);
      for (const placeholder of CAMPOS_ESPECIFICOS_PLACEHOLDERS) {
        if (placeholder.computed) continue; // valor gerado em runtime (ex: letra da arma)
        if (!placeholder.jsonPath) continue;
        const partes = placeholder.jsonPath.split('.');
        let valor: unknown = especificos;
        for (const parte of partes) {
          valor = (valor as Record<string, unknown>)?.[parte];
        }
        if (valor !== undefined && valor !== null && valor !== '') {
          mapping[placeholder.chave] = String(valor);
        }
      }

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

      if (especificos.b601) {
        const { dados, pecas } = projetarB601ParaLaudo(especificos.b601);
        const ausente = (texto: string, chave: string): string => texto.trim() ? escaparHtml(texto) : criarCampoReservado(chave);
        const marcar = (html: string) => new MarcacaoTabela(html);
        mapping.b601_envolvidos = dados.envolvidos.join(', ');
        mapping.b601_data_ocorrencia = dados.data_ocorrencia;
        mapping.b601_local = [dados.local.bairro, dados.local.cidade, dados.local.uf].filter(Boolean).join(' / ');
        mapping.b601_numero_bo = dados.numero_bo;
        mapping.b601_numero_ip = dados.numero_ip;
        const integracaoGdl = isRecord(especificos.integracaoGdl) ? especificos.integracaoGdl : undefined;
        const dadosSolicitacao = isRecord(integracaoGdl?.dadosSolicitacao) ? integracaoGdl.dadosSolicitacao : undefined;
        const orgaoGdl = typeof dadosSolicitacao?.orgao === 'string' ? dadosSolicitacao.orgao.trim() : '';
        mapping.b601_solicitante_nome = ctx.solicitanteNome || dados.solicitante_nome.trim() || orgaoGdl;
        if (!mapping.solicitante_nome) mapping.solicitante_nome = mapping.b601_solicitante_nome;
        const valorInvestigacao = (chave: string) => marcar(ausente(mapping[chave] ?? '', chave));
        mapping.b601_tabela_dados_investigacao = buildDadosInvestigacaoTable({
          envolvidos: [valorInvestigacao('b601_envolvidos')],
          data_ocorrencia: valorInvestigacao('b601_data_ocorrencia'),
          local: { bairro: valorInvestigacao('b601_local'), cidade: '', uf: '' },
          numero_bo: valorInvestigacao('b601_numero_bo'), numero_ip: valorInvestigacao('b601_numero_ip'),
          solicitante_nome: valorInvestigacao('b601_solicitante_nome'),
        }, undefined, typeof dadosSolicitacao?.cidade === 'string' ? dadosSolicitacao.cidade : undefined);
        mapping.b601_tabela_material_enc = dados.semPecas
          ? '<p>REP declarada sem peças para exame.</p>'
          : buildNumberedTable('TABELA 2 – MATERIAL ENCAMINHADO', ['Natureza', 'Qtd', 'Tipo', 'Dito no Ofício', 'Nº do Lacre'],
            pecas.map(peca => {
              const prefixo = `b601_peca_${peca.indice}_`;
              const quantidade = escaparHtml(peca.campos.quantidade) + ' ' + ausente(peca.campos.medida, prefixo + 'medida');
              return [ausente(peca.campos.natureza, prefixo + 'natureza'), quantidade,
                ausente(peca.campos.tipo, prefixo + 'tipo'), ausente(peca.campos.identificacao, prefixo + 'identificacao'),
                ausente(peca.campos.lacre_entrada, prefixo + 'lacre_entrada')].map(marcar);
            }));
        const referencias = esquemaRepsMesmoCasoGdl.safeParse(integracaoGdl?.repsMesmoCaso);
        const identificacaoColeta = String(repData.numero || '').match(/^([\d.\s]+)\s*[-/]\s*(\d{4})$/);
        const snapshot = referencias.success && (ctx.ambienteGdl === undefined || referencias.data.ambiente === ctx.ambienteGdl) && identificacaoColeta
          && referencias.data.numeroRep === identificacaoColeta[1].replace(/\D/g, '')
          && referencias.data.anoRep === identificacaoColeta[2]
          ? referencias.data : undefined;
        mapping.b601_tabela_material_coleta = dados.semPecas ? '<p>REP declarada sem peças para exame.</p>'
          : `<div data-b601-coleta="true"${snapshot ? ` data-b601-referencias="${escaparHtml(JSON.stringify(snapshot))}"` : ''}>`
            + buildNumberedTable('TABELA 2 – MATERIAL ENCAMINHADO A EXAME', ['Tipo', 'Qtde', 'Origem', 'Nº Exame Coleta', 'Lacre'],
              pecas.map(peca => {
                const origem = peca.campos.origem_coleta || '';
                const sugestao = sugerirRepColeta(origem, snapshot);
                return [`<span data-b601-campo-coleta="tipo">${ausente(peca.campos.tipo, `b601_peca_${peca.indice}_tipo`)}</span>`,
                  `<span data-b601-campo-coleta="quantidade" data-b601-unidade="${escaparHtml(peca.campos.medida)}" data-b601-quantidade-original="${escaparHtml(`${peca.campos.quantidade} ${peca.campos.medida}`)}">${escaparHtml(`${peca.campos.quantidade} ${peca.campos.medida}`)}</span>`,
                  `<span data-b601-campo-coleta="origem">${origem ? escaparHtml(origem) : criarCampoReservado()}</span>`,
                  `<span data-b601-exame-coleta="true" data-b601-peca-id="${escaparHtml(peca.idLocal)}" data-b601-origem="${escaparHtml(origem)}">${sugestao ? escaparHtml(sugestao) : criarCampoReservado()}</span>`,
                  ausente(peca.campos.lacre_entrada, `b601_peca_${peca.indice}_lacre_entrada`)].map(marcar);
              })) + '</div>';
        for (const peca of pecas) {
          for (const [campo, valor] of Object.entries(peca.campos)) mapping['b601_peca_' + peca.indice + '_' + campo] = valor;
        }
        const lacresSaidaB601 = pecas.map(peca => `nº ${formatarNumeroLacre(peca.campos.lacre_saida, `b601_peca_${peca.indice}_lacre_saida`)}, referente ao Item ${peca.indice}`);
        mapping.b601_resumo_lacres_saida = lacresSaidaB601.length
          ? `${lacresSaidaB601.length === 1 ? 'o lacre' : 'os lacres'} ${juntarComE(lacresSaidaB601)}` : '';
      }

      // Fallback: se local for string (formato antigo), extrair sub-campos
      const b602Fallback = especificos.b602 as Record<string, unknown> | undefined;
      if (b602Fallback && typeof b602Fallback.local === 'string') {
        const partesLocal = (b602Fallback.local as string).split('/').map(s => s.trim()).filter(Boolean);
        if (partesLocal.length >= 3 && !mapping['b602_local_bairro']) mapping['b602_local_bairro'] = partesLocal[0];
        if (partesLocal.length >= 2 && !mapping['b602_local_cidade']) mapping['b602_local_cidade'] = partesLocal[partesLocal.length >= 3 ? 1 : 0];
        if (partesLocal.length >= 2 && !mapping['b602_local_uf']) mapping['b602_local_uf'] = partesLocal[partesLocal.length - 1];
      }

      if (!mapping['b602_solicitante_nome']) {
        mapping['b602_solicitante_nome'] = ctx.solicitanteNome || '';
      }

      const b602 = especificos.b602 as Record<string, unknown> | undefined;
      if (b602) {
        const projecaoB602 = projetarB602ParaLaudo(b602);
        const integracaoGdl = isRecord(especificos.integracaoGdl) ? especificos.integracaoGdl : undefined;
        const dadosSolicitacao = isRecord(integracaoGdl?.dadosSolicitacao)
          ? integracaoGdl.dadosSolicitacao
          : undefined;
        const solicitanteB602 = String(b602.solicitante_nome || '').trim();
        const orgaoGdl = String(dadosSolicitacao?.orgao || '').trim();
        const autoridadeGdl = String(dadosSolicitacao?.autoridade || '').trim();
        if (!mapping['solicitante_nome']) {
          mapping['solicitante_nome'] = solicitanteB602 || orgaoGdl;
        }
        if (!mapping['autoridade_solicitante_rep'] && autoridadeGdl) {
          mapping['autoridade_solicitante_rep'] = autoridadeGdl;
        }
        const envolvidos = b602.envolvidos as string[] | undefined;
        if (envolvidos && envolvidos.length > 0) {
          mapping['b602_envolvidos'] = envolvidos.filter(Boolean).join(', ');
        }
        mapping['b602_data_ocorrencia'] = String(b602.data_ocorrencia || '');
        const localVal = b602.local;
        if (localVal && typeof localVal === 'object') {
          const loc = localVal as Record<string, string>;
          mapping['b602_local'] = [loc.bairro, loc.cidade, loc.uf].filter(Boolean).join(' / ');
        } else {
          mapping['b602_local'] = String(localVal || '');
        }
        mapping['b602_numero_bo'] = String(b602.numero_bo || '');
        mapping['b602_numero_ip'] = String(b602.numero_ip || '');
        mapping['b602_solicitante_nome'] = String(b602.solicitante_nome || '');

        mapping['b602_tabela_dados_investigacao'] = buildDadosInvestigacaoTable(b602, ctx.solicitanteNome,
          typeof dadosSolicitacao?.cidade === 'string' ? dadosSolicitacao.cidade : undefined);

        const material = projecaoB602.materialEncaminhado as Record<string, string>[];
        if (material && material.length > 0) {
          mapping['b602_tabela_material_enc'] = buildNumberedTable(
            'TABELA 2 – MATERIAL ENCAMINHADO',
            ['Natureza', 'Qtd', 'Tipo', 'Dito no Ofício', 'Nº do Lacre'],
            material.map(m => [m.natureza || '', m.quantidade || '', m.tipo || '', m.dito_oficio || '', m.numero_lacre || ''])
          );
        }

        const cartuchos = projecaoB602.cartuchos;
        if (cartuchos && cartuchos.length > 0) {
          mapping['b602_tabela_cartuchos'] = buildNumberedTable(
            'TABELA 3 – CARTUCHOS',
            ['Qtd', 'Calibre', 'Marca', 'Origem', 'Espoleta', 'Estojo', 'Projétil', 'Observação'],
            cartuchos.map(c => [
              String(c.quantidade || ''),
              String(c.calibre || ''),
              String(c.marca || ''),
              String(c.origem || ''),
              String(c.espoleta || ''),
              String(c.estojo || ''),
              String(c.projetil || ''),
              Array.isArray(c.observacao) ? (c.observacao as string[]).join(', ') : String(c.observacao || ''),
            ])
          );
        }

        const estojos = projecaoB602.estojos;
        if (estojos && estojos.length > 0) {
          mapping['b602_tabela_estojos'] = buildNumberedTable(
            'TABELA 4 – ESTOJOS',
            ['Qtd', 'Calibre', 'Marca', 'Origem', 'Espoleta', 'Estojo', 'Observação'],
            estojos.map(e => [
              String(e.quantidade || ''),
              String(e.calibre || ''),
              String(e.marca || ''),
              String(e.origem || ''),
              String(e.espoleta || ''),
              String(e.estojo || ''),
              Array.isArray(e.observacao) ? (e.observacao as string[]).join(', ') : String(e.observacao || ''),
            ])
          );
        }

        // Tabela de armas
        mapping['b602_tabela_armas'] = buildArmasTabela(b602);

        // Totais
        const materialEnc = projecaoB602.materialEncaminhado;
        if (materialEnc) {
          mapping['b602_total_material_enc'] = String(
            materialEnc.reduce((sum, item) => sum + (parseInt(String(item.quantidade || '0')) || 0), 0)
          );
        }
        if (cartuchos) {
          mapping['b602_total_cartuchos'] = String(
            cartuchos.reduce((sum, item) => sum + (parseInt(String(item.quantidade || '0')) || 0), 0)
          );
          mapping['b602_total_cartuchos_extenso'] = numeroInteiroPorExtenso(Number(mapping['b602_total_cartuchos']));
          mapping['b602_cartuchos_descricao'] = Number(mapping['b602_total_cartuchos']) === 1
            ? TEXTOS_CARTUCHOS_B602.singular
            : TEXTOS_CARTUCHOS_B602.plural;
        }
        if (estojos) {
          mapping['b602_total_estojos'] = String(
            estojos.reduce((sum, item) => sum + (parseInt(String(item.quantidade || '0')) || 0), 0)
          );
          mapping['b602_total_estojos_extenso'] = numeroInteiroPorExtenso(Number(mapping['b602_total_estojos']));
          const textosEstojos = Number(mapping['b602_total_estojos']) === 1 ? TEXTOS_ESTOJOS_B602.singular : TEXTOS_ESTOJOS_B602.plural;
          mapping['b602_estojos_descricao'] = textosEstojos.descricao;
          mapping['b602_estojos_conclusao'] = textosEstojos.conclusao;
        }
        const armas = projecaoB602.armas as Record<string, string>[];
        if (armas) {
          mapping['b602_total_armas'] = String(
            armas.reduce((sum, item) => sum + (parseInt(String(item.quantidade || '0')) || 0), 0)
          );

          // --- Placeholders individuais de armas ---
          armas.forEach((arma, i) => {
            const idx = i + 1;
            mapping[`b602_arma_${idx}_letra`] = numToLetra(i);
            mapping[`b602_arma_${idx}_tipo`] = arma.tipo || '';
            mapping[`b602_arma_${idx}_marca`] = arma.marca || '';
            mapping[`b602_arma_${idx}_modelo`] = arma.modelo || '';
            mapping[`b602_arma_${idx}_calibre`] = arma.calibre || '';
            mapping[`b602_arma_${idx}_numeracao_serie`] = arma.numeracao_serie || '';
            mapping[`b602_arma_${idx}_numeracao_cano`] = arma.numeracao_cano || '';
            mapping[`b602_arma_${idx}_capacidade_carregador`] = arma.capacidade_carregador || '';
            mapping[`b602_arma_${idx}_comprimento_cano`] = arma.comprimento_cano || '';
            mapping[`b602_arma_${idx}_acabamento`] = arma.acabamento || '';
            mapping[`b602_arma_${idx}_funcionamento`] = arma.funcionamento || '';
            mapping[`b602_arma_${idx}_estado_conservacao`] = arma.estado_conservacao || '';
            mapping[`b602_arma_${idx}_quantidade`] = arma.quantidade || '';
            mapping[`b602_arma_${idx}_dito_oficio`] = arma.dito_oficio || '';
            mapping[`b602_arma_${idx}_numero_lacre`] = arma.numero_lacre || '';
            mapping[`b602_arma_${idx}_func_toggle`] = String(arma.func_toggle || 'off');
            mapping[`b602_arma_${idx}_coleta_toggle`] = String(arma.coleta_toggle || 'off');
          });
        }

        const resumoLacresSaida = criarResumoLacresSaidaB602(armas, estojos);
        if (resumoLacresSaida) {
          mapping['b602_resumo_lacres_saida'] = resumoLacresSaida;
        }
      }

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
    } catch { /* mantém mapping atual */ }
  }

  const documentoTabelas = new DOMParser().parseFromString('', 'text/html');
  const cadastrados = lerValoresCadastrados(ctx);
  for (const chave of Object.keys(mapping)) {
    if (!/^b60[12]_tabela_/.test(chave) || cadastrados.get(chave) === mapping[chave]) continue;
    documentoTabelas.body.innerHTML = mapping[chave];
    ajustarTabelasBalistica(documentoTabelas.body, ctx.larguraUtilTabelasCm, true);
    mapping[chave] = documentoTabelas.body.innerHTML;
  }
  return mapping;
}

function lerValoresCadastrados(ctx: ExportacaoContext): Map<string, string> {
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
  const consultar = criarConsultaPorChave(Object.fromEntries(Object.keys(mapping).map(chave => [chave, chave])));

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

export function construirMapaPlaceholdersResolvidos(ctx: ExportacaoContext): MapaPlaceholdersResolvidos {
  const mapping = buildPlaceholderMapping(ctx);
  const expandir = criarExpansorPersonalizados(mapping, lerValoresCadastrados(ctx));
  return Object.fromEntries(Object.keys(mapping).map((chave): [string, ValorPlaceholderResolvido] => {
    const { valor, formato } = expandir(chave);
    const valorNormalizado = valor.trim();
    return [chave, { chave, valor, formato, preenchido: Boolean(valorNormalizado) && valorNormalizado !== '-' }];
  }));
}

function criarCampoReservado(chaveRep?: string): string {
  if (chaveRep) {
    return criarHtmlCampoReservado(descreverPlaceholderPendente(chaveRep, [], {}), chaveRep);
  }
  return HTML_CAMPO_PENDENTE;
}

function paragrafoContemSomentePlaceholder(paragrafo: HTMLParagraphElement, placeholder: Element): boolean {
  return Array.from(paragrafo.childNodes).every(no => (
    no === placeholder || (no.nodeType === 3 && !no.textContent?.trim())
  ));
}

function removerAncorasTabelasPersonalizadas(doc: Document): void {
  doc.querySelectorAll('[data-acao-tabela-placeholder]').forEach(acao => acao.remove());
  doc.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada="true"]').forEach(tabela => {
    const identificador = tabela.getAttribute('data-placeholder-tabela-personalizada-id');
    if (identificador) {
      const ancora = Array.from(doc.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada-id]'))
        .find(elemento => elemento !== tabela && elemento.getAttribute('data-placeholder-tabela-personalizada-id') === identificador);
      if (ancora) {
        const pai = ancora.parentElement;
        if (pai instanceof HTMLParagraphElement && paragrafoContemSomentePlaceholder(pai, ancora)) pai.remove();
        else ancora.remove();
      }
    }
    tabela.removeAttribute('data-placeholder-tabela-personalizada');
    tabela.removeAttribute('data-placeholder-tabela-personalizada-id');
    tabela.classList.remove('placeholder-tabela-personalizada');
    tabela.querySelectorAll<HTMLElement>('[contenteditable]').forEach(celula => celula.removeAttribute('contenteditable'));
  });
}

export function limparIndicadoresCondicionais(html: string): string {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  limparInteracaoCamposB601(documento.body);
  limparInteracaoColetaB601(documento.body);
  documento.querySelectorAll('[data-b601-referencias]').forEach(elemento => elemento.removeAttribute('data-b601-referencias'));
  documento.querySelectorAll('[data-b601-sinab="opcional"]:not(:has([data-b601-sinab-texto]))').forEach(elemento => elemento.remove());
  documento.querySelectorAll('[data-acao-suprimir-bloco="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional]').forEach(elemento => elemento.remove());
  documento.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-bloco]').forEach(bloco => {
    bloco.removeAttribute('data-cond-em-edicao');
    bloco.removeAttribute('contenteditable');
  });

  let result = documento.body.innerHTML.replace(
    /<[^>]+\bdata-acao-suprimir-bloco="true"[^>]*>[\s\S]*?<\/[^>]+>/gi,
    '',
  ).replace(
    /<p[^>]*data-cond-label="true"[^>]*>\[Condicional:\s*([^\]]+)\]<\/p>/gi,
    '<h3>$1</h3>'
  );
  result = result.replace(
    /<div[^>]*\bdata-cond-bloco="[^"]*"[^>]*>/gi,
    (match) => match.replace(/\s*(?:style|data-cond-em-edicao|contenteditable)="[^"]*"/gi, '')
  );
  return result;
}

export function resolverPlaceholdersExportacao(html: string, ctx: ExportacaoContext, fixos?: Record<string, string>): string {
  const mapa = construirMapaPlaceholdersResolvidos(ctx);
  const chaves = Object.keys(mapa);

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    normalizarCodigoPlaceholders(doc.body, chaves);
    if (/^B-?60[12]$/i.test(ctx.tipoExameCodigo || '') || chaves.some(chave => /^b60[12]_tabela_/.test(chave))) {
      doc.querySelectorAll<HTMLTableElement>('table:has([data-placeholder-celula-fixa])').forEach(tabela => {
        if (!tabela.querySelector('figure')) tabela.setAttribute('data-tabela-laudo', 'balistica');
      });
    }
    limparConteudoInterativo(doc.body);
    normalizarApresentacaoTabelas(doc.body);
    doc.querySelectorAll('[data-placeholder-preview="true"], [data-cond-suprimido="true"], [data-acao-suprimir-bloco="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional]').forEach(elemento => elemento.remove());
    doc.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-bloco]').forEach(bloco => {
      bloco.removeAttribute('data-cond-em-edicao');
      bloco.removeAttribute('contenteditable');
    });
    removerAncorasTabelasPersonalizadas(doc);
    doc.querySelectorAll<HTMLElement>('[data-placeholder-personalizado-livre="true"]').forEach(campo => {
      campo.classList.remove('placeholder-personalizado');
      campo.removeAttribute('data-placeholder-personalizado-livre');
      campo.removeAttribute('data-placeholder-personalizado-html');
      campo.removeAttribute('aria-label');
    });
    aplicarMapaNoDocumento(doc, mapa, fixos);
    const resultado = doc.body.innerHTML;

    doc.body.innerHTML = limparIndicadoresCondicionais(preencherBlocosPericiaisVazios(resultado));
    ajustarTabelasBalistica(doc.body, ctx.larguraUtilTabelasCm, true);
    return doc.body.innerHTML;
  } catch {
    const consultar = criarConsultaPorChave(mapa);
    const resultado = substituirReferencias(html, (chave, original) => {
      const resolvido = consultar(chave);
      if (!resolvido) return original;
      return resolvido.valor.trim() ? valorComoHtml(resolvido) : criarCampoReservado();
    });
    return limparIndicadoresCondicionais(preencherBlocosPericiaisVazios(resultado));
  }
}

function preencherBlocosPericiaisVazios(html: string): string {
  return html.replace(
    /(<div\b[^>]*\bdata-bloco-pericial="[^"]+"[^>]*>)\s*(?:<p>(?:&nbsp;|\s)*<\/p>)?\s*(<\/div>)/gi,
    `$1<p>${criarCampoReservado()}</p>$2`,
  );
}
