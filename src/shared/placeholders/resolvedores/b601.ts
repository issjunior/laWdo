import { esquemaRepsMesmoCasoGdl, sugerirRepColeta } from '../../gdl/reps-mesmo-caso.js';
import { projetarB601ParaLaudo } from '../../utils/b601-pecas-projecao.js';
import { escaparHtml } from '../escape.js';
import { definicoesPorExame } from '../registro.js';
import { buildDadosInvestigacaoTable, buildNumberedTable, criarDitoNoOficio, MarcacaoTabela } from '../tabelas.js';
import type { EntradaResolvedor, ResolvedorNatureza } from '../tipos.js';
import { criarCampoReservado, formatarNumeroLacre, isRecord, juntarComE } from '../valores.js';

function resolver({ contexto: ctx, especificos, valores: mapping, nomeSolicitante }: EntradaResolvedor): void {
  if (!especificos.b601) return;
  const repData = ctx.repData;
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
  mapping.b601_solicitante_nome = nomeSolicitante(dados.solicitante_nome);
  if (!mapping.solicitante_nome) mapping.solicitante_nome = mapping.b601_solicitante_nome;
  const valorInvestigacao = (chave: string) => marcar(ausente(mapping[chave] ?? '', chave));
  mapping.b601_tabela_dados_investigacao = buildDadosInvestigacaoTable({
    envolvidos: [valorInvestigacao('b601_envolvidos')],
    data_ocorrencia: valorInvestigacao('b601_data_ocorrencia'),
    local: { bairro: valorInvestigacao('b601_local'), cidade: '', uf: '' },
    numero_bo: valorInvestigacao('b601_numero_bo'), numero_ip: valorInvestigacao('b601_numero_ip'),
    solicitante_nome: valorInvestigacao('b601_solicitante_nome'),
  }, undefined, typeof dadosSolicitacao?.cidade === 'string' ? dadosSolicitacao.cidade : undefined);
  const montarTabelaMaterial = (ditoNoOficio: (peca: typeof pecas[number]) => MarcacaoTabela) => dados.semPecas
    ? '<p>REP declarada sem peças para exame.</p>'
    : buildNumberedTable('TABELA 2 – MATERIAL ENCAMINHADO', ['Natureza', 'Qtd', 'Tipo', 'Dito no Ofício', 'Nº do Lacre'],
      pecas.map(peca => {
        const prefixo = `b601_peca_${peca.indice}_`;
        const quantidade = escaparHtml(peca.campos.quantidade) + ' ' + ausente(peca.campos.medida, prefixo + 'medida');
        return [marcar(ausente(peca.campos.natureza, prefixo + 'natureza')), marcar(quantidade),
          marcar(ausente(peca.campos.tipo, prefixo + 'tipo')), ditoNoOficio(peca),
          marcar(ausente(peca.campos.lacre_entrada, prefixo + 'lacre_entrada'))];
      }));
  // Laudos já criados usam a primeira chave; ela continua mostrando a identificação da peça.
  mapping.b601_tabela_material_enc = montarTabelaMaterial(peca => marcar(ausente(peca.campos.identificacao, `b601_peca_${peca.indice}_identificacao`)));
  mapping.b601_tabela_material_oficio = montarTabelaMaterial(() => criarDitoNoOficio());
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

export const RESOLVEDOR_B601: ResolvedorNatureza = { codigo: 'B-601', definicoes: definicoesPorExame('B-601'), resolver };
