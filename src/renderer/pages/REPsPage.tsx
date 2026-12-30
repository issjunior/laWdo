import { ReiterandoBadge } from '@/components/ui/reiterando-badge';
import type { ResultadoImportacaoGdl } from '@shared/types/gdl-importacao.types';
import type { PecaBalistica } from '@shared/types/pecas-balistica.types';
import { mesclarPecasBalisticaDoGdl } from '@/components/rep/exam-fields/pecas-balistica-gdl.utils';
import { criarDadosB601, lerDadosB601, type DadosB601 } from '@shared/types/b601.types';
import { criarDadosI801, lerDadosI801 } from '@/components/rep/exam-fields/services/i801.service';
import type { DadosI801, PecaI801 } from '@shared/types/i801.types';
import { obterPendenciaPecaB601 } from '@shared/catalogos/b601.catalogo';
import { obterPendenciaPecaI801 } from '@shared/catalogos/i801.catalogo';
import { MensagemCurta } from '@/components/ui/mensagem-curta';
import { useEsperaSenha } from '@/hooks/useEsperaSenha';
import { useRegistrarAlteracoesPendentes } from '@/contexts/AlteracoesPendentesContext';
import { codigoExameParaFormulario, normalizarCodigoExame } from '@shared/gdl/natureza-exame';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/forms/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, X, FileText, AlertTriangle, Eye, ClipboardPen, Clock, Network, RefreshCw, List, ArrowLeft } from 'lucide-react';
import { lerUsuarioSessao } from '@/lib/usuario-sessao';
import { PLACEHOLDER_DO_CAMPO } from '@/lib/placeholders/campos-formulario';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { REP } from '@/lib/validators/rep.schema';
import { z } from 'zod';
import type { DefinicaoColunaTabela } from '@/components/data-table/data-table-features';
import { DataTable } from '@/components/data-table/data-table';
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header';
import { filtrarRepsPorAba, obterAbaInicialReps, type AbaReps } from '@/lib/filtros-listas-laudos-reps';
import { cn } from '@/lib/utils';
import { obterClasseAbaStatusLocal, obterClasseBadgeStatusLocal, obterClasseIndicadorStatusLocal } from '@/lib/status-visual';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { RepTimelineDialog } from '@/components/timeline/RepTimelineDialog';
import {
  getSectionsForExame,
  EXAM_FIELD_MAP,
  serializeCamposEspecificos,
  deserializeCamposEspecificos,
} from '@/components/rep/exam-fields/index';
import type { REPFormData } from '@/components/rep/exam-fields/types';
import { SolicitanteFormFields } from '@/components/solicitantes/SolicitanteFormFields';
import { TipoExameFormFields } from '@/components/tipos-exame/TipoExameFormFields';
import { RepStepper, useRepStepperContext } from '@/components/rep/RepStepper';
import { GdlConsultaModal } from '@/components/rep/GdlConsultaModal';
import { GdlMinhasRepsModal } from '@/components/rep/GdlMinhasRepsModal';
import type { MinhaRepGdl } from '@shared/types/gdl-minhas-reps.types';
import { AtualizarRepGdlDialog } from '@/components/rep/AtualizarRepGdlDialog';
import { projetarB602ParaLaudo } from '@shared/utils/b602-pecas-projecao';
import { GdlPecasModal } from '@/components/rep/GdlPecasModal';
import { createSolicitanteSchema, type CreateSolicitanteInput } from '@/lib/validators/solicitante.schema';
import type { CreateTipoExameInput } from '@/lib/validators/tipo-exame.schema';
import { buildHeaderTemplate } from '@/lib/pdf-header';
import { getMargens } from '@/lib/margens';
import { obterNomeArquivoRep } from '@shared/utils/nomes-documentos-rep';
import { toast } from 'sonner';
import type {
  MetadadosIntegracaoGdl,
  PecaB602,
  ReferenciaOrigemGdl,
} from '@shared/types/b602-gdl.types';
import { pecaB602EstaCompleta } from '@shared/catalogos/b602-gdl.catalogo';
import {
  mesclarPecasB602DoGdl,
} from '@/components/rep/exam-fields/pecas-b602.utils';
import {
  extrairMetadadosIntegracaoGdl,
  extrairPecasB602,
} from '@/components/rep/exam-fields/integracao-gdl-b602.utils';
import { TipoSolicitacaoSelect } from '@/components/rep/TipoSolicitacaoSelect';

/* ─── HELPERS para PDF da REP ─── */

const REP_TABLE_STYLES = {
  table:  'border-collapse:collapse;width:100%;margin:12px 0',
  title:  'background:#d9d9d9;color:#000;font-weight:bold;text-align:center',
  th:     'border:1px solid #000;padding:6px 10px;text-align:center;font-weight:600;background:#e8e8e8;color:#000;font-size:12px',
  td:     'border:1px solid #000;padding:6px 10px;font-size:12px;color:#000',
  label:  'border:1px solid #000;padding:6px 10px;font-weight:600;font-size:12px',
};

type ValorDesconhecido = string | number | boolean | null | undefined;

interface RegistroNome {
  id: string;
  nome: string;
}

interface SolicitanteResumo extends RegistroNome {
  tipo?: string;
}

interface TipoExameResumo extends RegistroNome {
  codigo: string;
}

interface TemplateResumo extends RegistroNome {
  chave_integrada?: string | null;
}
type RegistroRep = REP & Record<string, ValorDesconhecido>;
type CampoRep = Path<REPFormData>;

const esquemaTiposExameResumo = z.array(z.object({ id: z.string(), nome: z.string(), codigo: z.string() }));
const esquemaTemplatesResumo = z.array(z.object({ id: z.string(), nome: z.string(), chave_integrada: z.string().nullish() }));

function obterTemplatePadraoIntegrado(codigoExame: string | undefined, templates: TemplateResumo[]): TemplateResumo | undefined {
  const codigo = normalizarCodigoExame(codigoExame ?? '');
  if (codigo === 'B601') return templates.find(template => template.nome === 'Laudo Padrão B-601');
  const chaveIntegrada = codigo === 'B602' ? 'laudo-padrao-b602'
    : codigo === 'I801' ? 'laudo-padrao-i801'
      : undefined;
  if (!chaveIntegrada) return undefined;
  return templates.find(template => template.chave_integrada === chaveIntegrada)
    ?? templates.find(template => template.nome === (codigo === 'I801' ? 'Laudo Padrão I-801' : 'Laudo Padrão B-602'));
}

function ehRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null
}

