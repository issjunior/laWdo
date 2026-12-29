import { PLACEHOLDERS_B602 } from '../../catalogos/b602-placeholders.catalogo.js';
import { TEXTOS_CARTUCHOS_B602 } from '../../catalogos/b602-textos-cartuchos.catalogo.js';
import { TEXTOS_ESTOJOS_B602 } from '../../catalogos/b602-textos-estojos.catalogo.js';
import { listarItensLacreB602, projetarB602ParaLaudo } from '../../utils/b602-pecas-projecao.js';
import { numeroInteiroPorExtenso } from '../../utils/numero-extenso.js';
import { definicoesPorExame } from '../registro.js';
import { buildArmasTabela, buildDadosInvestigacaoTable, buildNumberedTable, criarDitoNoOficio, type MarcacaoTabela } from '../tabelas.js';
import type { EntradaResolvedor, ResolvedorNatureza } from '../tipos.js';
import { formatarNumeroLacre, isRecord, juntarComE } from '../valores.js';

function numToLetra(n: number): string {
  if (n < 26) return String.fromCharCode(65 + n);
  return numToLetra(Math.floor(n / 26) - 1) + String.fromCharCode(65 + (n % 26));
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

function resolver({ especificos, valores: mapping, nomeSolicitante }: EntradaResolvedor): void {
  for (const placeholder of PLACEHOLDERS_B602) {
    if (!placeholder.caminho) continue;
    const partes = placeholder.caminho.split('.');
    let valor: unknown = especificos;
    for (const parte of partes) {
      valor = (valor as Record<string, unknown>)?.[parte];
    }
    if (valor !== undefined && valor !== null && valor !== '') {
      mapping[placeholder.chave] = String(valor);
    }
  }

  // Fallback: se local for string (formato antigo), extrair sub-campos
  const b602Fallback = especificos.b602 as Record<string, unknown> | undefined;
  if (b602Fallback && typeof b602Fallback.local === 'string') {
    const partesLocal = (b602Fallback.local as string).split('/').map(s => s.trim()).filter(Boolean);
    if (partesLocal.length >= 3 && !mapping['b602_local_bairro']) mapping['b602_local_bairro'] = partesLocal[0];
    if (partesLocal.length >= 2 && !mapping['b602_local_cidade']) mapping['b602_local_cidade'] = partesLocal[partesLocal.length >= 3 ? 1 : 0];
    if (partesLocal.length >= 2 && !mapping['b602_local_uf']) mapping['b602_local_uf'] = partesLocal[partesLocal.length - 1];
  }

  const b602 = especificos.b602 as Record<string, unknown> | undefined;
  mapping['b602_solicitante_nome'] = nomeSolicitante(b602?.solicitante_nome);
  if (b602) {
    const projecaoB602 = projetarB602ParaLaudo(b602);
    const integracaoGdl = isRecord(especificos.integracaoGdl) ? especificos.integracaoGdl : undefined;
    const dadosSolicitacao = isRecord(integracaoGdl?.dadosSolicitacao)
      ? integracaoGdl.dadosSolicitacao
      : undefined;
    if (!mapping['solicitante_nome']) {
      mapping['solicitante_nome'] = mapping['b602_solicitante_nome'];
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

    mapping['b602_tabela_dados_investigacao'] = buildDadosInvestigacaoTable(b602, mapping['b602_solicitante_nome'],
      typeof dadosSolicitacao?.cidade === 'string' ? dadosSolicitacao.cidade : undefined);

    const material = projecaoB602.materialEncaminhado as Record<string, string>[];
    if (material && material.length > 0) {
      const montarTabelaMaterial = (ditoNoOficio: (item: Record<string, string>) => string | MarcacaoTabela) => buildNumberedTable(
        'TABELA 2 – MATERIAL ENCAMINHADO',
        ['Natureza', 'Qtd', 'Tipo', 'Dito no Ofício', 'Nº do Lacre'],
        material.map(m => [m.natureza || '', m.quantidade || '', m.tipo || '', ditoNoOficio(m), m.numero_lacre || ''])
      );
      // Laudos já criados usam a primeira chave; ela continua mostrando a identificação da peça.
      mapping['b602_tabela_material_enc'] = montarTabelaMaterial(m => m.dito_oficio || '');
      mapping['b602_tabela_material_oficio'] = montarTabelaMaterial(m => criarDitoNoOficio(projecaoB602.ditoNoOficioDigitado ? String(m.dito_oficio || '') : ''));
    }

    listarItensLacreB602(b602).forEach((item, i) => {
      mapping[`b602_peca_${i + 1}_lacre_entrada`] = item.lacreEntrada;
      if (item.lacreSaida !== null) mapping[`b602_peca_${i + 1}_lacre_saida`] = item.lacreSaida;
    });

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
}

export const RESOLVEDOR_B602: ResolvedorNatureza = { codigo: 'B-602', definicoes: definicoesPorExame('B-602'), resolver };
