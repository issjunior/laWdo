import { escaparAtributo, escaparHtml } from '../placeholders/escape.js'

export function criarHtmlCampoReservado(aviso: string, chaveRep?: string): string {
  const descricao = escaparHtml(aviso)
  const campoRep = chaveRep ? ` data-campo-rep-pendente="${escaparAtributo(chaveRep)}"` : ''
  return `<span class="campo-reservado" data-reservado="true"${campoRep} data-aviso-reservado="${descricao}" data-tooltip-xxx="true" data-origem-xxx="${chaveRep ? 'rep' : 'template'}" title="${descricao}" aria-label="${descricao}">XXX</span>`
}