function mensagemErro(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function buildRepLabelValue(label: string, value: string, labelW?: string): string {
  const lw = labelW ? `;width:${labelW}` : '';
  return `<tr><td style="${REP_TABLE_STYLES.label}${lw}">${label}</td><td style="${REP_TABLE_STYLES.td}">${value}</td></tr>`;
}

function buildRepTwoCol(a: string, b: string, c: string, d: string): string {
  return `<tr><td style="${REP_TABLE_STYLES.label};width:25%">${a}</td><td style="${REP_TABLE_STYLES.td};width:25%">${b}</td><td style="${REP_TABLE_STYLES.label};width:25%">${c}</td><td style="${REP_TABLE_STYLES.td};width:25%">${d}</td></tr>`;
}

function buildRepTableTitle(title: string, colspan: number): string {
  return `<tr><td colspan="${colspan}" style="${REP_TABLE_STYLES.title};border:1px solid #000;padding:6px 10px">${title}</td></tr>`;
}

function buildRepNumberedTable(titulo: string, headers: string[], rows: string[][]): string {
  if (rows.length === 0) return '';
  const allHeaders = ['Item', ...headers];
  const thead = `<tr>${allHeaders.map(h => `<th style="${REP_TABLE_STYLES.th}">${h}</th>`).join('')}</tr>`;
  const tbody = rows.map((row, i) => {
    const cells = [`<td style="${REP_TABLE_STYLES.td};width:50px;text-align:center">${i + 1}</td>`,
      ...row.map(c => `<td style="${REP_TABLE_STYLES.td}">${(c ?? '').trim() || '-'}</td>`)].join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  const titleRow = buildRepTableTitle(titulo, allHeaders.length);
  return `<table style="${REP_TABLE_STYLES.table}"><thead>${titleRow}${thead}</thead><tbody>${tbody}</tbody></table>`;
}

function buildRepHtml(rep: RegistroRep, solicitanteNome: string, tipoExameNome: string): string {
  const s = (v: ValorDesconhecido): string => (v != null && v !== '') ? String(v) : '-';
  const statusMap: Record<string, string> = { 'Pendente': 'Pendente', 'Em Andamento': 'Em Andamento', 'Concluído': 'Concluído' };
  const statusLabel = statusMap[rep.status] || rep.status || 'Pendente';
  let solicitanteGdl = '';
  try {
    const camposEspecificos: unknown = JSON.parse(String(rep.campos_especificos || ''));
    if (ehRegistro(camposEspecificos)) {
      const integracaoGdl = camposEspecificos.integracaoGdl;
      if (ehRegistro(integracaoGdl)) {
        const dadosSolicitacao = integracaoGdl.dadosSolicitacao;
        if (ehRegistro(dadosSolicitacao)) {
          const orgao = dadosSolicitacao.orgao;
          if (typeof orgao === 'string') solicitanteGdl = orgao;
        }
      }
    }
  } catch (erro) {
    window.ipcAPI.logWarning('rep', `Campos específicos inválidos ao montar visualização: ${mensagemErro(erro, 'erro inesperado')}`);
  }

  let html = `<h2 style="font-size:18px;margin-bottom:16px">REP Nº ${s(rep.numero)}</h2>`;

  // TABELA 1 — DADOS DA SOLICITAÇÃO
  html += `<table style="${REP_TABLE_STYLES.table}">`;
  html += buildRepTableTitle('DADOS DA SOLICITAÇÃO', 4);
  html += buildRepTwoCol('Nº REP', s(rep.numero), 'Data de Recebimento', formatarDataBR(rep.data_requisicao));
  html += buildRepTwoCol('Solicitante', solicitanteNome || solicitanteGdl || s(rep.solicitante_id), 'Tipo de Solicitação', s(rep.tipo_solicitacao));
  html += buildRepTwoCol('Nº da Solicitação', s(rep.numero_documento), 'Data do Documento', formatarDataBR(rep.data_documento));
  html += buildRepTwoCol('Autoridade Solicitante', s(rep.autoridade_solicitante), 'Tipo de Exame', tipoExameNome || s(rep.tipo_exame_id));
  html += buildRepTwoCol('Local do Fato', s(rep.local_fato), 'Status', statusLabel);
  html += `</table>`;

  // TABELA 2 — TRAMITAÇÃO (se tiver alguma data)
  if (rep.data_acionamento || rep.data_chegada || rep.data_saida) {
    html += `<table style="${REP_TABLE_STYLES.table}">`;
    html += buildRepTableTitle('TRAMITAÇÃO', 4);
    html += buildRepTwoCol('Acionamento', formatarDataHora(rep.data_acionamento), 'Chegada', formatarDataHora(rep.data_chegada));
    html += buildRepTwoCol('Saída', formatarDataHora(rep.data_saida), '', '');
    html += `</table>`;
  }

  // CAMPOS ESPECÍFICOS
  if (rep.campos_especificos) {
    try {
      const ce = JSON.parse(rep.campos_especificos);

      // Veículo
      const veic = ce.numeracao ?? ce;
      const temVeic = veic.veiculo || veic.placa || veic.chassi || veic.motor;
      if (temVeic) {
        html += `<table style="${REP_TABLE_STYLES.table}">`;
        html += buildRepTableTitle('DADOS DO VEÍCULO', 4);
        html += buildRepTwoCol('Veículo', s(veic.veiculo), 'Placa', s(veic.placa));
        html += buildRepTwoCol('Fabricação/Modelo', s(veic.fabricacao_modelo || veic.fabricacao), 'Cor', s(veic.cor));
        html += buildRepTwoCol('Conservação', s(veic.conservacao), '', '');
        html += buildRepTwoCol('Chassi', s(veic.chassi), 'Chassi Revelado', s(veic.chassi_revelado));
        html += buildRepTwoCol('Motor', s(veic.motor), 'Motor Revelado', s(veic.motor_revelado));
        html += `</table>`;
      }

      // B-602
      const b602 = ce.b602;
      if (b602) {
        const projecaoB602 = projetarB602ParaLaudo(b602);
        const envolvidos = (b602.envolvidos as string[] | undefined)?.filter(Boolean);
        if (envolvidos?.length) {
          let envolvidosHtml = `<table style="${REP_TABLE_STYLES.table}">`;
          envolvidosHtml += buildRepTableTitle('DADOS DA INVESTIGAÇÃO', 4);
          envolvidosHtml += `<tr><td style="${REP_TABLE_STYLES.label};width:25%">Envolvido(s)</td><td colspan="3" style="${REP_TABLE_STYLES.td}">${envolvidos.join(', ')}</td></tr>`;
          const localStr = (typeof b602.local === 'object' && b602.local !== null)
            ? [(b602.local as Record<string, string>).bairro, (b602.local as Record<string, string>).cidade, (b602.local as Record<string, string>).uf].filter(Boolean).join(' / ')
            : String(b602.local || '');
          if (b602.data_ocorrencia || b602.local || b602.numero_bo || b602.numero_ip || b602.solicitante_nome) {
            envolvidosHtml += buildRepTwoCol('Data Ocorrência', s(b602.data_ocorrencia), 'Local', localStr || '-');
            envolvidosHtml += buildRepTwoCol('Nº BO', s(b602.numero_bo), 'Nº IP', s(b602.numero_ip));
            envolvidosHtml += `<tr><td style="${REP_TABLE_STYLES.label};width:25%">Unidade Policial</td><td colspan="3" style="${REP_TABLE_STYLES.td}">${solicitanteNome || s(b602.solicitante_nome)}</td></tr>`;
          }
          envolvidosHtml += `</table>`;
          html += envolvidosHtml;
        }

        const material = projecaoB602.materialEncaminhado as Record<string, string>[];
        if (material?.length) {
          html += buildRepNumberedTable('MATERIAL ENCAMINHADO',
            ['Natureza', 'Qtd', 'Tipo', 'Dito no Ofício', 'Nº do Lacre'],
            material.map(m => [m.natureza || '', m.quantidade || '', m.tipo || '', m.dito_oficio || '', m.numero_lacre || '']));
        }

        const cartuchos = projecaoB602.cartuchos;
        if (cartuchos?.length) {
          html += buildRepNumberedTable('CARTUCHOS',
            ['Qtd', 'Calibre', 'Marca', 'Origem', 'Espoleta', 'Estojo', 'Projétil', 'Observação'],
            cartuchos.map(c => [String(c.quantidade || ''), String(c.calibre || ''), String(c.marca || ''),
              String(c.origem || ''), String(c.espoleta || ''), String(c.estojo || ''),
              String(c.projetil || ''), Array.isArray(c.observacao) ? (c.observacao as string[]).join(', ') : String(c.observacao || '')]));
        }

        const estojos = projecaoB602.estojos;
        if (estojos?.length) {
          html += buildRepNumberedTable('ESTOJOS',
            ['Qtd', 'Calibre', 'Marca', 'Origem', 'Espoleta', 'Estojo', 'Observação'],
            estojos.map(e => [String(e.quantidade || ''), String(e.calibre || ''), String(e.marca || ''),
              String(e.origem || ''), String(e.espoleta || ''), String(e.estojo || ''),
              Array.isArray(e.observacao) ? (e.observacao as string[]).join(', ') : String(e.observacao || '')]));
        }

        const armas = projecaoB602.armas;
        if (armas?.length) {
          html += `<table style="${REP_TABLE_STYLES.table}">`;
          html += buildRepTableTitle('ARMAS', 1);
          html += `<tr><td style="padding:4px 0 0 0;border:none">`;
          html += buildRepNumberedTable('ARMAS - IDENTIFICAÇÃO',
            ['Tipo', 'Marca', 'Calibre', 'Nº Série', 'Nº Cano', 'Qtd'],
            armas.map(a => [String(a.tipo || ''), String(a.marca || ''), String(a.calibre || ''),
              String(a.numeracao_serie || ''), String(a.numeracao_cano || ''),
              String(a.quantidade || '')]));
          html += buildRepNumberedTable('ARMAS - DADOS TÉCNICOS',
            ['Cap. Carreg.', 'Compr. Cano', 'Acabamento', 'Funcionamento', 'Est. Conservação', 'Dito Ofício', 'Nº Lacre'],
            armas.map(a => [String(a.capacidade_carregador || ''), String(a.comprimento_cano || ''),
              String(a.acabamento || ''), String(a.funcionamento || ''),
              String(a.estado_conservacao || ''), String(a.dito_oficio || ''),
              String(a.numero_lacre || '')]));
          html += `</td></tr></table>`;
        }
      }

      // Local do fato detalhado
      if (ce.local_fato && ce.local_fato !== rep.local_fato) {
        html += `<table style="${REP_TABLE_STYLES.table}">`;
        html += buildRepTableTitle('LOCAL DO FATO', 2);
        html += buildRepLabelValue('Descrição', s(ce.local_fato));
        if (ce.latitude != null || ce.longitude != null) {
          html += buildRepTwoCol('Latitude', s(ce.latitude), 'Longitude', s(ce.longitude));
        }
        html += `</table>`;
      }
    } catch (erro) {
      window.ipcAPI.logWarning('rep', `Campos específicos inválidos ao montar tabelas: ${mensagemErro(erro, 'erro inesperado')}`);
    }
  }

  // QUESITO ABERTO
  if (rep.observacoes) {
    html += `<table style="${REP_TABLE_STYLES.table}">`;
    html += buildRepTableTitle('QUESITO ABERTO', 1);
    html += `<tr><td style="${REP_TABLE_STYLES.td}">${rep.observacoes}</td></tr>`;
    html += `</table>`;
  }

  return html;
}

const emptyForm = (): REPFormData => ({
  ...Object.fromEntries(Array.from({ length: 10 }, (_, indice) => [
    ['b601_envolvidos_' + indice, ''], ['b601_envolvidos_qualificacao_' + indice, ''],
  ]).flat()),
  b601_data_ocorrencia: '', b601_local_bairro: '', b601_local_cidade: '', b601_local_uf: 'PR',
  b601_numero_bo: '', b601_numero_ip: '', b601_solicitante_nome: '', b601_estado_pecas: '',
  numero: '', solicitante_id: '', tipo_exame_id: '', template_id: '', data_requisicao: new Date().toISOString().split('T')[0],
  tipo_solicitacao: 'Ofício', numero_documento: '', data_documento: '',
  autoridade_solicitante: '', data_acionamento: '',
  data_chegada: '', data_saida: '', local_fato: '', latitude: '', longitude: '',
  observacoes: '',
  numeracao_veiculo: '', numeracao_placa: '', numeracao_fabricacao: '',
  numeracao_cor: '', numeracao_conservacao: 'regular',
  numeracao_chassi: '', numeracao_chassi_revelado: '',
  numeracao_motor: '', numeracao_motor_revelado: '',
  b602_envolvidos_0: '', b602_envolvidos_1: '', b602_envolvidos_2: '',
  b602_envolvidos_3: '', b602_envolvidos_4: '', b602_envolvidos_5: '',
  b602_envolvidos_6: '', b602_envolvidos_7: '', b602_envolvidos_8: '',
  b602_envolvidos_9: '',
  b602_envolvidos_qualificacao_0: '', b602_envolvidos_qualificacao_1: '',
  b602_envolvidos_qualificacao_2: '', b602_envolvidos_qualificacao_3: '',
  b602_envolvidos_qualificacao_4: '', b602_envolvidos_qualificacao_5: '',
  b602_envolvidos_qualificacao_6: '', b602_envolvidos_qualificacao_7: '',
  b602_envolvidos_qualificacao_8: '', b602_envolvidos_qualificacao_9: '',
  b602_data_ocorrencia: '', b602_local_bairro: '', b602_local_cidade: '', b602_local_uf: 'PR',
  b602_numero_bo: '', b602_numero_ip: '', b602_solicitante_nome: '',
  b602_material_enc_toggle: 'off', b602_cartuchos_toggle: 'off', b602_estojos_toggle: 'off',
  b602_armas_toggle: 'off',
});

function formularioTemDadosRelevantesParaGdl(data: REPFormData, pecas: PecaBalistica[]): boolean {
  if (pecas.length > 0) return true

  const padrao = emptyForm() as Record<string, string>
  return Object.entries(data).some(([campo, valor]) => {
    if (campo === 'tipo_exame_id' || campo === 'data_requisicao') return false
    return valor !== padrao[campo]
  })
}

function formatarNumeroREP(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 10);
  const len = digits.length;

  if (len <= 4) {
    return digits;
  }

  const year = digits.slice(-4);
  const repNum = digits.slice(0, -4);

  let formattedRepNum = repNum;
  if (repNum.length > 3) {
    formattedRepNum = repNum.slice(0, -3) + '.' + repNum.slice(-3);
  }

  return `${formattedRepNum}-${year}`;
}

function getLoggedUserId(): string | undefined {
  const id = lerUsuarioSessao()?.id;
  return typeof id === 'string' ? id : undefined;
}

function prepareForApi(
  data: REPFormData,
  codigo: string | undefined,
  pecasB602: PecaB602[],
  contextoI801: { dados: DadosI801; raiz: Record<string, unknown>; metadadosIntegracaoGdl: MetadadosIntegracaoGdl | null },
  metadadosIntegracaoGdl: MetadadosIntegracaoGdl | null,
  contextoB601?: { dados: DadosB601; raiz: Record<string, unknown> },
) {
  const payload: Record<string, unknown> = {
    numero: data.numero,
    data_requisicao: data.data_requisicao,
    tipo_solicitacao: data.tipo_solicitacao,
    numero_documento: data.numero_documento,
  };

  if (data.solicitante_id) payload.solicitante_id = data.solicitante_id;
  if (data.tipo_exame_id) payload.tipo_exame_id = data.tipo_exame_id;
  if (data.template_id) {
    payload.template_id = data.template_id;
    const peritoId = getLoggedUserId();
    if (peritoId) payload.perito_id = peritoId;
  }
  if (data.data_documento) payload.data_documento = data.data_documento;
  if (data.autoridade_solicitante) payload.autoridade_solicitante = data.autoridade_solicitante;
  if (data.data_acionamento) payload.data_acionamento = data.data_acionamento;
  if (data.data_chegada) payload.data_chegada = data.data_chegada;
  if (data.data_saida) payload.data_saida = data.data_saida;
  if (data.local_fato) payload.local_fato = data.local_fato;
  if (data.latitude) payload.latitude = parseFloat(data.latitude);
  if (data.longitude) payload.longitude = parseFloat(data.longitude);
  if (data.observacoes) payload.observacoes = data.observacoes;

  if (codigo) {
    const serializado = serializeCamposEspecificos(
      codigo,
      data,
      codigo === 'B-602'
        ? { b602: { pecas: pecasB602, metadadosIntegracaoGdl } }
        : codigo === 'B-601' ? { b601: contextoB601 }
          : codigo === 'I-801' ? { i801: contextoI801 } : undefined,
    );
    payload.campos_especificos = serializado || null;
  }

  return payload;
}

/** Ícone "?" com tooltip usando shadcn Tooltip */
const HelpIcon: React.FC<{ text: string }> = ({ text }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <span className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-full border border-muted-foreground/40 text-[10px] text-muted-foreground font-semibold cursor-help ml-1.5 align-middle select-none hover:bg-muted-foreground hover:text-background transition-colors">
        ?
      </span>
    </TooltipTrigger>
    <TooltipContent side="top">
      <p className="max-w-[250px] text-xs">{text}</p>
    </TooltipContent>
  </Tooltip>
);

/** FormLabel que condicionalmente mostra o placeholder via Tooltip */
const LabelWithPlaceholder: React.FC<{ field: string; children: React.ReactNode; mostrar: boolean }> = ({ field, children, mostrar }) => {
  const chave = PLACEHOLDER_DO_CAMPO[field];
  if (!mostrar || !chave) {
    return <FormLabel>{children}</FormLabel>;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <FormLabel className="cursor-help border-b border-dotted border-muted-foreground/50">{children}</FormLabel>
      </TooltipTrigger>
      <TooltipContent side="top">
        <span className="font-mono text-xs">{`{{${chave}}}`}</span>
      </TooltipContent>
    </Tooltip>
  );
};

function formatarDataBR(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    return data.toLocaleDateString('pt-BR');
  } catch {
    return iso;
  }
}

function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    return data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function campoPreenchido(valor: unknown): boolean {
  return typeof valor === 'string' ? valor.trim().length > 0 : Boolean(valor);
}

interface CampoObrigatorioPendente {
  campo: Extract<keyof REPFormData, string>;
  label: string;
  stepId: string;
}

function listarCamposObrigatoriosPendentes(
  data: Partial<REPFormData>,
  tipoExameCodigo?: string,
  pecasB602: PecaB602[] = [],
  dadosI801?: DadosI801,
): CampoObrigatorioPendente[] {
  const pendentes: CampoObrigatorioPendente[] = [];

  if (!campoPreenchido(data.numero)) pendentes.push({ campo: 'numero', label: 'Nº da REP', stepId: 'dados-solicitacao' });
  if (!campoPreenchido(data.data_requisicao)) pendentes.push({ campo: 'data_requisicao', label: 'Data de recebimento', stepId: 'dados-solicitacao' });
  if (!campoPreenchido(data.tipo_solicitacao)) pendentes.push({ campo: 'tipo_solicitacao', label: 'Tipo de Solicitação', stepId: 'dados-solicitacao' });
  if (!campoPreenchido(data.numero_documento)) pendentes.push({ campo: 'numero_documento', label: 'Nº da Solicitação', stepId: 'dados-solicitacao' });

  if (tipoExameCodigo === 'LOC' && !campoPreenchido(data.local_fato)) {
    pendentes.push({ campo: 'local_fato', label: 'Local do Fato', stepId: 'section-local_fato' });
  }

  if (tipoExameCodigo === 'B-602') {
    if (pecasB602.length === 0 || !pecasB602.every(pecaB602EstaCompleta)) {
      pendentes.push({ campo: 'b602_pecas_validas', label: 'Peças válidas', stepId: 'section-pecas_b602' });
    }
    if (!campoPreenchido(data.b602_envolvidos_0)) pendentes.push({ campo: 'b602_envolvidos_0', label: 'Envolvido(s)', stepId: 'section-dados_investigacao' });
    if (!campoPreenchido(data.b602_data_ocorrencia)) pendentes.push({ campo: 'b602_data_ocorrencia', label: 'Data da Ocorrência', stepId: 'section-dados_investigacao' });
    if (!campoPreenchido(data.b602_local_cidade)) pendentes.push({ campo: 'b602_local_cidade', label: 'Cidade', stepId: 'section-dados_investigacao' });
    if (!campoPreenchido(data.b602_local_uf)) pendentes.push({ campo: 'b602_local_uf', label: 'UF', stepId: 'section-dados_investigacao' });
    if (!campoPreenchido(data.b602_numero_bo) && !campoPreenchido(data.b602_numero_ip)) {
      pendentes.push({ campo: 'b602_numero_bo', label: 'Nº do BO ou Nº do IP', stepId: 'section-dados_investigacao' });
    }
  }

  if (tipoExameCodigo === 'I-801' && (
    !dadosI801?.pecas.length || dadosI801.pecas.some(obterPendenciaPecaI801)
  )) {
    pendentes.push({ campo: 'i801_pecas_validas', label: 'Itens I-801 válidos', stepId: 'section-numeracao' });
  }

  return pendentes;
}

/** Wrapper para seção do formulário que faz highlight quando é o passo ativo do stepper. */
const RepStepSection: React.FC<{ stepId: string; children: React.ReactNode }> = ({ stepId, children }) => {
  const activeStep = useRepStepperContext();
  return (
    <div
      id={`step-${stepId}`}
      data-step={stepId}
      className={`rounded-lg p-4 transition-all ${activeStep === stepId ? 'ring-2 ring-primary bg-primary/5' : ''}`}
    >
      {children}
    </div>
  );
};

export const REPsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [reps, setReps] = useState<REP[]>([]);
  const [loading, setLoading] = useState(true);
  const filtroDashboard = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const repsFiltradasDashboard = useMemo(() => {
    const status = filtroDashboard.get('status');
    const prioridade = filtroDashboard.get('prioridade');
    if (status) return reps.filter(rep => rep.status === status);
    if (prioridade === 'vencida') return reps.filter(rep => rep.status !== 'Concluído' && Boolean(rep.prazo) && new Date(rep.prazo ?? '') < new Date());
    if (prioridade === 'proxima') {
      const hoje = new Date(); const limite = new Date(); limite.setDate(hoje.getDate() + 7);
      return reps.filter(rep => rep.status !== 'Concluído' && Boolean(rep.prazo) && new Date(rep.prazo ?? '') >= hoje && new Date(rep.prazo ?? '') <= limite);
    }
    return reps;
  }, [filtroDashboard, reps]);
  const [tabFiltro, setTabFiltro] = useState<AbaReps>(() => obterAbaInicialReps(location.search));
  useEffect(() => { setTabFiltro(obterAbaInicialReps(location.search)); }, [location.search]);
  const contagemReps = useMemo(() => ({
    ativas: filtrarRepsPorAba(repsFiltradasDashboard, 'ativas').length,
    pendentes: filtrarRepsPorAba(repsFiltradasDashboard, 'pendentes').length,
    em_andamento: filtrarRepsPorAba(repsFiltradasDashboard, 'em_andamento').length,
    concluidas: filtrarRepsPorAba(repsFiltradasDashboard, 'concluidas').length,
    todas: repsFiltradasDashboard.length,
  }), [repsFiltradasDashboard]);
  const repsFiltradas = useMemo(() => filtrarRepsPorAba(repsFiltradasDashboard, tabFiltro), [repsFiltradasDashboard, tabFiltro]);
  const estiloAba = (valor: AbaReps) => {
    const base = 'flex min-w-32 flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all duration-200 h-auto';
    if (tabFiltro !== valor) return cn(base,
      'bg-transparent border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground',
      'data-[state=active]:bg-transparent data-[state=active]:border-border/60 data-[state=active]:text-muted-foreground data-[state=active]:shadow-none',
    );
    const statusPorAba: Partial<Record<AbaReps, string>> = {
      pendentes: 'Pendente',
      em_andamento: 'Em Andamento',
      concluidas: 'Concluído',
    };
    return cn(base, obterClasseAbaStatusLocal(statusPorAba[valor] ?? ''), 'shadow-sm data-[state=active]:shadow-sm');
  };
  const estiloPontoAba = (valor: AbaReps) => cn(
    'h-2.5 w-2.5 shrink-0 rounded-full',
    tabFiltro === valor ? 'bg-white/90' : obterClasseIndicadorStatusLocal(({
      pendentes: 'Pendente',
      em_andamento: 'Em Andamento',
      concluidas: 'Concluído',
    } as Partial<Record<AbaReps, string>>)[valor] ?? ''),
  );
  const estiloContagemAba = (valor: AbaReps) => cn(
    'rounded-full px-1.5 py-0.5 text-xs font-semibold leading-tight tabular-nums',
    tabFiltro === valor ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground',
  );
  const [showForm, setShowForm] = useState(false);
  const [editingRep, setEditingRep] = useState<REP | null>(null);
  const [pecasB602, setPecasB602] = useState<PecaB602[]>([]);
  const [dadosB601, setDadosB601] = useState<DadosB601>(criarDadosB601);
  const [dadosI801, setDadosI801] = useState<DadosI801>(criarDadosI801);
  const raizI801Ref = useRef<Record<string, unknown>>({});
  const raizB601Ref = useRef<Record<string, unknown>>({});
  const [erroB601, setErroB601] = useState<string | null>(null);
  const [editandoPecaB601, setEditandoPecaB601] = useState(false);
  const salvamentoConcluidoRef = useRef(false);
  const [metadadosIntegracaoGdl, setMetadadosIntegracaoGdl] = useState<MetadadosIntegracaoGdl | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const salvandoRepRef = useRef(false);
  const [solicitantes, setSolicitantes] = useState<SolicitanteResumo[]>([]);
  const [tiposExame, setTiposExame] = useState<TipoExameResumo[]>([]);
  const [templatesVinculados, setTemplatesVinculados] = useState<TemplateResumo[]>([]);

  // Ref para o superRefine sempre ter os tiposExame atualizados
  const tiposExameRef = useRef<TipoExameResumo[]>([]);
  useEffect(() => { tiposExameRef.current = tiposExame; }, [tiposExame]);

  // Ref para evitar que o template_id seja limpo ao carregar uma edição
  const editLoadRef = useRef(false);
  const togglesOriginaisRef = useRef<Record<string, string>>({});
  const armasSnapshotRef = useRef<Record<string, string>[] | null>(null);
  const [dialogoToggleAberto, setDialogoToggleAberto] = useState(false);
  const [dialogoArmasAlteradasAberto, setDialogoArmasAlteradasAberto] = useState(false);
  const [togglesDesmarcados, setTogglesDesmarcados] = useState<string[]>([]);
  const dadosPendentesRef = useRef<REPFormData | null>(null);
  const dadosPendentesArmasRef = useRef<REPFormData | null>(null);

  // Schema com validação condicional via superRefine
  const repFormSchema = useMemo(() => z.object({
    numero: z
      .string()
      .min(1, 'Número da REP é obrigatório')
      .regex(/^(\d{1,3}|\d{1,3}\.\d{3})-\d{4}$/, 'Formato inválido. Use algo entre 1-AAAA e 000.000-AAAA'),
    solicitante_id: z.string().optional(),
    tipo_exame_id: z.string().optional(),
    template_id: z.string().optional(),
    data_requisicao: z.string().min(1, 'Data da solicitação é obrigatória'),
    tipo_solicitacao: z.string().min(1, 'Tipo de solicitação é obrigatório').max(50, 'Tipo de solicitação deve ter no máximo 50 caracteres'),
    numero_documento: z.string().min(1, 'Nº da solicitação é obrigatório').max(30, 'Nº do documento deve ter no máximo 30 caracteres'),
    data_documento: z.string().optional(),
    autoridade_solicitante: z.string().max(200, 'Autoridade deve ter no máximo 200 caracteres').optional(),
    data_acionamento: z.string().optional(),
    data_chegada: z.string().optional(),
    data_saida: z.string().optional(),
    local_fato: z.string().max(500, 'Local do fato deve ter no máximo 500 caracteres').optional(),
    latitude: z.string().optional(),
    longitude: z.string().optional(),
    observacoes: z.string().max(1000, 'Quesito aberto deve ter no máximo 1000 caracteres').optional(),
    numeracao_veiculo: z.string().max(25, 'Máximo 25 caracteres').optional(),
    numeracao_placa: z.string().regex(/^[A-Za-z]{3}-?(\d{4}|\d[A-Za-z]\d{2})$/, 'Formato inválido. Use ABC1234, ABC-1234, ABC1B23 ou ABC-1B23').optional().or(z.literal('')),
    numeracao_fabricacao: z.string().regex(/^\d{4}\/\d{4}$/, 'Formato inválido. Use ano/ano (ex: 2020/2021)').optional().or(z.literal('')),
    numeracao_cor: z.string().optional(),
    numeracao_conservacao: z.string().optional(),
    numeracao_chassi: z.string().regex(/^[A-Za-z0-9]{0,17}$/, 'Apenas caracteres alfanuméricos, até 17').optional(),
    numeracao_chassi_revelado: z.string().regex(/^[A-Za-z0-9]{0,17}$/, 'Apenas caracteres alfanuméricos, até 17').optional(),
    numeracao_motor: z.string().regex(/^[A-Za-z0-9]{0,15}$/, 'Apenas caracteres alfanuméricos, até 15').optional(),
    numeracao_motor_revelado: z.string().regex(/^[A-Za-z0-9]{0,15}$/, 'Apenas caracteres alfanuméricos, até 15').optional(),
    b602_envolvidos_0: z.string().optional(),
    b602_envolvidos_1: z.string().optional(),
    b602_envolvidos_2: z.string().optional(),
    b602_envolvidos_3: z.string().optional(),
    b602_envolvidos_4: z.string().optional(),
    b602_envolvidos_5: z.string().optional(),
    b602_envolvidos_6: z.string().optional(),
    b602_envolvidos_7: z.string().optional(),
      b602_envolvidos_8: z.string().optional(),
      b602_envolvidos_9: z.string().optional(),
      b602_envolvidos_qualificacao_0: z.string().optional(),
      b602_envolvidos_qualificacao_1: z.string().optional(),
      b602_envolvidos_qualificacao_2: z.string().optional(),
      b602_envolvidos_qualificacao_3: z.string().optional(),
      b602_envolvidos_qualificacao_4: z.string().optional(),
      b602_envolvidos_qualificacao_5: z.string().optional(),
      b602_envolvidos_qualificacao_6: z.string().optional(),
      b602_envolvidos_qualificacao_7: z.string().optional(),
      b602_envolvidos_qualificacao_8: z.string().optional(),
      b602_envolvidos_qualificacao_9: z.string().optional(),
    b602_data_ocorrencia: z.string().optional(),
    b602_local_bairro: z.string().optional(),
    b602_local_cidade: z.string().optional(),
    b602_local_uf: z.string().optional(),
    b602_numero_bo: z.string().refine(
      valor => (valor.match(/\d/g) || []).length <= 15,
      'Boletim de Ocorrência deve ter no máximo 15 algarismos',
    ).optional(),
    b602_numero_ip: z.string().max(30, 'Nº do IP deve ter no máximo 30 caracteres').optional(),
    b602_solicitante_nome: z.string().optional(),
    b602_material_enc_toggle: z.string().optional(),
    b602_cartuchos_toggle: z.string().optional(),
    b602_estojos_toggle: z.string().optional(),
    b602_armas_toggle: z.string().optional(),
  }).passthrough().superRefine((data, ctx) => {
    if (!data.tipo_exame_id) return;
    const tipos = tiposExameRef.current;
    const tipo = tipos.find(t => t.id === data.tipo_exame_id);
    if (!tipo) return;
    const sections = EXAM_FIELD_MAP[tipo.codigo] || [];

    if (sections.includes('local_fato') && !data.local_fato?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Local do fato é obrigatório para este tipo de exame', path: ['local_fato'] });
    }
    if (sections.includes('dados_investigacao')) {
      if (!data.b602_envolvidos_0?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Informe ao menos um envolvido', path: ['b602_envolvidos_0'] });
      }
      if (!data.b602_data_ocorrencia?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Informe a data', path: ['b602_data_ocorrencia'] });
      }
      if (!data.b602_local_cidade?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Informe a cidade', path: ['b602_local_cidade'] });
      }
      if (!data.b602_local_uf?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Obrigatória', path: ['b602_local_uf'] });
      }
      if (!data.b602_numero_bo?.trim() && !data.b602_numero_ip?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Informe o Nº do BO ou do IP', path: ['b602_numero_bo'] });
      }
    }
  }), []);

  const form = useForm<REPFormData>({
    resolver: zodResolver(repFormSchema) as Resolver<REPFormData>,
    defaultValues: emptyForm(),
    mode: 'onChange',
  });

  // Estados para o Dialog "Criar Laudo" (REPs órfãs)
  const [criarLaudoOpen, setCriarLaudoOpen] = useState(false);
  const [erroCriarLaudo, setErroCriarLaudo] = useState<string | null>(null);
  const [erroSalvamento, setErroSalvamento] = useState<string | null>(null);
  const [criarLaudoRep, setCriarLaudoRep] = useState<REP | null>(null);
  const [criarLaudoTipoExameId, setCriarLaudoTipoExameId] = useState('');
  const [mostrarPlaceholders, setMostrarPlaceholders] = useState(false);
  const [criarLaudoTemplateId, setCriarLaudoTemplateId] = useState('');
  const [criarLaudoTemplates, setCriarLaudoTemplates] = useState<TemplateResumo[]>([]);
  const [criarLaudoSubmitting, setCriarLaudoSubmitting] = useState(false);
  const criandoLaudoRef = useRef(false);
  const [repsComLaudo, setRepsComLaudo] = useState<Set<string>>(new Set());

  // Estados para o Alert Dialog de exclusão
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [erroExclusao, setErroExclusao] = useState<string | null>(null);
  const [exclusaoExigeSenha, setExclusaoExigeSenha] = useState(false);
  const [senhaExclusao, setSenhaExclusao] = useState('');
  const [senhaExclusaoErro, setSenhaExclusaoErro] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const { emEspera: emEsperaSenha, textoEspera: textoEsperaSenha, iniciarEspera: iniciarEsperaSenha } = useEsperaSenha();
  const [repDuplicadaNumero, setRepDuplicadaNumero] = useState<string | null>(null);

  // Estados para o Dialog de Linha do Tempo
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelineRep, setTimelineRep] = useState<REP | null>(null);
  const [deleteDialogRep, setDeleteDialogRep] = useState<REP | null>(null);

  // Estados para Preview PDF da REP
  const [previewOpen, setPreviewOpen] = useState(false);
  const [numeroRepPreview, setNumeroRepPreview] = useState('');
  const [previewBlobUrl, setPreviewBlobUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Quick-create dialog states
  const [solicitanteQCOpen, setSolicitanteQCOpen] = useState(false);
  const [solicitanteQCFormData, setSolicitanteQCFormData] = useState<CreateSolicitanteInput>({ nome: '', tipo: '', endereco: '', telefone: '', email: '' });
  const [solicitanteQCErrors, setSolicitanteQCErrors] = useState<Partial<Record<keyof CreateSolicitanteInput, string>>>({});
  const [solicitanteQCError, setSolicitanteQCError] = useState<string | null>(null);
  const [solicitanteQCSubmitting, setSolicitanteQCSubmitting] = useState(false);

  const [tipoExameQCOpen, setTipoExameQCOpen] = useState(false);
  const [tipoExameQCFormData, setTipoExameQCFormData] = useState<CreateTipoExameInput>({ codigo: '', nome: '', descricao: '' });
  const [tipoExameQCError, setTipoExameQCError] = useState<string | null>(null);
  const [tipoExameQCSubmitting, setTipoExameQCSubmitting] = useState(false);

  const [gdlModalOpen, setGdlModalOpen] = useState(false);
  const [gdlListaModalOpen, setGdlListaModalOpen] = useState(false);
  const [repInicialGdl, setRepInicialGdl] = useState<{ numero: string; ano: string; naturezaExame?: string } | null>(null);
  const [repParaAtualizarGdl, setRepParaAtualizarGdl] = useState<REP | null>(null);
  const [gdlPecasModalOpen, setGdlPecasModalOpen] = useState(false);
  const [camposPreenchidosGdl, setCamposPreenchidosGdl] = useState<Set<string>>(new Set());
  const [origensSolicitacaoGdl, setOrigensSolicitacaoGdl] = useState<ReferenciaOrigemGdl[]>([]);

  const carregarREPs = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const r = await window.ipcAPI.rep.findAll();
      if (r.success && r.data) {
        setReps(r.data);

        try {
          const laudosResp = await window.ipcAPI.laudo.findAll();
          if (laudosResp.success && Array.isArray(laudosResp.data)) {
            const idsComLaudo = new Set<string>(
              laudosResp.data.filter(laudo => typeof laudo.rep_id === 'string').map(laudo => laudo.rep_id)
            );
            setRepsComLaudo(idsComLaudo);
          }
        } catch (erro) {
          window.ipcAPI.logWarning('rep', `Não foi possível relacionar laudos às REPs: ${mensagemErro(erro, 'erro inesperado')}`);
        }
      } else {
        setError(r.error);
      }
    } catch (e: unknown) { setError(mensagemErro(e, 'Erro ao carregar REPs')); } finally { setLoading(false); }
  }, []);

  const carregarSolicitantes = useCallback(async () => {
    const r = await window.ipcAPI.solicitante.findAll();
    if (r.success && r.data) setSolicitantes(r.data);
  }, []);

  const carregarTiposExame = useCallback(async () => {
    const r = await window.ipcAPI.tipoExame.findAll();
    if (r.success && r.data) {
      const validacao = esquemaTiposExameResumo.safeParse(r.data);
      if (validacao.success) setTiposExame(validacao.data.map(tipo => ({ ...tipo, codigo: codigoExameParaFormulario(tipo.codigo) })));
      else setError('O cadastro de tipos de exame retornou dados inválidos.');
    }
  }, []);

  useEffect(() => { carregarREPs(); carregarSolicitantes(); carregarTiposExame(); }, [carregarREPs, carregarSolicitantes, carregarTiposExame]);

  const tipoExameId = form.watch('tipo_exame_id');

  // Preserva o template atual quando ele continua vinculado ao tipo escolhido.
  useEffect(() => {
    const preservarTemplateInicial = editLoadRef.current;
    editLoadRef.current = false;
    let cancelado = false;
    if (!showForm || !tipoExameId) {
      setTemplatesVinculados([]);
      if (!tipoExameId) form.setValue('template_id', '', { shouldValidate: false });
      return;
    }
    (async () => {
      const r = await window.ipcAPI.template.findByTipoExame(tipoExameId);
      if (cancelado) return;
      if (r.success && r.data) {
        const validacao = esquemaTemplatesResumo.safeParse(r.data);
        if (!validacao.success) {
          setError('Não foi possível validar os templates do tipo de exame.');
          setTemplatesVinculados([]);
          return;
        }
        const ordenados = [...validacao.data].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        setTemplatesVinculados(ordenados);
        const templateAtual = form.getValues('template_id');
        if (!preservarTemplateInicial && templateAtual && !ordenados.some(template => template.id === templateAtual)) {
          form.setValue('template_id', '', { shouldValidate: false });
        }
        const codigoExame = tiposExame.find(tipo => tipo.id === tipoExameId)?.codigo;
        const templatePadrao = obterTemplatePadraoIntegrado(codigoExame, ordenados);
        if (templatePadrao && !form.getValues('template_id')) form.setValue('template_id', templatePadrao.id, { shouldValidate: false });
      } else {
        setTemplatesVinculados([]);
      }
    })();
    return () => { cancelado = true; };
  }, [form, tipoExameId, showForm, tiposExame]);



  const tipoExameSelecionado = tipoExameId
    ? tiposExame.find(t => t.id === tipoExameId) || null
    : null;
  const solicitanteB601Id = form.watch('solicitante_id');
  useEffect(() => {
    if (tipoExameSelecionado?.codigo !== 'B-601') return;
    const solicitante = solicitantes.find(item => item.id === form.getValues('solicitante_id'));
    form.setValue('b601_solicitante_nome', solicitante?.nome || '', { shouldValidate: false });
  }, [form, solicitantes, tipoExameSelecionado?.codigo, solicitanteB601Id]);
  const valoresFormulario = form.watch();
  const camposObrigatoriosPendentes = useMemo(
    () => {
      const pendencias = listarCamposObrigatoriosPendentes(valoresFormulario, tipoExameSelecionado?.codigo, pecasB602, dadosI801);
      if (tipoExameSelecionado?.codigo === 'B-601' && (erroB601 || editandoPecaB601
        || (!dadosB601.semPecas && (dadosB601.pecas.length === 0 || dadosB601.pecas.some(peca => obterPendenciaPecaB601(peca)))))) {
        pendencias.push({ campo: 'b601_pecas_validas', label: erroB601 ? 'Revisar dados B-601' : editandoPecaB601 ? 'Confirmar edição da peça' : 'Peças válidas ou declaração sem peças', stepId: 'section-pecas_b601' });
      }
      return pendencias;
    },
    [dadosB601, dadosI801, erroB601, editandoPecaB601, pecasB602, tipoExameSelecionado?.codigo, valoresFormulario]
  );
  const alterarDadosB601 = useCallback((dados: DadosB601) => {
    setDadosB601(dados);
    form.setValue('b601_estado_pecas', JSON.stringify(dados), { shouldDirty: true });
  }, [form]);
  const alterarEdicaoPecaB601 = useCallback((pendente: boolean) => setEditandoPecaB601(pendente), []);
  const resumoPendencias = camposObrigatoriosPendentes.slice(0, 4);
  const totalPendencias = camposObrigatoriosPendentes.length;
  const formularioPodeSalvar = totalPendencias === 0 && form.formState.isValid;

  const irParaPendencia = useCallback((pendencia: CampoObrigatorioPendente) => {
    const secao = document.getElementById(`step-${pendencia.stepId}`);
    if (secao) {
      secao.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    window.setTimeout(() => {
      if (pendencia.campo === 'b601_pecas_validas') {
        const incompleta = dadosB601.pecas.find(peca => obterPendenciaPecaB601(peca));
        const alvo = document.getElementById(incompleta ? `peca-b601-${incompleta.idLocal}` : 'adicionar-peca-b601');
        alvo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        alvo?.focus({ preventScroll: true });
        return;
      }
      if (pendencia.campo === 'b602_pecas_validas') {
        const primeiraPecaIncompleta = pecasB602.find(peca => !pecaB602EstaCompleta(peca));
        const idAlvo = primeiraPecaIncompleta
          ? `peca-b602-${primeiraPecaIncompleta.idLocal}`
          : 'adicionar-peca-b602';
        const alvo = document.getElementById(idAlvo);
        alvo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        alvo?.focus({ preventScroll: true });
        return;
      }

      form.setFocus(pendencia.campo);
    }, 250);
  }, [dadosB601.pecas, form, pecasB602]);

  // Seções dinâmicas baseadas no tipo de exame
  const examSections = useMemo(() => {
    if (!tipoExameSelecionado) return [];
    return getSectionsForExame(tipoExameSelecionado.codigo);
  }, [tipoExameSelecionado]);

  const solicitanteId = form.watch('solicitante_id');
  const b601LocalUf = form.watch('b601_local_uf');
  const b602LocalUf = form.watch('b602_local_uf');
  useEffect(() => {
    if (tipoExameSelecionado?.codigo !== 'B-602') return;

    const orgaoGdl = metadadosIntegracaoGdl?.dadosSolicitacao?.orgao.trim();
    if (orgaoGdl) {
      form.setValue('b602_solicitante_nome', orgaoGdl, { shouldValidate: false });
      return;
    }

    if (!solicitanteId) {
      form.setValue('b602_solicitante_nome', '', { shouldValidate: false });
      return;
    }

    const solicitante = solicitantes.find(s => s.id === solicitanteId);
    if (solicitante) {
      form.setValue('b602_solicitante_nome', solicitante.nome, { shouldValidate: false });
    }
  }, [form, metadadosIntegracaoGdl, solicitanteId, solicitantes, tipoExameSelecionado?.codigo]);

  useEffect(() => {
    const prefixo = tipoExameSelecionado?.codigo === 'B-601' ? 'b601' : tipoExameSelecionado?.codigo === 'B-602' ? 'b602' : null;
    if (!prefixo) return;

    const ufAtual = prefixo === 'b601' ? b601LocalUf : b602LocalUf;
    if (ufAtual?.trim()) return;

    form.setValue(`${prefixo}_local_uf`, 'PR', { shouldValidate: true, shouldDirty: false });
  }, [b601LocalUf, b602LocalUf, form, tipoExameSelecionado?.codigo]);

  const handleNovo = useCallback(() => {
    setEditingRep(null);
    setError(null);
    setErroSalvamento(null);
    setSuccess(null);
    setMostrarPlaceholders(false);
    setTemplatesVinculados([]);
    setCamposPreenchidosGdl(new Set());
    setOrigensSolicitacaoGdl([]);
    setPecasB602([]);
    setDadosB601(criarDadosB601());
    setDadosI801(criarDadosI801());
    raizB601Ref.current = {};
    raizI801Ref.current = {};
    setErroB601(null);
    setEditandoPecaB601(false);
    setMetadadosIntegracaoGdl(null);
    form.reset(emptyForm());
    setSubmitting(false);
    setShowForm(true);
    document.body.style.pointerEvents = '';
  }, [form]);

  const handleConsultarGdl = () => {
    setRepInicialGdl(null);
    handleNovo();
    setGdlModalOpen(true);
  };

  const handleSelecionarRepGdl = (rep: MinhaRepGdl) => {
    handleNovo();
    setRepInicialGdl({ numero: rep.numero, ano: rep.ano, naturezaExame: rep.naturezaExame });
    setGdlListaModalOpen(false);
    setGdlModalOpen(true);
  };

  useEffect(() => {
    const estado: unknown = location.state;
    if (!estado || typeof estado !== 'object' || !('importarGdl' in estado)) return;
    const entrada: unknown = estado.importarGdl;
    if (!entrada || typeof entrada !== 'object' || !('numero' in entrada) || !('ano' in entrada)
      || typeof entrada.numero !== 'string' || !/^\d+$/.test(entrada.numero)
      || typeof entrada.ano !== 'string' || !/^\d{4}$/.test(entrada.ano)) return;
    handleNovo();
    setRepInicialGdl({ numero: entrada.numero, ano: entrada.ano, naturezaExame: 'naturezaExame' in entrada && typeof entrada.naturezaExame === 'string' ? entrada.naturezaExame : undefined });
    setGdlModalOpen(true);
    navigate('/reps', { replace: true, state: null });
  }, [location.state, navigate, handleNovo]);

  const handleIdentificarPlaceholders = () => {
    handleNovo();
    setMostrarPlaceholders(true);
  };

  const handleCancelar = () => {
    setShowForm(false);
    setEditingRep(null);
    setMostrarPlaceholders(false);
    setGdlModalOpen(false);
    form.reset(emptyForm());
    setTemplatesVinculados([]);
    setCamposPreenchidosGdl(new Set());
    setOrigensSolicitacaoGdl([]);
    setPecasB602([]);
    setDadosB601(criarDadosB601());
    setDadosI801(criarDadosI801());
    raizB601Ref.current = {};
    raizI801Ref.current = {};
    setErroB601(null);
    setEditandoPecaB601(false);
    setMetadadosIntegracaoGdl(null);
    setError(null);
    setErroSalvamento(null);
    setSuccess(null);
    setSubmitting(false);
    document.body.style.pointerEvents = '';
  };


  const handleSolicitarCancelamento = () => {
    if (tipoExameSelecionado?.codigo === 'B-601' && (form.formState.isDirty || editandoPecaB601)
      && !window.confirm('Descartar as alterações não salvas da REP?')) return;
    handleCancelar();
  };
  const handleEditar = useCallback(async (rep: REP) => {
    setEditingRep(rep);
    setError(null);
    setErroSalvamento(null);
    setSuccess(null);

    let templateId = '';
    if (rep.tipo_exame_id) {
      try {
        const r = await window.ipcAPI.laudo.findByRepId(rep.id);
        if (r.success && r.data && r.data.template_id) {
          templateId = r.data.template_id;
        }
      } catch (erro) {
        window.ipcAPI.logWarning('rep', `Não foi possível identificar o template atual: ${mensagemErro(erro, 'erro inesperado')}`);
      }

      try {
        const templatesResp = await window.ipcAPI.template.findByTipoExame(rep.tipo_exame_id);
        if (templatesResp.success && templatesResp.data) {
          const ordenados = [...(templatesResp.data as TemplateResumo[])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
          setTemplatesVinculados(ordenados);
        } else {
          setTemplatesVinculados([]);
        }
      } catch {
        setTemplatesVinculados([]);
      }
    } else {
      setTemplatesVinculados([]);
    }

    // Parse campos_especificos via service registry

    const tipo = tiposExame.find(t => t.id === rep.tipo_exame_id);
    let especificos = deserializeCamposEspecificos(tipo?.codigo ?? '', rep.campos_especificos);
    setErroB601(null);
    setEditandoPecaB601(false);
    setDadosB601(criarDadosB601());
    raizB601Ref.current = {};
    setDadosI801(criarDadosI801());
    raizI801Ref.current = {};
    if (tipo?.codigo === 'B-601') {
      try {
        const carregado = lerDadosB601(rep.campos_especificos);
        setDadosB601(carregado.dados);
        raizB601Ref.current = carregado.raiz;
        especificos = { ...especificos, b601_estado_pecas: JSON.stringify(carregado.dados) };
      } catch (falha: unknown) {
        setErroB601(mensagemErro(falha, 'Não foi possível ler os dados B-601.'));
      }
    }
    if (tipo?.codigo === 'I-801') {
      try {
        const carregado = lerDadosI801(rep.campos_especificos);
        setDadosI801(carregado.dados);
        raizI801Ref.current = carregado.raiz;
      } catch (falha: unknown) {
        setError(mensagemErro(falha, 'Não foi possível ler os dados I-801.'));
      }
    }
    setPecasB602(tipo?.codigo === 'B-602' ? extrairPecasB602(rep.campos_especificos) : []);
    const metadadosGdl = ['B-601', 'B-602', 'I-801'].includes(tipo?.codigo ?? '') ? extrairMetadadosIntegracaoGdl(rep.campos_especificos) : null;
    setMetadadosIntegracaoGdl(metadadosGdl);
    setOrigensSolicitacaoGdl(metadadosGdl?.dadosSolicitacao?.origensDisponiveis ?? []);

    editLoadRef.current = true;

    form.reset({
      ...emptyForm(),
      ...especificos,
      numero: rep.numero,
      solicitante_id: rep.solicitante_id || '',
      tipo_exame_id: rep.tipo_exame_id || '',
      template_id: templateId,
      data_requisicao: rep.data_requisicao?.split('T')[0] || '',
      tipo_solicitacao: rep.tipo_solicitacao || '',
      numero_documento: rep.numero_documento || '',
      data_documento: rep.data_documento?.split('T')[0] || '',
      autoridade_solicitante: rep.autoridade_solicitante || '',
      data_acionamento: rep.data_acionamento || '',
      data_chegada: rep.data_chegada || '',
      data_saida: rep.data_saida || '',
      local_fato: rep.local_fato || '',
      latitude: rep.latitude != null ? String(rep.latitude) : '',
      longitude: rep.longitude != null ? String(rep.longitude) : '',
      observacoes: rep.observacoes || '',
    });
    // Armazenar toggles originais para aviso ao desmarcar
    const toggleKeys = ['b602_cartuchos_toggle', 'b602_estojos_toggle', 'b602_armas_toggle'];
    const origToggles: Record<string, string> = {};
    for (const key of toggleKeys) {
      origToggles[key] = especificos?.[key as keyof typeof especificos] as string || 'off';
    }
    togglesOriginaisRef.current = origToggles;

    // Snapshot dos dados de arma para detecção de mudança
    try {
      const rawJson = rep.campos_especificos ? JSON.parse(rep.campos_especificos) : null;
      const armasRaw = rawJson?.b602?.armas;
      armasSnapshotRef.current = armasRaw ? JSON.parse(JSON.stringify(armasRaw)) : null;
    } catch {
      armasSnapshotRef.current = null;
    }

    setShowForm(true);
  }, [form, tiposExame]);

  const handleDelete = useCallback((rep: REP) => {
    setDeleteDialogRep(rep);
    setErroExclusao(null);
    setSenhaExclusao('');
    setSenhaExclusaoErro('');
    setExclusaoExigeSenha(rep.status === 'Concluído' && repsComLaudo.has(rep.id));
    setDeleteDialogOpen(true);
  }, [repsComLaudo]);

  const handleDialogoExclusaoAberto = (aberto: boolean) => {
    if (excluindo) return;
    if (!aberto) {
      setSenhaExclusao('');
      setSenhaExclusaoErro('');
    }
    setDeleteDialogOpen(aberto);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteDialogRep || excluindo) return;
    if (exclusaoExigeSenha && (emEsperaSenha || !senhaExclusao)) return;
    setExcluindo(true);
    try {
      setErroExclusao(null);
      setSenhaExclusaoErro('');
      const id = deleteDialogRep.id;
      // A senha é conferida pelo main junto da exclusão.
      const r = await (exclusaoExigeSenha ? window.ipcAPI.rep.delete(id, senhaExclusao) : window.ipcAPI.rep.delete(id));
      if (exclusaoExigeSenha) iniciarEsperaSenha(r.esperaMs);
      if (r.success) {
        setSenhaExclusao('');
        await carregarREPs();
        setDeleteDialogOpen(false);
        setDeleteDialogRep(null);
      } else if (r.senhaRecusada) {
        setExclusaoExigeSenha(true);
        setSenhaExclusaoErro(r.error || 'Senha incorreta.');
      } else {
        setErroExclusao(r.error || 'Erro ao excluir REP');
      }
    } catch {
      setErroExclusao('Erro ao excluir REP');
    } finally {
      setExcluindo(false);
    }
  };

  /** Falha de ação iniciada em uma linha: o alerta fica no topo da lista, que pode estar fora da vista. */
  const informarErroLista = useCallback((mensagem: string) => {
    setError(mensagem);
    toast.error(mensagem);
  }, []);

  const handlePreviewRep = useCallback(async (rep: REP) => {
    setNumeroRepPreview(rep.numero);
    try {
      setPreviewLoading(true);
      setError(null);

      const rRep = await window.ipcAPI.rep.findById(rep.id);
      if (!rRep.success || !rRep.data) {
        informarErroLista('Erro ao carregar dados da REP');
        return;
      }
      const repData = rRep.data;

      let solicitanteNome = '';
      let tipoExameNome = '';
      let tipoExameCodigo = '';
      if (repData.solicitante_id) {
        const s = solicitantes.find(s => s.id === repData.solicitante_id);
        if (s) solicitanteNome = s.nome;
      }
      if (repData.tipo_exame_id) {
        const t = tiposExame.find(t => t.id === repData.tipo_exame_id);
        if (t) {
          tipoExameNome = t.nome;
          tipoExameCodigo = t.codigo;
        }
      }

      const tipoExameHeader = tipoExameCodigo
        ? `${tipoExameCodigo} - ${tipoExameNome || ''}`
        : tipoExameNome || '-';

      const repHeaderTemplate = `<p style="text-align:right">{{data_atual}}</p>\n<p style="text-align:right">FLS. {{pagina}}/{{totalPaginas}}</p>`;
      const { html: headerTemplate } = buildHeaderTemplate(repHeaderTemplate, {
        data_atual: new Date().toLocaleDateString('pt-BR'),
      });

      let html = buildRepHtml(repData, solicitanteNome, tipoExameNome);
      html = html.replace('</h2>', `</h2>\n<p style="font-size:14px;color:#555;margin-top:0;margin-bottom:16px">Tipo de exame: ${tipoExameHeader}</p>`);

      const margins = await getMargens();
      const titulo = obterNomeArquivoRep(repData.numero || 'sem-numero', 'pdf');
      const result = await window.ipcAPI.template.previewPDF(html, margins, headerTemplate || undefined, titulo);

      if (result.success && result.data) {
        const byteChars = atob(result.data);
        const byteNums = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
        const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/pdf' });
        if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
        const url = URL.createObjectURL(blob);
        setPreviewBlobUrl(url);
        setPreviewOpen(true);
      } else {
        informarErroLista(result.error || 'Erro ao gerar PDF da REP');
      }
    } catch (e: unknown) {
      informarErroLista('Erro ao gerar preview: ' + mensagemErro(e, 'Erro desconhecido'));
    } finally {
      setPreviewLoading(false);
    }
  }, [informarErroLista, solicitantes, tiposExame, previewBlobUrl]);

  const handleCriarLaudo = useCallback((rep: REP) => {
    setCriarLaudoRep(rep);
    setCriarLaudoTipoExameId(rep.tipo_exame_id || '');
    setCriarLaudoTemplateId('');
    setCriarLaudoTemplates([]);
    setCriarLaudoSubmitting(false);
    setErroCriarLaudo(null);
    setCriarLaudoOpen(true);

    if (rep.tipo_exame_id) {
      (async () => {
        const r = await window.ipcAPI.template.findByTipoExame(rep.tipo_exame_id!);
        if (r.success && r.data) {
          const ordenados = [...(r.data as TemplateResumo[])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
          setCriarLaudoTemplates(ordenados);
          const codigoExame = tiposExame.find(tipo => tipo.id === rep.tipo_exame_id)?.codigo;
          const templatePadrao = obterTemplatePadraoIntegrado(codigoExame, ordenados);
          if (templatePadrao) setCriarLaudoTemplateId(templatePadrao.id);
        }
      })();
    }
  }, [tiposExame]);

  const handleCriarLaudoConfirmar = async () => {
    if (!criarLaudoRep || !criarLaudoTemplateId || criandoLaudoRef.current) return;
    criandoLaudoRef.current = true;
    let laudoCriado = false;

    try {
      setCriarLaudoSubmitting(true);
      setErroCriarLaudo(null);
      if (!getLoggedUserId()) {
        setErroCriarLaudo('Usuário não autenticado. Faça login novamente.');
        return;
      }

      const r = await window.ipcAPI.laudo.create({
        rep_id: criarLaudoRep.id,
        template_id: criarLaudoTemplateId,
      });

      if (r.success) {
        laudoCriado = true;
        await carregarREPs();
        setCriarLaudoOpen(false);
        toast.success('Laudo criado com sucesso!');
      } else {
        setErroCriarLaudo(r.error || 'Erro ao criar laudo');
      }
    } catch (e: unknown) {
      setErroCriarLaudo((laudoCriado ? 'O laudo foi criado, mas houve falha ao concluir a operação: ' : 'Erro ao criar laudo: ') + mensagemErro(e, 'Erro desconhecido'));
    } finally {
      setCriarLaudoSubmitting(false);
      criandoLaudoRef.current = false;
    }
  };

  const handleCriarLaudoTipoExameChange = async (tipoExameId: string) => {
    setCriarLaudoTipoExameId(tipoExameId);
    setCriarLaudoTemplateId('');
    if (!tipoExameId) {
      setCriarLaudoTemplates([]);
      return;
    }
    const r = await window.ipcAPI.template.findByTipoExame(tipoExameId);
    if (r.success && r.data) {
      const ordenados = [...(r.data as TemplateResumo[])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      setCriarLaudoTemplates(ordenados);
      const codigoExame = tiposExame.find(tipo => tipo.id === tipoExameId)?.codigo;
      const templatePadrao = obterTemplatePadraoIntegrado(codigoExame, ordenados);
      if (templatePadrao) setCriarLaudoTemplateId(templatePadrao.id);
    } else {
      setCriarLaudoTemplates([]);
    }
  };

  const handleSalvar = form.handleSubmit(async (data) => {
    salvamentoConcluidoRef.current = false;
    if (editingRep?.campos_especificos && editingRep.tipo_exame_id !== data.tipo_exame_id) {
      const codigoAnterior = tiposExame.find(tipo => tipo.id === editingRep.tipo_exame_id)?.codigo;
      if ((codigoAnterior === 'B-601' || tipoExameSelecionado?.codigo === 'B-601')
        && !window.confirm('A troca do tipo de exame substituirá os dados específicos anteriores ao salvar. Continuar?')) return;
    }
    // Verificar toggles desmarcados
    if (editingRep) {
      const toggleKeys = ['b602_cartuchos_toggle', 'b602_estojos_toggle', 'b602_armas_toggle'];
      const desmarcados: string[] = [];
      for (const key of toggleKeys) {
        const original = togglesOriginaisRef.current[key] || 'off';
        const atual = (data as Record<string, string>)[key] || 'off';
        if (original === 'on' && atual === 'off') {
          desmarcados.push(key);
        }
      }
      if (desmarcados.length > 0) {
        // Verificar se existe laudo vinculado
        try {
          const r = await window.ipcAPI.laudo.findByRepId(editingRep.id);
          if (r.success && r.data) {
            setTogglesDesmarcados(desmarcados);
            dadosPendentesRef.current = data;
            setDialogoToggleAberto(true);
            setSubmitting(false);
            return;
          }
        } catch { /* prosseguir se não conseguir verificar */ }
      }

      // Verificar mudanças nos dados de arma
      if (tipoExameSelecionado?.codigo === 'B-602') {
        const armasToggle = (data as Record<string, string>)['b602_armas_toggle'] || 'off';
        if (armasToggle === 'on') {
          const serializado = serializeCamposEspecificos('B-602', data);
          const b602Data = serializado ? JSON.parse(serializado).b602 as Record<string, unknown> | undefined : undefined;
          const armasAtuais = (b602Data?.armas as Record<string, unknown>[]) || [];
          const armasOriginais = armasSnapshotRef.current;
          const armasMudaram = JSON.stringify(armasAtuais) !== JSON.stringify(armasOriginais);

          if (armasMudaram) {
            try {
              const r = await window.ipcAPI.laudo.findByRepId(editingRep.id);
              if (r.success && r.data) {
                dadosPendentesArmasRef.current = data;
                setDialogoArmasAlteradasAberto(true);
                setSubmitting(false);
                return;
              }
            } catch { /* prosseguir se não conseguir verificar */ }
          }
        }
      }
    }

    await executarSalvar(data);
  });

  const executarSalvar = async (data: REPFormData) => {
    if (salvandoRepRef.current) return;
    salvandoRepRef.current = true;
    try {
      setSuccess(null);
      setErroSalvamento(null);
      setSubmitting(true);

      const codigo = tipoExameSelecionado?.codigo;
      if (erroB601) throw new Error(erroB601);
      if (codigo === 'B-601' && (editandoPecaB601 || (!dadosB601.semPecas && (dadosB601.pecas.length === 0 || dadosB601.pecas.some(peca => obterPendenciaPecaB601(peca)))))) {
        throw new Error('Confirme as peças válidas ou declare ausência de itens antes de salvar.');
      }
      if (codigo === 'I-801' && dadosI801.pecas.length === 0) {
        throw new Error('Adicione ao menos uma peça I-801 antes de salvar.');
      }
      const apiData = prepareForApi(data, codigo, pecasB602, {
        dados: dadosI801,
        raiz: raizI801Ref.current,
        metadadosIntegracaoGdl,
      }, metadadosIntegracaoGdl, { dados: dadosB601, raiz: raizB601Ref.current });

      if (editingRep) {
        const r = await window.ipcAPI.rep.update(editingRep.id, apiData);
        if (r.success) {
          await carregarREPs();
          toast.success('REP atualizada com sucesso!');
          salvamentoConcluidoRef.current = true;
          if (codigo === 'B-601') handleCancelar();
          else setTimeout(() => handleCancelar(), 1200);
        } else {
          setErroSalvamento(r.error || 'Erro ao atualizar REP');
        }
      } else {
        const r = await window.ipcAPI.rep.create(apiData);
        if (r.success) {
          await carregarREPs();
          toast.success('REP criada com sucesso!');
          salvamentoConcluidoRef.current = true;
          if (codigo === 'B-601') handleCancelar();
          else setTimeout(() => handleCancelar(), 1200);
        } else {
          const erro = r.error || 'Erro ao criar REP';
          if (/^Já existe outra REP com o número /u.test(erro)) {
            setRepDuplicadaNumero(data.numero.trim());
          } else {
            setErroSalvamento(erro);
          }
        }
      }
    } catch (e: unknown) {
      setErroSalvamento(mensagemErro(e, 'Erro ao salvar REP'));
    } finally {
      setSubmitting(false);
      salvandoRepRef.current = false;
    }
  };

  const handleConfirmarDesmarcar = async () => {
    setDialogoToggleAberto(false);
    const data = dadosPendentesRef.current;
    if (data) {
      await executarSalvar(data);
    }
  };

  const handleConfirmarArmasAlteradas = async () => {
    setDialogoArmasAlteradasAberto(false);
    const data = dadosPendentesArmasRef.current;
    if (data) {
      // Salvar e depois sincronizar
      await executarSalvar(data);
      // Trigger sync no laudo vinculado
      if (editingRep) {
        try {
          const laudoResp = await window.ipcAPI.laudo.findByRepId(editingRep.id);
          if (laudoResp.success && laudoResp.data) {
            await window.ipcAPI.laudo.sincronizarSecoes(laudoResp.data.id);
          }
        } catch { /* ignora erro de sync */ }
      }
    }
  };

  const handleSalvarSolicitanteQC = async () => {
    setSolicitanteQCError(null);
    setSolicitanteQCErrors({});

    const validation = createSolicitanteSchema.safeParse(solicitanteQCFormData);
    if (!validation.success) {
      const fieldErrors: Partial<Record<keyof CreateSolicitanteInput, string>> = {};
      validation.error.issues.forEach((err) => {
        const field = err.path[0] as keyof CreateSolicitanteInput;
        fieldErrors[field] = err.message;
      });
      setSolicitanteQCErrors(fieldErrors);
      return;
    }

    try {
      setSolicitanteQCSubmitting(true);
      const r = await window.ipcAPI.solicitante.create(solicitanteQCFormData);
      if (r.success) {
        await carregarSolicitantes();
        if (r.data?.id) form.setValue('solicitante_id', r.data.id);
        setSolicitanteQCOpen(false);
        setSolicitanteQCFormData({ nome: '', tipo: '', endereco: '', telefone: '', email: '' });
      } else {
        setSolicitanteQCError(r.error || 'Erro ao criar solicitante');
      }
    } catch (e: unknown) {
      setSolicitanteQCError(mensagemErro(e, 'Erro ao criar solicitante'));
    } finally {
      setSolicitanteQCSubmitting(false);
    }
  };

  const handleSalvarTipoExameQC = async () => {
    setTipoExameQCError(null);

    if (!tipoExameQCFormData.codigo.trim()) {
      setTipoExameQCError('O código do exame no GDL é obrigatório.');
      return;
    }
    if (!tipoExameQCFormData.nome.trim()) {
      setTipoExameQCError('O nome do tipo de exame é obrigatório.');
      return;
    }

    try {
      setTipoExameQCSubmitting(true);
      const r = await window.ipcAPI.tipoExame.create(tipoExameQCFormData);
      if (r.success) {
        await carregarTiposExame();
        if (r.data?.id) form.setValue('tipo_exame_id', r.data.id);
        setTipoExameQCOpen(false);
        setTipoExameQCFormData({ codigo: '', nome: '', descricao: '' });
      } else {
        setTipoExameQCError(r.error || 'Erro ao criar tipo de exame');
      }
    } catch (e: unknown) {
      setTipoExameQCError(mensagemErro(e, 'Erro ao criar tipo de exame'));
    } finally {
      setTipoExameQCSubmitting(false);
    }
  };

  const getGdlFieldStyle = (fieldName: string): string => {
    return camposPreenchidosGdl.has(fieldName)
      ? 'bg-green-50 border-green-300 dark:bg-green-950/30 dark:border-green-800'
      : '';
  };

  const handleAplicarGdl = async (
    resultado: ResultadoImportacaoGdl,
    modo: 'substituir' | 'mesclar',
    pecasImportadasSelecionadas: PecaBalistica[],
  ) => {
    const novosPreenchidos = new Set<string>();
    const pecasAtuaisGdl = resultado.codigoExame === 'B-601' ? dadosB601.pecas : resultado.codigoExame === 'I-801' ? dadosI801.pecas : pecasB602;
    const substituirDadosGdl = modo === 'substituir'
      || !(formularioTemDadosRelevantesParaGdl(form.getValues(), pecasAtuaisGdl) || (resultado.codigoExame === 'B-601' && dadosB601.semPecas));
    const codigoExameGdl = resultado.codigoExame.trim().toUpperCase();
    if (resultado.codigoExame === 'B-601' && (erroB601 || editandoPecaB601)) {
      throw new Error(erroB601 || 'Confirme ou cancele a edição da peça antes de importar.');
    }

    const tipoExameGdl = tiposExame.find(
      tipo => normalizarCodigoExame(tipo.codigo) === normalizarCodigoExame(codigoExameGdl),
    );
    if (!tipoExameGdl) {
      setError(`O tipo de exame ${resultado.codigoExame} não está cadastrado localmente.`);
      return;
    }
    if (form.getValues('tipo_exame_id') && form.getValues('tipo_exame_id') !== tipoExameGdl.id) {
      setError(`A consulta retornou dados ${resultado.codigoExame}. Confirme a troca do tipo de exame antes de aplicar.`);
      return;
    }
    if (!tipoExameSelecionado) {
      form.setValue('tipo_exame_id', tipoExameGdl.id, { shouldValidate: true });
    }

    const valoresPadrao = emptyForm();
    setOrigensSolicitacaoGdl(resultado.camposEspecificos.dadosSolicitacao.origensDisponiveis);
    for (const [key, value] of Object.entries(resultado.camposGerais)) {
      const campo = key as CampoRep;
      const valorAtual = form.getValues(campo);
      const valorPadrao = valoresPadrao[campo];
      const campoSemDadoDoUsuario = !valorAtual || valorAtual === valorPadrao;
      const limpezaSelecionada = (key === 'observacoes' || key === 'data_requisicao')
        && resultado.camposVaziosConfirmados?.includes(key) && resultado.limpezasSelecionadas?.includes(key);
      if (limpezaSelecionada || (value && (substituirDadosGdl || campoSemDadoDoUsuario))) {
        const valorNormalizado = campo === 'numero' && typeof value === 'string'
          ? formatarNumeroREP(value)
          : value;
        form.setValue(campo, valorNormalizado, { shouldValidate: true });
      }
      if (value) {
        novosPreenchidos.add(key);
      }
    }

    if (['B-601', 'B-602', 'I-801'].includes(resultado.codigoExame) && !form.getValues('template_id')) {
      const respostaTemplates = await window.ipcAPI.template.findByTipoExame(tipoExameGdl.id);
      if (respostaTemplates.success && respostaTemplates.data) {
        const validacaoTemplates = esquemaTemplatesResumo.safeParse(respostaTemplates.data);
        const templates = [...(validacaoTemplates.success ? validacaoTemplates.data : [])]
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        const templatePadrao = obterTemplatePadraoIntegrado(codigoExameGdl, templates);
        if (templatePadrao) {
          setTemplatesVinculados(templates);
          form.setValue('template_id', templatePadrao.id, { shouldValidate: false });
        }
      }
    }

    await form.trigger();

    if (resultado.codigoExame === 'B-601') {
      const pecas = mesclarPecasBalisticaDoGdl(dadosB601.pecas, resultado.camposEspecificos.pecas, substituirDadosGdl, modo === 'substituir', pecasImportadasSelecionadas, true);
      raizB601Ref.current = { ...raizB601Ref.current, integracaoGdl: resultado.metadadosIntegracaoGdl ?? metadadosIntegracaoGdl };
      alterarDadosB601({ ...dadosB601, pecas, semPecas: pecas.length === 0 && dadosB601.semPecas });
    } else if (resultado.codigoExame === 'B-602') {
      setPecasB602(atuais => mesclarPecasB602DoGdl(atuais, resultado.camposEspecificos.pecas, substituirDadosGdl, modo === 'substituir', pecasImportadasSelecionadas));
    } else {
      const pecas = mesclarPecasBalisticaDoGdl(dadosI801.pecas, resultado.camposEspecificos.pecas, substituirDadosGdl, modo === 'substituir', pecasImportadasSelecionadas, true);
      setDadosI801({ pecas });
    }
    setMetadadosIntegracaoGdl(resultado.metadadosIntegracaoGdl ?? metadadosIntegracaoGdl);

    setCamposPreenchidosGdl(novosPreenchidos);
    const avisoFuncionamento = resultado.avisos.find(
      aviso => aviso.codigo === 'FUNCIONAMENTO_NAO_TESTADO_PADRAO',
    );
    if (avisoFuncionamento) {
      toast.info(avisoFuncionamento.mensagem, { duration: 12000 });
    }
    const avisosImportacao = resultado.avisos
      .filter(aviso => aviso.codigo !== 'FUNCIONAMENTO_NAO_TESTADO_PADRAO')
      // Já exibido na consulta; no formulário o seletor mostra as origens.
      .filter(aviso => !aviso.codigo.startsWith('MULTIPLOS_NUMEROS_'))
      .filter(aviso => !(resultado.codigoExame === 'B-601' && aviso.codigo === 'CAMPOS_B601_PARA_REVISAO'))
      .map(aviso => aviso.mensagem);
    if (avisosImportacao.length > 0) {
      setSuccess(avisosImportacao.join(' '));
      setTimeout(() => setSuccess(null), 12000);
    } else {
      setSuccess(null);
    }
  };

  const handleAplicarPecasGdl = (
    resultado: ResultadoImportacaoGdl,
    pecasRetornadasSelecionadas: PecaBalistica[],
    pecasImportadasSelecionadas: PecaBalistica[],
  ): void => {
    if (resultado.codigoExame !== tipoExameSelecionado?.codigo) {
      throw new Error('O exame consultado difere do formulário atual.');
    }
    if (resultado.codigoExame === 'B-601') {
      if (erroB601 || editandoPecaB601) throw new Error(erroB601 || 'Confirme ou cancele a edição da peça antes de importar.');
      const pecas = mesclarPecasBalisticaDoGdl(dadosB601.pecas, pecasRetornadasSelecionadas, true, true, pecasImportadasSelecionadas, true);
      raizB601Ref.current = { ...raizB601Ref.current, integracaoGdl: resultado.metadadosIntegracaoGdl ?? metadadosIntegracaoGdl };
      alterarDadosB601({ ...dadosB601, pecas, semPecas: pecas.length === 0 && dadosB601.semPecas });
    } else if (resultado.codigoExame === 'B-602') {
      const ids = new Set(pecasRetornadasSelecionadas.map(peca => peca.idLocal));
      const recebidas = resultado.camposEspecificos.pecas.filter(peca => ids.has(peca.idLocal));
      setPecasB602(atuais => mesclarPecasB602DoGdl(atuais, recebidas, true, true, pecasImportadasSelecionadas));
    } else {
      setDadosI801({ pecas: mesclarPecasBalisticaDoGdl(dadosI801.pecas, pecasRetornadasSelecionadas as PecaI801[], true, true, pecasImportadasSelecionadas, true) });
    }
    setMetadadosIntegracaoGdl(resultado.metadadosIntegracaoGdl ?? metadadosIntegracaoGdl);
    setSuccess('Seleção de peças do GDL aplicada ao formulário.');
    setTimeout(() => setSuccess(null), 5000);
  };

  const columnDefs = useMemo<DefinicaoColunaTabela<REP>[]>(() => [
    {
      accessorKey: 'data_requisicao',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Data de recebimento" />
      ),
      cell: ({ row }) => formatarDataBR(row.getValue('data_requisicao')),
    },
    {
      accessorKey: 'numero',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Nº REP" />
      ),
      cell: ({ row }) => <div className="font-medium">{row.getValue('numero')}<ReiterandoBadge centralizado numeroRep={row.original.numero} /></div>,
    },
    {
      id: 'solicitacao',
      accessorKey: 'numero_documento',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Solicitação" />
      ),
      cell: ({ row }) => (
        <div className="max-w-36 whitespace-normal break-words">
          <div className="font-medium">{row.original.tipo_solicitacao || '-'}</div>
          <div className="text-muted-foreground">{row.original.numero_documento || '-'}</div>
        </div>
      ),
    },
    {
      id: 'exame',
      accessorFn: (rep) => tiposExame.find(tipo => tipo.id === rep.tipo_exame_id)?.codigo,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Exame" />
      ),
      cell: ({ row }) => {
        const tipoExame = tiposExame.find(tipo => tipo.id === row.original.tipo_exame_id);
        return (
          <div className="max-w-48 whitespace-normal break-words">
            <div className="whitespace-nowrap font-medium">{tipoExame?.codigo || '-'}</div>
            <div className="text-muted-foreground">{tipoExame?.nome || '-'}</div>
          </div>
        );
      },
    },
    {
      id: 'tem_laudo',
      accessorFn: (row) => (repsComLaudo.has(row.id) ? 1 : 0),
      enableSorting: true,
      enableHiding: true,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Laudo" />
      ),
      cell: ({ row }) => {
        const temLaudo = repsComLaudo.has(row.original.id);
        return temLaudo
          ? <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50 dark:bg-green-950/30 dark:text-green-400 dark:border-green-800">Criado</Badge>
          : <Badge variant="destructive" className="gap-1"><AlertTriangle size={12} /> Sem Laudo</Badge>;
      },
    },
    {
      accessorKey: 'status',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      cell: ({ row }) => {
        const status = (row.getValue('status') as string) || 'Pendente';
        return <Badge variant="outline" className={obterClasseBadgeStatusLocal(status)}>{status}</Badge>;
      },
    },
    {
      id: 'actions',
      enableHiding: false,
      header: () => <span className="sr-only">Ações</span>,
      cell: ({ row }) => {
        const rep = row.original;
        const temLaudo = repsComLaudo.has(rep.id);
        return (
          <div className="flex justify-end gap-2">
            {!temLaudo && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleCriarLaudo(rep)}
                aria-label={`Criar laudo para REP ${rep.numero}`}
                title="Criar Laudo"
              >
                <FileText size={14} />
              </Button>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => handlePreviewRep(rep)} disabled={previewLoading} title="Visualizar PDF">
                  <Eye size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Visualizar PDF</TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="sm" onClick={() => { setTimelineRep(rep); setTimelineOpen(true); }} title="Histórico">
              <Clock size={14} />
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => setRepParaAtualizarGdl(rep)} aria-label={`Atualizar REP ${rep.numero} pelo GDL`} title="Atualizar pelo GDL">
                  <RefreshCw size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Atualizar pelo GDL</TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="sm" onClick={() => handleEditar(rep)} aria-label={`Editar REP ${rep.numero}`}>
              <Edit size={14} />
            </Button>
            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => handleDelete(rep)} aria-label={`Excluir REP ${rep.numero}`}>
              <Trash2 size={14} />
            </Button>
          </div>
        );
      },
    },
  ], [handleEditar, handleDelete, repsComLaudo, handleCriarLaudo, handlePreviewRep, previewLoading, tiposExame]);

  // Tabela sem form
  if (!showForm) {
    return (
      <TooltipProvider>

        <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Requisições (REPs)</h1>
            <p className="text-muted-foreground mt-1">Gerencie as requisições de exame pericial</p>
          </div>
        </div>

        {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error}</AlertDescription></Alert>}
        {success && <Alert variant="sucesso" className="mb-4"><AlertDescription>{success}</AlertDescription></Alert>}

        <Tabs value={tabFiltro} onValueChange={value => setTabFiltro(value as AbaReps)} className="w-full">
          <TabsList className="mb-4 flex h-auto w-full flex-wrap gap-3 bg-transparent p-0">
            {([
              ['ativas', 'Ativas'],
              ['pendentes', 'Pendentes'],
              ['em_andamento', 'Em andamento'],
              ['concluidas', 'Concluídas'],
              ['todas', 'Todas'],
            ] as const).map(([valor, titulo]) => {
              const aba = <TabsTrigger key={valor} value={valor} className={estiloAba(valor)}>
                {(valor !== 'ativas' && valor !== 'todas') || tabFiltro !== valor ? <span className={estiloPontoAba(valor)} /> : null}
                {titulo}<span className={estiloContagemAba(valor)}>{contagemReps[valor]}</span>
              </TabsTrigger>;
              if (valor !== 'ativas') return aba;
              return <Tooltip key={valor}>
                <TooltipTrigger asChild>{aba}</TooltipTrigger>
                <TooltipContent side="top">Inclui REPs com status Pendente ou Em Andamento.</TooltipContent>
              </Tooltip>;
            })}
          </TabsList>
        </Tabs>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Lista de REPs</CardTitle>
                <CardDescription>{repsFiltradas.length} registro(s)</CardDescription>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  onClick={handleNovo}
                  className="flex w-full items-center gap-2 sm:w-auto"
                >
                  <Plus size={16} />
                  Nova REP
                </Button>
                <Button
                  onClick={handleConsultarGdl}
                  className="flex w-full items-center gap-2 bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-700 dark:hover:bg-sky-600 sm:w-auto"
                  title="Consultar e importar dados de REP do GDL"
                >
                  <Network size={16} />
                  Importar do GDL
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setGdlListaModalOpen(true)}
                  className="flex w-full items-center gap-2 sm:w-auto"
                  title="Listar REPs do perito no GDL"
                >
                  <List size={16} />
                  Listar REPs
                </Button>
                <Button
                  variant="outline"
                  onClick={handleIdentificarPlaceholders}
                  className="flex w-full items-center gap-2 sm:w-auto"
                  title="Exibir o placeholder correspondente a cada campo da REP"
                >
                  <Eye size={16} />
                  Identificar placeholders
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filtroDashboard.size > 0 && <div className="mb-4 flex items-center justify-between rounded-md border border-primary/20 bg-accent/60 p-3 text-sm"><span>Filtro aplicado pelo dashboard.</span><Button variant="outline" size="sm" onClick={() => navigate('/reps')}>Limpar filtro</Button></div>}
            {loading ? (
              <div className="text-center py-8 text-muted-foreground">Carregando...</div>
            ) : (
              <DataTable
                columns={columnDefs}
                data={repsFiltradas}
                searchColumn="numero"
                searchPlaceholder="Buscar por REP, envolvido ou BO..."
              />
            )}
          </CardContent>
        </Card>

        <Dialog open={criarLaudoOpen} onOpenChange={aberto => { if (!criandoLaudoRef.current) setCriarLaudoOpen(aberto); }}>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Criar Laudo — REP {criarLaudoRep?.numero}
              </DialogTitle>
              <DialogDescription>
                Selecione o tipo de exame e o template para criar o laudo desta REP.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label htmlFor="criar-laudo-tipo-exame">Tipo de Exame</Label>
                <Select
                  disabled={criarLaudoSubmitting}
                  value={criarLaudoTipoExameId}
                  onValueChange={handleCriarLaudoTipoExameChange}
                >
                  <SelectTrigger id="criar-laudo-tipo-exame">
                    <SelectValue placeholder="Selecione o tipo de exame..." />
                  </SelectTrigger>
                  <SelectContent>
                    {tiposExame.map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.codigo} - {t.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="criar-laudo-template">Template</Label>
                <Select
                  disabled={criarLaudoSubmitting || !criarLaudoTipoExameId || criarLaudoTemplates.length === 0}
                  value={criarLaudoTemplateId}
                  onValueChange={setCriarLaudoTemplateId}
                >
                  <SelectTrigger id="criar-laudo-template">
                    <SelectValue placeholder={
                      !criarLaudoTipoExameId
                        ? 'Selecione um tipo de exame'
                        : criarLaudoTemplates.length === 0
                          ? 'Nenhum template disponível'
                          : 'Selecione um template'
                    } />
                  </SelectTrigger>
                  <SelectContent>
                    {criarLaudoTemplates.map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {erroCriarLaudo && <Alert variant="destructive"><AlertDescription>{erroCriarLaudo}</AlertDescription></Alert>}
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setCriarLaudoOpen(false)} disabled={criarLaudoSubmitting}>
                Cancelar
              </Button>
              <Button
                onClick={handleCriarLaudoConfirmar}
                disabled={!criarLaudoTemplateId || criarLaudoSubmitting}
                className="flex items-center gap-2"
              >
                <Plus size={16} />
                {criarLaudoSubmitting ? 'Criando...' : 'Criar Laudo'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Diálogo de aviso ao desmarcar toggles */}
        <Dialog open={dialogoToggleAberto} onOpenChange={setDialogoToggleAberto}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Atenção: seção será removida do laudo</DialogTitle>
              <DialogDescription asChild>
                <div className="space-y-2">
                  <p className="text-sm">
                    Desmarcar{' '}
                    {togglesDesmarcados.map((t) => {
                      const labels: Record<string, string> = {
                        'b602_cartuchos_toggle': '"Possui Cartuchos?"',
                        'b602_estojos_toggle': '"Possui Estojos?"',
                        'b602_armas_toggle': '"Possui Arma(s)?"',
                      };
                      return <strong key={t}>{labels[t] || t}</strong>;
                    }).reduce((acc, el, i) => {
                      if (i === 0) return [el as React.ReactNode];
                      if (i < togglesDesmarcados.length - 1) return [...(acc as React.ReactNode[]), ', ' as React.ReactNode, el as React.ReactNode];
                      return [...(acc as React.ReactNode[]), ' e ' as React.ReactNode, el as React.ReactNode];
                    }, [] as React.ReactNode[])}
                    {' '}removerá a seção/bloco correspondente do laudo. Edições manuais nessa seção serão perdidas.
                  </p>
                </div>
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogoToggleAberto(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleConfirmarDesmarcar}>
                Continuar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Diálogo de aviso ao alterar dados de arma */}
        <Dialog open={dialogoArmasAlteradasAberto} onOpenChange={setDialogoArmasAlteradasAberto}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Os dados de arma foram alterados</DialogTitle>
              <DialogDescription asChild>
                <div className="space-y-2">
                  <p className="text-sm">
                    As seções correspondentes no laudo serão reescritas conforme o template.
                    Edições manuais no conteúdo das subseções de arma serão perdidas — os dados sempre refletem a REP atual.
                  </p>
                </div>
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogoArmasAlteradasAberto(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleConfirmarArmasAlteradas}>
                Continuar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={deleteDialogOpen} onOpenChange={handleDialogoExclusaoAberto}>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Excluir REP
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Ao excluir a REP de nº <span className="font-semibold text-foreground">{deleteDialogRep?.numero}</span> o laudo vinculado também será excluído automaticamente.
              </DialogDescription>
            </DialogHeader>
            <div className="pt-2 text-sm text-muted-foreground">
              Esta ação não pode ser desfeita.
            </div>
            {exclusaoExigeSenha && (
              <div className="space-y-3">
                <Alert variant="destructive">
                  <AlertDescription>
                    O laudo vinculado está concluído ou entregue. A exclusão requer autenticação.
                  </AlertDescription>
                </Alert>
                <div className="space-y-2">
                  <Label htmlFor="senha-exclusao-rep">Digite sua senha para confirmar a exclusão</Label>
                  <Input
                    id="senha-exclusao-rep"
                    type="password"
                    placeholder="••••••••"
                    value={senhaExclusao}
                    onChange={e => { setSenhaExclusao(e.target.value); setSenhaExclusaoErro(''); }}
                    onKeyDown={e => { if (e.key === 'Enter') void handleDeleteConfirm(); }}
                    disabled={excluindo}
                    autoFocus
                  />
                  {senhaExclusaoErro && <MensagemCurta>{senhaExclusaoErro}</MensagemCurta>}
                  {textoEsperaSenha && <MensagemCurta className="font-medium tabular-nums">{textoEsperaSenha}</MensagemCurta>}
                </div>
              </div>
            )}
            {erroExclusao && <Alert variant="destructive"><AlertDescription>{erroExclusao}</AlertDescription></Alert>}
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => handleDialogoExclusaoAberto(false)} disabled={excluindo}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={handleDeleteConfirm}
                disabled={excluindo || (exclusaoExigeSenha && (emEsperaSenha || !senhaExclusao))}
                className="flex items-center gap-2"
              >
                <Trash2 size={16} />
                {excluindo ? 'Excluindo...' : 'Excluir'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

      {timelineRep && (
        <RepTimelineDialog
          open={timelineOpen}
          onOpenChange={setTimelineOpen}
          repId={timelineRep.id}
          repNumero={timelineRep.numero}
        />
      )}

      {/* Preview PDF da REP */}
      <Dialog open={previewOpen} onOpenChange={(open) => {
        if (!open && previewBlobUrl) {
          URL.revokeObjectURL(previewBlobUrl);
          setPreviewBlobUrl('');
        }
        setPreviewOpen(open);
      }}>
        <DialogContent className="max-w-[90vw] w-[1000px] h-[95vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Pré-visualização da REP (PDF)
              <ReiterandoBadge numeroRep={numeroRepPreview} />
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 bg-slate-100 dark:bg-slate-800">
            {previewLoading ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                Gerando PDF...
              </div>
            ) : (
              <iframe
                src={previewBlobUrl}
                className="w-full h-full border-0"
                title="Preview PDF"
              />
            )}
          </div>
          <div className="p-4 border-t flex justify-end gap-2 bg-background">
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Fechar</Button>
          </div>
        </DialogContent>
      </Dialog>
      <GdlMinhasRepsModal
        open={gdlListaModalOpen}
        onOpenChange={setGdlListaModalOpen}
        onSelecionar={handleSelecionarRepGdl}
        onConfigurarCredenciais={() => {
          setGdlListaModalOpen(false);
          navigate('/gdl-config', { state: { focarListagemGdl: true } });
        }}
      />
      <AtualizarRepGdlDialog
        open={repParaAtualizarGdl !== null}
        repId={repParaAtualizarGdl?.id ?? null}
        onOpenChange={aberto => { if (!aberto) setRepParaAtualizarGdl(null); }}
        onConcluida={(resultado) => {
          void carregarREPs();
          toast.success(resultado.camposAtualizados === 0 && resultado.pecasAtualizadas === 0 && resultado.laudoReconciliado
            ? 'Estrutura do laudo reconciliada com os dados locais.'
            : 'REP atualizada com as informações do GDL.');
        }}
      />
      </div>
      </TooltipProvider>
    );
  }

  // Modo formulário
  return (
    <TooltipProvider>
      {showForm && tipoExameSelecionado?.codigo === 'B-601' && <ProtecaoCadastroB601
        pendente={form.formState.isDirty || editandoPecaB601} salvando={submitting}
        salvar={async () => { salvamentoConcluidoRef.current = false; await handleSalvar(); return salvamentoConcluidoRef.current; }}
        erro={() => error || (editandoPecaB601 ? 'Confirme ou cancele a edição da peça antes de salvar.' : null)} />}
      <div className="container mx-auto p-4 md:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Requisições (REPs)</h1>
          <p className="text-muted-foreground mt-1">Gerencie as requisições de exame pericial</p>
        </div>
        <Button variant="outline" onClick={handleSolicitarCancelamento} className="flex items-center gap-2 w-full sm:w-auto">
          <ArrowLeft size={16} /> Voltar à lista
        </Button>
      </div>

      {showForm && (
        <RepStepper
          form={form}
          tipoExameId={tipoExameId}
          tipoExameSelecionado={tipoExameSelecionado}
          repNumero={form.watch('numero')}
          repModo={editingRep ? 'editar' : 'nova'}
          tipoExameNome={
            tipoExameSelecionado
              ? `${tipoExameSelecionado.codigo} - ${tipoExameSelecionado.nome}`
              : undefined
          }
          showForm={showForm}
          pecasB602={pecasB602}
          dadosB601={dadosB601}
        >
          <Card className="flex-1 min-w-0">
            <CardHeader>
              <div className="flex justify-between items-start gap-4">
                <div className="space-y-1">
                  <CardTitle>
                    {editingRep
                      ? `Editar REP ${editingRep.numero}`
                      : 'Nova Requisição de Exame Pericial'}
                    <ReiterandoBadge numeroRep={form.watch('numero')} />
                  </CardTitle>
                  <CardDescription>
                    Campos marcados com <span className="font-semibold">*</span> são obrigatórios.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setGdlModalOpen(true)}
                    className="flex items-center gap-1"
                    title="Consultar dados de REP no GDL"
                  >
                    <Network size={14} />
                    GDL
                  </Button>
                  <Button
                    variant={mostrarPlaceholders ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setMostrarPlaceholders(!mostrarPlaceholders)}
                    className="flex items-center gap-1"
                  >
                    <Eye size={14} />
                    Placeholders
                  </Button>
                  <Button variant="ghost" size="sm" onClick={handleSolicitarCancelamento} aria-label="Fechar formulário">
                    <X size={18} />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form
                  onSubmit={handleSalvar}
                >
                  {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
                  {success && <Alert variant="sucesso"><AlertDescription>{success}</AlertDescription></Alert>}
                  <div className="space-y-8">
                    {/* ============================================ */}
                    {/* SEÇÃO 1: Dados da Solicitação */}
                    {/* ============================================ */}
                    <RepStepSection stepId="dados-solicitacao">
                      <div className="flex items-center gap-2 mb-2">
                        <FileText size={16} className="text-primary" />
                        <h3 className="text-lg font-semibold">Dados da Solicitação</h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                          <FormField
                            control={form.control}
                            name="numero"
                            render={({ field }) => (
                              <FormItem>
                                <LabelWithPlaceholder field="numero" mostrar={mostrarPlaceholders}>Nº da REP *<HelpIcon text="O ano deve conter os 4 dígitos, exemplo: 2026." /></LabelWithPlaceholder>
                                <FormControl>
                                  <Input
                                    className={getGdlFieldStyle('numero')}
                                    placeholder="000.000-2026"
                                    value={field.value}
                                    onChange={e => field.onChange(formatarNumeroREP(e.target.value))}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                        <div>
                          <FormField
                            control={form.control}
                            name="data_requisicao"
                            render={({ field }) => (
                              <FormItem>
                                <LabelWithPlaceholder field="data_requisicao" mostrar={mostrarPlaceholders}>Data de recebimento *</LabelWithPlaceholder>
                                <FormControl>
                                  <Input type="date" className={getGdlFieldStyle('data_requisicao')} {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                        <div>
                          {metadadosIntegracaoGdl?.dadosSolicitacao?.orgao ? (
                            <FormItem>
                              <LabelWithPlaceholder field="solicitante_id" mostrar={mostrarPlaceholders}>Solicitante</LabelWithPlaceholder>
                              <Input value={metadadosIntegracaoGdl.dadosSolicitacao.orgao} readOnly className="bg-green-50 border-green-300 dark:bg-green-950/30 dark:border-green-800" />
                            </FormItem>
                          ) : (
                            <FormField
                              control={form.control}
                              name="solicitante_id"
                              render={({ field }) => (
                                <FormItem>
                                  <LabelWithPlaceholder field="solicitante_id" mostrar={mostrarPlaceholders}>Solicitante <ClipboardPen size={14} className="inline cursor-pointer text-muted-foreground hover:text-primary" onClick={(e) => { e.stopPropagation(); e.preventDefault(); setSolicitanteQCOpen(true); }} /></LabelWithPlaceholder>
                                  <Select value={field.value} onValueChange={field.onChange}>
                                    <FormControl>
                                      <SelectTrigger><SelectValue placeholder="Selecione o órgão..." /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {solicitantes.map(s => (
                                        <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          )}
                        </div>
                        <div className="space-y-2">
                          <FormLabel>Responsável/Contato</FormLabel>
                          <Input
                            value={metadadosIntegracaoGdl?.dadosSolicitacao?.responsavel
                              || (form.watch('solicitante_id') ? (solicitantes.find(s => s.id === form.watch('solicitante_id'))?.tipo || '—') : '—')}
                            readOnly
                            className={metadadosIntegracaoGdl?.dadosSolicitacao?.responsavel
                              ? 'bg-green-50 border-green-300 dark:bg-green-950/30 dark:border-green-800'
                              : 'bg-muted text-muted-foreground cursor-default'}
                          />
                        </div>
                        <div>
                          <FormField
                            control={form.control}
                            name="autoridade_solicitante"
                            render={({ field }) => (
                              <FormItem>
                                <LabelWithPlaceholder field="autoridade_solicitante" mostrar={mostrarPlaceholders}>Autoridade Solicitante</LabelWithPlaceholder>
                                <FormControl>
                                  <Input placeholder="Nome da autoridade" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                        <div>
                          <FormField
                            control={form.control}
                            name="tipo_solicitacao"
                            render={({ field }) => (
                                <FormItem>
                                  <LabelWithPlaceholder field="tipo_solicitacao" mostrar={mostrarPlaceholders}>Tipo de Solicitação *<HelpIcon text="Selecione uma origem cadastrada na REP ou escolha um tipo para preenchimento manual." /></LabelWithPlaceholder>
                                  <TipoSolicitacaoSelect
                                    valor={field.value}
                                    numeroDocumento={valoresFormulario.numero_documento}
                                    origensGdl={origensSolicitacaoGdl}
                                    valorVeioDoGdl={metadadosIntegracaoGdl?.origemInicial === 'gdl'}
                                    className={getGdlFieldStyle('tipo_solicitacao')}
                                    onValorChange={field.onChange}
                                    onNumeroDocumentoChange={numero => {
                                      form.setValue('numero_documento', numero, { shouldValidate: true, shouldDirty: true });
                                    }}
                                  />
                                  <FormMessage />
                                </FormItem>
                              )}
                          />
                        </div>
                        <div>
                          <FormField
                            control={form.control}
                            name="numero_documento"
                            render={({ field }) => (
                              <FormItem>
                                <LabelWithPlaceholder field="numero_documento" mostrar={mostrarPlaceholders}>Nº da Solicitação *<HelpIcon text="Número do ofício ou documento que originou a solicitação" /></LabelWithPlaceholder>
                                <FormControl>
                                  <Input placeholder="Requisição nº" className={getGdlFieldStyle('numero_documento')} {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                        <div>
                          <FormField
                            control={form.control}
                            name="data_documento"
                            render={({ field }) => (
                              <FormItem>
                                <LabelWithPlaceholder field="data_documento" mostrar={mostrarPlaceholders}>Data do Documento</LabelWithPlaceholder>
                                <FormControl>
                                  <Input type="date" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                        <div>
                          <FormField
                            control={form.control}
                            name="tipo_exame_id"
                            render={({ field }) => (
                              <FormItem>
                                <LabelWithPlaceholder field="tipo_exame_id" mostrar={mostrarPlaceholders}>Tipo de Exame <ClipboardPen size={14} className="inline cursor-pointer text-muted-foreground hover:text-primary" onClick={(e) => { e.stopPropagation(); e.preventDefault(); setTipoExameQCOpen(true); }} /></LabelWithPlaceholder>
                                <Select value={field.value} onValueChange={field.onChange}>
                                  <FormControl>
                                    <SelectTrigger><SelectValue placeholder="Selecione o exame..." /></SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {tiposExame.map(t => (
                                      <SelectItem key={t.id} value={t.id}>{t.codigo} - {t.nome}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                        <div>
                          <FormField
                            control={form.control}
                            name="template_id"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Template<HelpIcon text="Selecione 'Não definido' para não criar o laudo automaticamente." /></FormLabel>
                                <Select
                                  disabled={!tipoExameId || templatesVinculados.length === 0}
                                  value={field.value || undefined}
                                  onValueChange={valor => { if (valor) field.onChange(valor); }}
                                >
                                  <FormControl>
                                    <SelectTrigger>
                                      <SelectValue placeholder={
                                        !tipoExameId
                                          ? 'Selecione um tipo de exame'
                                          : 'Selecione um template'
                                      } />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {templatesVinculados.map(t => (
                                      <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>

                      <div className="mt-4">
                        <FormField
                          control={form.control}
                          name="observacoes"
                          render={({ field }) => (
                            <FormItem>
                              <LabelWithPlaceholder field="observacoes" mostrar={mostrarPlaceholders}>Quesito Aberto</LabelWithPlaceholder>
                              <FormControl>
                                <Textarea placeholder="Quesito aberto da REP..." rows={3} className={getGdlFieldStyle('observacoes')} {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </RepStepSection>

                    {/* ============================================ */}
                    {/* SEÇÕES DINÂMICAS: Campos Específicos */}
                    {/* ============================================ */}
                    {erroB601 && <Alert variant="destructive"><AlertDescription className="space-y-2">
                      <p>{erroB601} O salvamento está bloqueado para preservar o original.</p>
                      <Button type="button" variant="outline" onClick={() => {
                        if (!window.confirm('Descartar os dados específicos inválidos desta REP e iniciar o cadastro B-601 vazio? O descarte só será gravado ao salvar a REP.')) return;
                        raizB601Ref.current = {};
                        setErroB601(null);
                        alterarDadosB601(criarDadosB601());
                      }}>Descartar dados inválidos e refazer cadastro</Button>
                    </AlertDescription></Alert>}
                    {examSections.map(s => (
                      <RepStepSection key={s.id} stepId={`section-${s.id}`}>
                        <div className="flex items-center gap-2 mb-2">
                          <s.icon size={16} className="text-primary" />
                          <h3 className="text-lg font-semibold">{s.label}</h3>
                        </div>
                        <s.component
                          form={form}
                          mostrarPlaceholders={mostrarPlaceholders}
                          pecasB602={pecasB602}
                          dadosB601={dadosB601}
                          dadosI801={dadosI801}
                          onPecasB602Change={setPecasB602}
                          onDadosB601Change={alterarDadosB601}
                          onDadosI801Change={setDadosI801}
                          onEdicaoPecaB601Change={alterarEdicaoPecaB601}
                          onRevisarPecasGdl={() => setGdlPecasModalOpen(true)}
                          camposPreenchidosGdl={camposPreenchidosGdl}
                          investigacaoGdl={metadadosIntegracaoGdl?.dadosInvestigacao}
                        />
                      </RepStepSection>
                    ))}
                  </div>

                  {totalPendencias > 0 && (
                    <Alert variant="atencao" className="mt-6">
                      <AlertDescription className="space-y-3">
                        <p>
                          Preencha os campos obrigatórios para liberar o botão {editingRep ? 'Atualizar REP' : 'Criar REP'}.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {resumoPendencias.map((pendencia) => (
                            <Button
                              key={pendencia.campo}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-amber-300 bg-white/80 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-900/40"
                              onClick={() => irParaPendencia(pendencia)}
                            >
                              {pendencia.label}
                            </Button>
                          ))}
                          {totalPendencias > resumoPendencias.length && (
                            <span className="inline-flex items-center rounded-md border border-amber-300 px-3 py-1 text-sm dark:border-amber-700">
                              +{totalPendencias - resumoPendencias.length} pendente(s)
                            </span>
                          )}
                        </div>
                        <div>
                          <Button
                            type="button"
                            variant="link"
                            className="h-auto p-0 text-amber-900 dark:text-amber-100"
                            onClick={() => irParaPendencia(camposObrigatoriosPendentes[0])}
                          >
                            Ir para o primeiro campo pendente
                          </Button>
                        </div>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-6 mt-4">
                    {erroSalvamento && (
                      <Alert variant="destructive" className="sm:w-auto sm:flex-1">
                        <AlertDescription>{erroSalvamento}</AlertDescription>
                      </Alert>
                    )}
                    {totalPendencias > 0 && (
                      <p className="sm:mr-auto text-sm text-muted-foreground">
                        Faltam {totalPendencias} campo(s) obrigatório(s) para continuar.
                      </p>
                    )}
                    <Button variant="outline" type="button" onClick={handleSolicitarCancelamento}>Cancelar</Button>
                    <Button type="submit" disabled={submitting || !formularioPodeSalvar} className="flex items-center gap-2">
                      <Plus size={16} /> {submitting ? 'Salvando...' : editingRep ? 'Atualizar' : 'Criar'} REP
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </RepStepper>
      )}
    </div>

      {/* Quick-create Solicitante Dialog */}
      <Dialog open={solicitanteQCOpen} onOpenChange={setSolicitanteQCOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Novo Solicitante</DialogTitle>
            <DialogDescription>
              Preencha as informações para cadastrar um novo solicitante.
            </DialogDescription>
          </DialogHeader>
          <SolicitanteFormFields
            formData={solicitanteQCFormData}
            onChange={setSolicitanteQCFormData}
            errors={solicitanteQCErrors}
            error={solicitanteQCError}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setSolicitanteQCOpen(false);
                setSolicitanteQCError(null);
                setSolicitanteQCErrors({});
                setSolicitanteQCFormData({ nome: '', tipo: '', endereco: '', telefone: '', email: '' });
              }}
              disabled={solicitanteQCSubmitting}
            >
              Cancelar
            </Button>
            <Button onClick={handleSalvarSolicitanteQC} disabled={solicitanteQCSubmitting}>
              {solicitanteQCSubmitting ? 'Criando...' : 'Criar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick-create Tipo Exame Dialog */}
      <Dialog open={tipoExameQCOpen} onOpenChange={setTipoExameQCOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Novo Tipo de Exame</DialogTitle>
            <DialogDescription>
              Preencha as informações para criar um novo tipo de exame.
            </DialogDescription>
          </DialogHeader>
          <TipoExameFormFields
            formData={tipoExameQCFormData}
            onChange={setTipoExameQCFormData}
            error={tipoExameQCError}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setTipoExameQCOpen(false);
                setTipoExameQCError(null);
                setTipoExameQCFormData({ codigo: '', nome: '', descricao: '' });
              }}
              disabled={tipoExameQCSubmitting}
            >
              Cancelar
            </Button>
            <Button onClick={handleSalvarTipoExameQC} disabled={tipoExameQCSubmitting}>
              {tipoExameQCSubmitting ? 'Criando...' : 'Criar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <GdlConsultaModal
        open={gdlModalOpen}
        repInicial={repInicialGdl}
        tipoExameAtualId={form.getValues('tipo_exame_id')}
        onDefinirTipo={(tipoId, numero, ano) => {
          const tipo = tiposExame.find(item => item.id === tipoId);
          if (!tipo) return;
          form.setValue('tipo_exame_id', tipoId, { shouldValidate: true });
          if (!form.getValues('numero')) form.setValue('numero', formatarNumeroREP(`${numero}/${ano}`));
        }}
        onOpenChange={aberto => {
          setGdlModalOpen(aberto);
          if (!aberto) setRepInicialGdl(null);
        }}
        onAplicar={handleAplicarGdl}
        temDadosExistentes={formularioTemDadosRelevantesParaGdl(valoresFormulario, tipoExameSelecionado?.codigo === 'B-601' ? dadosB601.pecas : tipoExameSelecionado?.codigo === 'I-801' ? dadosI801.pecas : pecasB602) || (tipoExameSelecionado?.codigo === 'B-601' && dadosB601.semPecas)}
        pecasB602={pecasB602}
        pecasB601={dadosB601.pecas}
        pecasI801={dadosI801.pecas}
        onConfigurarCredenciais={() => {
          setGdlModalOpen(false);
          navigate('/gdl-config');
        }}
      />
      <AtualizarRepGdlDialog
        open={repParaAtualizarGdl !== null}
        repId={repParaAtualizarGdl?.id ?? null}
        onOpenChange={aberto => { if (!aberto) setRepParaAtualizarGdl(null); }}
        onConcluida={(resultado) => {
          void carregarREPs();
          toast.success(resultado.camposAtualizados === 0 && resultado.pecasAtualizadas === 0 && resultado.laudoReconciliado
            ? 'Estrutura do laudo reconciliada com os dados locais.'
            : 'REP atualizada com as informações do GDL.');
        }}
      />
      <GdlPecasModal
        open={gdlPecasModalOpen}
        onOpenChange={setGdlPecasModalOpen}
        numeroRepCompleto={valoresFormulario.numero}
        codigoExame={tipoExameSelecionado?.codigo === 'B-601' ? 'B-601' : tipoExameSelecionado?.codigo === 'I-801' ? 'I-801' : 'B-602'}
        pecasAtuais={tipoExameSelecionado?.codigo === 'B-601' ? dadosB601.pecas : tipoExameSelecionado?.codigo === 'I-801' ? dadosI801.pecas : pecasB602}
        onAplicar={handleAplicarPecasGdl}
      />
      <AlertDialog open={repDuplicadaNumero !== null} onOpenChange={(open) => {
        if (!open) setRepDuplicadaNumero(null);
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Número de REP já cadastrado</AlertDialogTitle>
            <AlertDialogDescription>
              Já existe uma REP cadastrada com o número <strong>{repDuplicadaNumero}</strong>.
              Verifique a lista de REPs ou informe um número diferente antes de continuar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setRepDuplicadaNumero(null)}>
              Entendi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </TooltipProvider>
  );
};

function ProtecaoCadastroB601({ pendente, salvando, salvar, erro }: { pendente: boolean; salvando: boolean; salvar: () => Promise<boolean>; erro: () => string | null }) {
  useRegistrarAlteracoesPendentes('cadastro-rep-b601', { pendente, salvando, verificar: () => pendente, salvar, erro });
  return null;
}
