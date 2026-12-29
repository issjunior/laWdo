import { projetarB602ParaLaudo } from '../utils/b602-pecas-projecao.js';
import { criarHtmlCampoReservado } from '../utils/campo-reservado.js';
import { escaparHtml } from './escape.js';

/** Marcação interna (campos XXX, spans do B-601). Dados vindos de JSON não conseguem criar uma instância. */
export class MarcacaoTabela {
  constructor(readonly html: string) {}
}

/**
 * Texto do ofício entre aspas. O GDL não informa esse dado: sem texto digitado, fica pendente.
 * Os espaços ficam dentro do campo, para saírem junto com o XXX ao preencher.
 */
export function criarDitoNoOficio(textoDigitado = ''): MarcacaoTabela {
  const texto = textoDigitado.trim().replace(/^["“”]+|["“”]+$/g, '').trim();
  const conteudo = texto
    ? escaparHtml(texto)
    : criarHtmlCampoReservado('Preencha com o que consta no ofício').replace('>XXX<', '>&nbsp;XXX&nbsp;<');
  return new MarcacaoTabela(`&quot;${conteudo}&quot;`);
}

/** Texto é escapado; marcação interna segue como está. */
function conteudoCelula(valor: unknown, formatar: (texto: string) => string = texto => texto): string {
  if (valor instanceof MarcacaoTabela) return formatar(valor.html);
  return escaparHtml(formatar(String(valor || '')));
}

const TABLE_STYLES = {
  table:  { borderCollapse: 'collapse', width: '100%', margin: '8px 0', fontFamily: 'Arial, Helvetica, sans-serif' },
  title:  { background: '#d9d9d9', color: '#000', fontWeight: 'bold', textAlign: 'center' as const },
  th:     { border: '1px solid #000', padding: '6px 10px', textAlign: 'center' as const, fontWeight: '600', background: '#e8e8e8', color: '#000', fontSize: '12px' },
  td:     { border: '1px solid #000', padding: '6px 10px', textAlign: 'center' as const, fontSize: '12px', color: '#000' },
  item:   { width: '50px', textAlign: 'center' as const },
} as const;

function style(obj: Record<string, string>): string {
  return Object.entries(obj).map(([k, v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:${v}`).join(';');
}

function atributoCelulaFixa(): string {
  return ' data-placeholder-celula-fixa="true"';
}

function formatarDataBrasileira(valor: unknown): string {
  const data = String(valor || '').trim();
  if (!data) return '-';

  const correspondencia = data.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (!correspondencia) return data;

  const [, ano, mes, dia] = correspondencia;
  const dataValidada = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  const dataEhValida = dataValidada.getUTCFullYear() === Number(ano)
    && dataValidada.getUTCMonth() === Number(mes) - 1
    && dataValidada.getUTCDate() === Number(dia);

  return dataEhValida ? `${dia}/${mes}/${ano}` : data;
}

function formatarQuantidade(valor: string): string {
  const quantidade = valor.trim();
  return /^\d+$/.test(quantidade) ? quantidade.padStart(2, '0') : quantidade;
}

export function buildNumberedTable(titulo: string, headers: string[], rows: Array<Array<string | MarcacaoTabela>>): string {
  if (rows.length === 0) return '';

  const allHeaders = ['Item', ...headers];
  const indiceQuantidade = headers.findIndex(header => /^(qtd|quantidade)$/i.test(header.trim()));
  const colCount = allHeaders.length;
  const theadRow = `<tr>${allHeaders.map(h => `<th style="${style(TABLE_STYLES.th)}">${h}</th>`).join('')}</tr>`;

  const tbodyRows = rows.map((row, i) => {
    const cells = [
      `<td${atributoCelulaFixa()} style="${style({ ...TABLE_STYLES.td, ...TABLE_STYLES.item })};">${i + 1}</td>`,
      ...row.map((cell, indice) => {
        const conteudo = conteudoCelula(cell, indice === indiceQuantidade ? formatarQuantidade : undefined);
        const val = conteudo.trim() === '' ? '-' : conteudo;
        return `<td style="${style(TABLE_STYLES.td)}">${val}</td>`;
      }),
    ].join('');
    return `<tr>${cells}</tr>`;
  }).join('');

  const titleRow = `<tr><td${atributoCelulaFixa()} colspan="${colCount}" style="${style({ ...TABLE_STYLES.th, ...TABLE_STYLES.title })};border:1px solid #000;padding:6px 10px">${titulo}</td></tr>`;

  return `<table data-tabela-laudo="balistica" width="100%" style="${style(TABLE_STYLES.table)}"><thead>${titleRow}${theadRow}</thead><tbody>${tbodyRows}</tbody></table>`;
}

export function buildTabelaPecasI801(pecas: Array<{ tipoPeca?: unknown; comuns?: unknown; personalizados?: unknown }>): string {
  return buildNumberedTable('TABELA 1 – ITENS EXAMINADOS', ['Tipo', 'Identificação', 'Quantidade', 'Medida', 'Placa', 'Chassi'], pecas.map(peca => {
    const comuns = typeof peca.comuns === 'object' && peca.comuns ? peca.comuns as Record<string, unknown> : {}
    const personalizados = typeof peca.personalizados === 'object' && peca.personalizados ? peca.personalizados as Record<string, unknown> : {}
    return [String(peca.tipoPeca || ''), String(comuns.identificacao || ''), String(comuns.quantidade || ''), String(comuns.unidadeMedida || ''), String(personalizados.placa || ''), String(personalizados.chassi_aparente || '')]
  }))
}

export function buildDadosInvestigacaoTable(b602: Record<string, unknown>, solicitanteNome?: string, cidadeSolicitante?: string): string {
  const envolvidos = (Array.isArray(b602.envolvidos) ? b602.envolvidos : []).filter(Boolean).map(item => conteudoCelula(item));
  const dataOcorrencia = b602.data_ocorrencia instanceof MarcacaoTabela
    ? formatarDataBrasileira(b602.data_ocorrencia.html)
    : escaparHtml(formatarDataBrasileira(b602.data_ocorrencia));
  const localObj = (b602.local && typeof b602.local === 'object' && !(b602.local instanceof MarcacaoTabela) ? b602.local : null) as Record<string, unknown> | null;
  const local = localObj
    ? [localObj.bairro, localObj.cidade, localObj.uf].filter(Boolean).map(parte => conteudoCelula(parte)).join(' / ') || '-'
    : conteudoCelula(b602.local || '-');
  const numeroBo = conteudoCelula(b602.numero_bo || '-');
  const numeroIp = conteudoCelula(b602.numero_ip || '-');
  const nomeUnidade = conteudoCelula(solicitanteNome || b602.solicitante_nome || '-');
  const cidade = escaparHtml(cidadeSolicitante?.trim() ?? '');
  const unidadePolicial = cidade ? `${nomeUnidade} / ${cidade}` : nomeUnidade;

  const s = TABLE_STYLES;

  const titleRow = `<tr><td${atributoCelulaFixa()} colspan="4" style="${style({ ...s.th, ...s.title })};border:1px solid #000;padding:6px 10px">TABELA 1 – DADOS DA INVESTIGAÇÃO</td></tr>`;

  const cell = (val: string, w?: string, extra?: string) =>
    `<td style="${style(s.td)}${w ? ';width:' + w : ''}${extra ? ';' + extra : ''}">${val}</td>`;

  const labelCell = (val: string, w?: string) =>
    `<td${atributoCelulaFixa()} style="${style({ ...s.td, fontWeight: '600' })}${w ? ';width:' + w : ''}">${val}</td>`;

  const envolvidosVal = envolvidos.length > 0 ? envolvidos.join(', ') : '-';

  const rows = [
    titleRow,
    `<tr>${labelCell('Envolvido(s):', '25%')}<td colspan="3" style="${style(s.td)}">${envolvidosVal}</td></tr>`,
    `<tr>${labelCell('Data da Ocorrência:', '25%')}${cell(dataOcorrencia, '25%')}${labelCell('Local:', '25%')}${cell(local, '25%')}</tr>`,
    `<tr>${labelCell('Boletim de Ocorrência:', '25%')}${cell(numeroBo, '25%')}${labelCell('Nº do IP:', '25%')}${cell(numeroIp, '25%')}</tr>`,
    `<tr><td${atributoCelulaFixa()} colspan="1" style="${style({ ...s.td, fontWeight: '600' })};width:25%">Unidade Policial:</td><td colspan="3" style="${style(s.td)};width:75%">${unidadePolicial}</td></tr>`,
  ];

  return `<table data-tabela-laudo="balistica" width="100%" style="${style(s.table)}">${rows.join('')}</table>`;
}

export function buildArmasTabela(b602: Record<string, unknown>, _solicitanteNome?: string): string {
  const armas = projetarB602ParaLaudo(b602).armas;
  if (armas.length === 0) return '';

  const s = TABLE_STYLES;

  const titleRow = `<tr><td${atributoCelulaFixa()} colspan="14" style="${style({ ...s.th, ...s.title })};border:1px solid #000;padding:6px 10px">TABELA 5 – ARMAS</td></tr>`;

  const headers = ['Item', 'Tipo', 'Marca', 'Calibre', 'Nº Série', 'Nº Cano',
    'Cap. Carreg.', 'Compr. Cano', 'Acabamento', 'Funcionamento',
    'Est. Conservação', 'Qtd', 'Dito Ofício', 'Nº Lacre'];

  const celula = (val: string, extra?: string, fixa = false) =>
    `<td${fixa ? atributoCelulaFixa() : ''} style="${style(s.td)}${extra ? ';' + extra : ''}">${escaparHtml(val || '-')}</td>`;

  const theadRow = `<tr>${headers.map((h) =>
    `<th style="${style(s.th)}">${h}</th>`
  ).join('')}</tr>`;

  const tbodyRows = armas.map((arma, i) => {
    const cells = [
      celula(String(i + 1), 'text-align:center;width:40px', true),
      celula(String(arma.tipo || '-')),
      celula(String(arma.marca || '-')),
      celula(String(arma.calibre || '-')),
      celula(String(arma.numeracao_serie || '-')),
      celula(String(arma.numeracao_cano || '-')),
      celula(String(arma.capacidade_carregador || '-')),
      celula(String(arma.comprimento_cano || '-')),
      celula(String(arma.acabamento || '-')),
      celula(String(arma.funcionamento || '-')),
      celula(String(arma.estado_conservacao || '-')),
      celula(formatarQuantidade(String(arma.quantidade || '')) || '-'),
      celula(String(arma.dito_oficio || '-')),
      celula(String(arma.numero_lacre || '-')),
    ].join('');
    return `<tr>${cells}</tr>`;
  }).join('');

  return `<table data-tabela-laudo="balistica" width="100%" style="${style(s.table)}"><thead>${titleRow}${theadRow}</thead><tbody>${tbodyRows}</tbody></table>`;
}
