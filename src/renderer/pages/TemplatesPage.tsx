import { renumerarTabelasHtml } from '@/lib/numeracao-tabelas';
import { criarIndicadoresSecaoHtml } from '@/lib/indicadores-secao';
import { calcularNumeracaoSecoes } from '@shared/utils/numeracao-secoes';
import { ehAgrupamentoB601, possuiComplementoB601 } from '@shared/utils/b601-descricao-agrupada';
import { atualizarFotosColetaTemplateB601, gerarPreviaColetaTemplateB601, juntarComplementoB601, lerEdicaoComplementoB601, montarEdicaoComplementoB601, obterBlocosColetaTemplateB601, separarComplementoB601 } from '@/components/template/b601-complemento.utils';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import type { Editor as TinyMceEditorInstance } from 'tinymce';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { prepararHtmlPreviaSeguro } from '@/lib/html-previa-segura';
import { lerUsuarioSessao } from '@/lib/usuario-sessao';
import { obterFormasPerito, type FormaTratamentoLaudo } from '@/lib/perito-tratamento';
import {
  Plus, Search, Edit, Trash2, Copy, ArrowLeft,
  FileText, Layers, Eye, LayoutGrid, List, Upload,
  Image as ImageIcon, Download,
  Baseline,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PlaceholderContextMenu } from '@/components/editor/PlaceholderContextMenu';
import { TinyMceEditor } from '@/components/editor/TinyMceEditor';
import { criarHtmlFigura, URL_FIGURA_DUMMY } from '@shared/figura/html';
import { converterPlaceholdersTextuais } from '@/lib/utils';
import { CHAVES_PLACEHOLDERS_REP } from '@/lib/indice-placeholders';
import { z } from 'zod';
import type { DefinicaoColunaTabela } from '@/components/data-table/data-table-features';
import { DataTable } from '@/components/data-table/data-table';
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header';
import { codigoExameParaFormulario } from '@shared/gdl/natureza-exame';
import { EXAM_MENU_REGISTRY, EXAM_TOGGLES } from '@/components/rep/exam-fields/index';
import { CAMPOS_ESPECIFICOS_PLACEHOLDERS } from '@/components/rep/exam-fields/placeholders';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ImportTemplateDialog } from '@/components/template/ImportTemplateDialog';
import { SecaoConfiguracaoTemplate } from '@/components/template/SecaoConfiguracaoTemplate';
import {
  getOpcoesRepeticaoTemplate,
  getTituloPadraoRepeticao,
  type DiagnosticoSecaoTemplate,
  type OpcaoSecaoPai,
  validarConfiguracaoSecaoTemplate,
} from '@/components/template/secao-configuracao-template.utils';
import { getMargens } from '@/lib/margens';
import { buildPdfHeaderConfig, montarCabecalhoPrimeiraPagina } from '@/lib/pdf-header';
import { limparIndicadoresCondicionais } from '@/lib/exportacao-placeholders';
import { lerConteudoAtualEditorLaudo } from '@/lib/sincronizacao-editor-laudo';

interface TemplateItem {
  id: string;
  nome: string;
  tipo_exame_id: string;
  descricao?: string;
  qtd_secoes: number;
  tipo_exame_nome?: string;
  tipo_exame_codigo?: string;
  created_at: string;
  origem?: 'integrado' | 'usuario' | 'importado' | 'clonado';
  chave_integrada?: string | null;
  versao_integrada?: number | null;
}

interface EstadoTemplateIntegrado {
  chave: string;
  versao: number;
  status: string;
  mensagem?: string;
}

function rotuloOrigemTemplate(template: TemplateItem): string | null {
  if (template.origem === 'integrado') return `Modelo laWdo · v${template.versao_integrada || 1}`;
  if (template.origem === 'importado') return 'Importado';
  if (template.origem === 'clonado') return 'Personalizado';
  return null;
}

interface TipoExameItem {
  id: string;
  codigo?: string;
  nome: string;
}

interface SecaoItem {
  id: string;
  template_id: string;
  nome: string;
  ordem: number;
  parent_id?: string | null;
  conteudo?: string;
  condicao?: string | null;
  repetir_para?: string | null;
  repetir_titulo?: string | null;
  ocultar_titulo?: number;
  contar_na_numeracao?: number;
}

interface TemplateForm {
  nome: string;
  tipo_exame_id: string;
  descricao: string;
}


interface SecaoForm {
  id?: string;
  chave_local: string;
  nome: string;
  parent_id?: string;
  conteudo: string;
  condicao?: string;
  repetir_para?: string;
  repetir_titulo?: string;
  ocultar_titulo?: boolean;
  contar_na_numeracao?: boolean;
}

type SecaoPreview = Pick<SecaoForm, 'id' | 'chave_local' | 'nome' | 'conteudo' | 'parent_id' | 'repetir_para' | 'repetir_titulo' | 'ocultar_titulo' | 'contar_na_numeracao'>;

const emptyTemplateForm = (): TemplateForm => ({
  nome: '', tipo_exame_id: '', descricao: '',
});

const emptySecaoForm = (): SecaoForm => ({
  chave_local: crypto.randomUUID(),
  nome: '',
  parent_id: '',
  conteudo: '',
  repetir_para: '',
  repetir_titulo: '',
});

function hydrateSecaoForm(row: SecaoItem, placeholderChaves: string[]): SecaoForm {
  return {
    id: row.id,
    chave_local: row.id,
    nome: row.nome,
    parent_id: row.parent_id || '',
    conteudo: row.conteudo ? limparIndicadoresCondicionais(converterPlaceholdersTextuais(row.conteudo, placeholderChaves, true)) : '',
    condicao: row.condicao || '',
    repetir_para: row.repetir_para || '',
    repetir_titulo: row.repetir_titulo || '',
    ocultar_titulo: row.ocultar_titulo === 1,
    contar_na_numeracao: row.contar_na_numeracao !== 0,
  };
}

function getSecaoVisual(secao: Pick<SecaoForm, 'repetir_para'>): string {
  if (ehAgrupamentoB601(secao.repetir_para) || secao.repetir_para === 'armas') {
    return 'border bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-900';
  }
  if (/^b601_pecas(?::\d+)?$/.test(secao.repetir_para || '')) {
    return 'border bg-amber-50/70 border-amber-300 dark:bg-amber-950/20 dark:border-amber-900';
  }

  return 'border bg-card/50 border-border';
}

function getSecaoRef(secao: Pick<SecaoForm, 'id' | 'chave_local'>): string {
  return secao.id || secao.chave_local;
}

function normalizarSecoesHierarquicas(secoesFonte: SecaoForm[]): SecaoForm[] {
  const secoes = secoesFonte.map(secao => ({ ...secao }));
  const pais = secoes.filter(secao => !secao.parent_id);
  const paisRefs = new Set(pais.map(getSecaoRef));
  const filhosPorPai = new Map<string, SecaoForm[]>();
  const raizesOrdenadas: SecaoForm[] = [];

  for (const secao of secoes) {
    if (!secao.parent_id) {
      raizesOrdenadas.push({ ...secao, parent_id: '' });
      continue;
    }

    if (!paisRefs.has(secao.parent_id)) {
      raizesOrdenadas.push({ ...secao, parent_id: '' });
      continue;
    }

    const filhos = filhosPorPai.get(secao.parent_id) || [];
    filhos.push(secao);
    filhosPorPai.set(secao.parent_id, filhos);
  }

  return raizesOrdenadas.flatMap((pai) => {
    const paiRef = getSecaoRef(pai);
    return [pai, ...(filhosPorPai.get(paiRef) || [])];
  });
}

function getBlocosSecoes(secoesFonte: SecaoForm[]) {
  const secoes = normalizarSecoesHierarquicas(secoesFonte);
  const blocos: Array<{ pai: SecaoForm; filhos: SecaoForm[] }> = [];

  for (const secao of secoes) {
    if (!secao.parent_id) {
      blocos.push({ pai: secao, filhos: [] });
      continue;
    }

    const bloco = blocos.find(({ pai }) => getSecaoRef(pai) === secao.parent_id);
    if (bloco) {
      bloco.filhos.push(secao);
    } else {
      blocos.push({ pai: { ...secao, parent_id: '' }, filhos: [] });
    }
  }

  return blocos;
}

function flattenBlocosSecoes(blocos: Array<{ pai: SecaoForm; filhos: SecaoForm[] }>): SecaoForm[] {
  return blocos.flatMap(({ pai, filhos }) => [pai, ...filhos]);
}

function moverSecaoHierarquica(
  secoesFonte: SecaoForm[],
  indiceVisual: number,
  direcao: 'up' | 'down',
): SecaoForm[] {
  const secoes = normalizarSecoesHierarquicas(secoesFonte);
  const secao = secoes[indiceVisual];
  if (!secao) return secoesFonte;

  if (!secao.parent_id) {
    const blocos = getBlocosSecoes(secoes);
    const indiceBloco = blocos.findIndex(({ pai }) => getSecaoRef(pai) === getSecaoRef(secao));
    const destino = direcao === 'up' ? indiceBloco - 1 : indiceBloco + 1;
    if (indiceBloco < 0 || destino < 0 || destino >= blocos.length) return secoes;
    const next = [...blocos];
    [next[indiceBloco], next[destino]] = [next[destino], next[indiceBloco]];
    return flattenBlocosSecoes(next);
  }

  const paiRef = secao.parent_id;
  const bloco = getBlocosSecoes(secoes).find(({ pai }) => getSecaoRef(pai) === paiRef);
  if (!bloco) return secoes;
  const indiceFilho = bloco.filhos.findIndex((filho) => getSecaoRef(filho) === getSecaoRef(secao));
  const destino = direcao === 'up' ? indiceFilho - 1 : indiceFilho + 1;
  if (indiceFilho < 0 || destino < 0 || destino >= bloco.filhos.length) return secoes;
  const filhos = [...bloco.filhos];
  [filhos[indiceFilho], filhos[destino]] = [filhos[destino], filhos[indiceFilho]];
  const blocos = getBlocosSecoes(secoes).map((item) =>
    getSecaoRef(item.pai) === paiRef ? { ...item, filhos } : item,
  );
  return flattenBlocosSecoes(blocos);
}

function podeMoverSecao(
  secoesFonte: SecaoForm[],
  indiceVisual: number,
  direcao: 'up' | 'down',
): boolean {
  const secoes = normalizarSecoesHierarquicas(secoesFonte);
  const secao = secoes[indiceVisual];
  if (!secao) return false;

  if (!secao.parent_id) {
    const blocos = getBlocosSecoes(secoes);
    const indiceBloco = blocos.findIndex(({ pai }) => getSecaoRef(pai) === getSecaoRef(secao));
    return direcao === 'up'
      ? indiceBloco > 0
      : indiceBloco >= 0 && indiceBloco < blocos.length - 1;
  }

  const bloco = getBlocosSecoes(secoes).find(({ pai }) => getSecaoRef(pai) === secao.parent_id);
  if (!bloco) return false;
  const indiceFilho = bloco.filhos.findIndex((filho) => getSecaoRef(filho) === getSecaoRef(secao));
  return direcao === 'up'
    ? indiceFilho > 0
    : indiceFilho >= 0 && indiceFilho < bloco.filhos.length - 1;
}

function reposicionarSecaoPorPai(
  secoesFonte: SecaoForm[],
  indiceVisual: number,
  novoParentId: string,
): SecaoForm[] {
  const secoes = normalizarSecoesHierarquicas(secoesFonte);
  const alvo = secoes[indiceVisual];
  if (!alvo) return secoesFonte;

  const alvoRef = getSecaoRef(alvo);
  const base = secoes
    .filter((secao) => getSecaoRef(secao) !== alvoRef)
    .map((secao) => (
      secao.parent_id === alvoRef
        ? { ...secao, parent_id: '' }
        : secao
    ));

  const atualizado: SecaoForm = {
    ...alvo,
    parent_id: novoParentId,
  };

  if (!novoParentId) {
    const indicePaiAntigo = alvo.parent_id
      ? base.findIndex((secao) => getSecaoRef(secao) === alvo.parent_id)
      : -1;
    let destino = base.length;
    if (indicePaiAntigo >= 0) {
      destino = indicePaiAntigo + 1;
      while (destino < base.length && base[destino].parent_id === alvo.parent_id) {
        destino += 1;
      }
    }

    return normalizarSecoesHierarquicas([
      ...base.slice(0, destino),
      { ...atualizado, parent_id: '' },
      ...base.slice(destino),
    ]);
  }

  const indiceNovoPai = base.findIndex((secao) => getSecaoRef(secao) === novoParentId && !secao.parent_id);
  if (indiceNovoPai < 0) {
    return normalizarSecoesHierarquicas([...base, { ...atualizado, parent_id: '' }]);
  }

  let destino = indiceNovoPai + 1;
  while (destino < base.length && base[destino].parent_id === novoParentId) {
    destino += 1;
  }

  return normalizarSecoesHierarquicas([
    ...base.slice(0, destino),
    atualizado,
    ...base.slice(destino),
  ]);
}

interface Placeholder {
  id: string;
  chave: string;
  descricao: string;
  categoria_id: string;
}

interface Categoria {
  id: string;
  label: string;
  icone: string;
  cor: string;
}

interface PlaceholderIpcData extends Partial<Placeholder> {
  id: string;
  chave: string;
}

interface PeritoSessaoData {
  nome?: string;
  name?: string;
  cargo?: string;
  role?: string;
  lotacao?: string;
  matricula?: string;
  forma_tratamento?: FormaTratamentoLaudo;
}

type TinymceWindow = Window & {
  tinymce?: {
    get: (id?: string) => TinyMceEditorInstance | null;
    activeEditor?: TinyMceEditorInstance | null;
  };
};

const obterEditorTinyMce = (editorId: string): TinyMceEditorInstance | null => (
  (window as TinymceWindow).tinymce?.get(editorId) ?? null
);

const obterEditorAtivoTinyMce = (): TinyMceEditorInstance | null => (
  (window as TinymceWindow).tinymce?.activeEditor ?? null
);

const obterMensagemErro = (erro: unknown, fallback: string): string => (
  erro instanceof Error && erro.message ? erro.message : fallback
);

const lerPeritoSessao = (): PeritoSessaoData => {
  const parsed = lerUsuarioSessao();
  if (!parsed) return {};
  return {
    nome: typeof parsed.nome === 'string' ? parsed.nome : undefined,
    name: typeof parsed.name === 'string' ? parsed.name : undefined,
    cargo: typeof parsed.cargo === 'string' ? parsed.cargo : undefined,
    role: typeof parsed.role === 'string' ? parsed.role : undefined,
    lotacao: typeof parsed.lotacao === 'string' ? parsed.lotacao : undefined,
    matricula: typeof parsed.matricula === 'string' ? parsed.matricula : undefined,
    forma_tratamento: parsed.forma_tratamento,
  };
};

const templateFormSchema = z.object({
  nome: z.string().min(1, 'Nome é obrigatório').max(200, 'Máximo 200 caracteres'),
  tipo_exame_id: z.string().min(1, 'Tipo de exame é obrigatório'),
  descricao: z.string().max(500, 'Máximo 500 caracteres').optional(),
});

function buildDummyFigureHtml(): string {
  const id = crypto.randomUUID();
  const src = URL_FIGURA_DUMMY;
  return criarHtmlFigura(src, id, '', true) + '<br>';
}

interface SortableSecaoTemplateItemProps {
  secao: SecaoForm;
  index: number;
  total: number;
  categorias: Categoria[];
  placeholders: Placeholder[];
  placeholderChaves: string[];
  exameMenuStructure: typeof EXAM_MENU_REGISTRY[string] | undefined;
  categoriaExameId: string;
  tipoExameCodigo?: string;
  exameToggles: typeof EXAM_TOGGLES[string] | undefined;
  opcoesSecaoPai: OpcaoSecaoPai[];
  opcoesRepeticao: Array<{ value: string; label: string }>;
  diagnosticos: DiagnosticoSecaoTemplate[];
  inserirPlaceholder: (editorId: string, chave: string) => void;
  updateSecao: (index: number, field: keyof SecaoForm, value: string | boolean | ((valorAtual: string) => string)) => void;
  handleMoveSecao: (index: number, direction: 'up' | 'down') => void;
  handleRemoveSecao: (index: number) => void;
  podeSubir: boolean;
  podeDescer: boolean;
  bloqueado: boolean;
}

const SortableSecaoTemplateItem: React.FC<SortableSecaoTemplateItemProps> = ({
  secao,
  index,
  total,
  categorias,
  placeholders,
  placeholderChaves,
  exameMenuStructure,
  categoriaExameId,
  tipoExameCodigo,
  exameToggles,
  opcoesSecaoPai,
  opcoesRepeticao,
  diagnosticos,
  inserirPlaceholder,
  updateSecao,
  handleMoveSecao,
  handleRemoveSecao,
  podeSubir,
  podeDescer,
  bloqueado,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `template-secao-sortable-${getSecaoRef(secao)}` });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };
  const temComplemento = possuiComplementoB601(secao.repetir_para);
  const partes = temComplemento ? separarComplementoB601(secao.conteudo) : { descricao: secao.conteudo, complemento: '' };
  const blocosColeta = obterBlocosColetaTemplateB601(secao.conteudo, secao.repetir_para || '');

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-lg p-4 space-y-3 ${getSecaoVisual(secao)} ${secao.parent_id ? 'ml-5' : ''}`}
    >
      <SecaoConfiguracaoTemplate
        secao={secao}
        index={index}
        total={total}
        tipoExameCodigo={tipoExameCodigo}
        exameToggles={exameToggles}
        opcoesSecaoPai={opcoesSecaoPai}
        opcoesRepeticao={opcoesRepeticao}
        placeholderChaves={placeholderChaves}
        diagnosticos={diagnosticos}
        podeSubir={podeSubir}
        podeDescer={podeDescer}
        bloqueado={bloqueado}
        dragHandleProps={{
          attributes: attributes as React.ButtonHTMLAttributes<HTMLButtonElement>,
          listeners: (listeners || {}) as React.ButtonHTMLAttributes<HTMLButtonElement>,
        }}
        onUpdateSecao={(field, value) => updateSecao(index, field, value)}
        onMoveSecao={direction => handleMoveSecao(index, direction)}
        onRemoveSecao={() => handleRemoveSecao(index)}
      />
      {ehAgrupamentoB601(secao.repetir_para) ? (
        <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{secao.repetir_para === 'b601_agrupados:105'
          ? 'Uma coluna por projétil, em quadros de até cinco. As características são preenchidas no laudo.'
          : 'Uma linha por estojo, reunindo todos os itens. As características são preenchidas no laudo.'}</p>
        <p className="text-xs text-muted-foreground">Prévia com cinco unidades. No laudo, a quantidade e a origem vêm da REP.</p>
        {blocosColeta.length ? blocosColeta.map((bloco, indiceBloco) => (
          <div key={bloco.origem} className="space-y-3">
            <div className="overflow-x-auto text-xs [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:p-2 [&_p]:my-2" dangerouslySetInnerHTML={{ __html: prepararHtmlPreviaSeguro(bloco.descricao) }} />
            <Label>Fotografias — {bloco.origem}</Label>
            <p className="text-xs text-muted-foreground">Edite as figuras e legendas neste quadro. Use o botão de inserir figura para adicionar espaços para imagens.</p>
            <TinyMceEditor key={`template-secao-${getSecaoRef(secao)}-fotos-${secao.repetir_para || 'unico'}-${indiceBloco}`} editorId={`template-secao-${getSecaoRef(secao)}-fotos-${indiceBloco}`} initialValue={bloco.fotos}
              onChange={html => updateSecao(index, 'conteudo', conteudoAtual => atualizarFotosColetaTemplateB601(conteudoAtual, bloco.origem, html))}
              agruparAlteracoes somenteLeitura={bloqueado} height={300} placeholder="Figuras e legendas..." placeholderChaves={placeholderChaves} autoConverterReservados={true} condToggles={exameToggles} />
          </div>
        )) : <div className="overflow-x-auto text-xs [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:p-2 [&_p]:my-2" dangerouslySetInnerHTML={{ __html: prepararHtmlPreviaSeguro(gerarPreviaColetaTemplateB601(secao.conteudo, secao.repetir_para || '')) }} />}
        </div>
      ) : <PlaceholderContextMenu
        editorId={`template-secao-${getSecaoRef(secao)}`}
        categorias={categorias}
        placeholders={placeholders}
        onInsertPlaceholder={inserirPlaceholder}
        exameMenuStructure={exameMenuStructure}
        exameCamposEspecificos={undefined}
        categoriaExameId={categoriaExameId}
      >
        <TinyMceEditor
          key={`template-secao-${getSecaoRef(secao)}-conteudo-${secao.repetir_para || 'unico'}`}
          editorId={`template-secao-${getSecaoRef(secao)}`}
          initialValue={partes.descricao}
          onChange={html => updateSecao(index, 'conteudo', conteudoAtual => temComplemento ? juntarComplementoB601(html, separarComplementoB601(conteudoAtual).complemento) : html)}
          agruparAlteracoes
          somenteLeitura={bloqueado}
          height={250}
          placeholder={`Conteúdo da seção "${secao.nome || '...'}"`}
          placeholderChaves={placeholderChaves}
          autoConverterReservados={true}
          condToggles={exameToggles}
        />
      </PlaceholderContextMenu>}
      {temComplemento && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>Conteúdo após a descrição</Label>
          </div>
          <p className="text-xs text-muted-foreground">Este conteúdo aparece uma vez, ao final da subseção. Use o botão de inserir figura para adicionar espaços para imagens.</p>
          <PlaceholderContextMenu editorId={`template-secao-${getSecaoRef(secao)}-complemento`} categorias={categorias} placeholders={placeholders} onInsertPlaceholder={inserirPlaceholder} exameMenuStructure={exameMenuStructure} categoriaExameId={categoriaExameId}>
            <TinyMceEditor key={`template-secao-${getSecaoRef(secao)}-complemento-${secao.repetir_para || 'unico'}`} editorId={`template-secao-${getSecaoRef(secao)}-complemento`} initialValue={partes.complemento}
              onChange={html => updateSecao(index, 'conteudo', conteudoAtual => juntarComplementoB601(separarComplementoB601(conteudoAtual).descricao, html))}
              agruparAlteracoes somenteLeitura={bloqueado} height={300} placeholder="Figuras, legendas e observações após a descrição..." placeholderChaves={placeholderChaves} autoConverterReservados={true} condToggles={exameToggles} />
          </PlaceholderContextMenu>
        </div>
      )}
    </div>
  );
};
export const TemplatesPage: React.FC = () => {
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroTipoExame, setFiltroTipoExame] = useState('');
  const [tiposExame, setTiposExame] = useState<TipoExameItem[]>([]);

  // Modo de edição
  const [editMode, setEditMode] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('table');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateForm, setTemplateForm] = useState<TemplateForm>(emptyTemplateForm);
  const [secoes, setSecoes] = useState<SecaoForm[]>([]);
  const [, setSecoesDb] = useState<SecaoItem[]>([]);
  const [editorMode, setEditorMode] = useState<'multi' | 'single'>('multi');
  const [singleEditorHtml, setSingleEditorHtml] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof TemplateForm, string>>>({});
  const [showPreview, setShowPreview] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [templateParaExportarId, setTemplateParaExportarId] = useState('');
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [sincronizacaoSecoesPendente, setSincronizacaoSecoesPendente] = useState<{
    templateId: string;
    secoes: SecaoForm[];
  } | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [placeholders, setPlaceholders] = useState<Placeholder[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [avisoIntegrados, setAvisoIntegrados] = useState<string | null>(null);

  const placeholderChaves = useMemo(
    () => Array.from(new Set([
      ...CHAVES_PLACEHOLDERS_REP,
      ...placeholders.map(p => p.chave),
      ...CAMPOS_ESPECIFICOS_PLACEHOLDERS.map(p => p.chave),
    ])),
    [placeholders],
  );
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const carregarTemplates = useCallback(async () => {
    try {
      setLoading(true);
      const r = await window.ipcAPI.template.findAll();
      if (r.success) setTemplates(r.data || []);
      else toast.error(r.error);
    } catch (e: unknown) {
      toast.error(obterMensagemErro(e, 'Erro ao carregar templates'));
    } finally {
      setLoading(false);
    }
  }, []);

  const carregarTiposExame = useCallback(async () => {
    const r = await window.ipcAPI.tipoExame.findAllSemFiltroStatus();
    if (r.success) setTiposExame(r.data || []);
  }, []);

  const carregarPlaceholders = useCallback(async () => {
    const rCat = await window.ipcAPI.categoria.findAll();
    if (rCat.success && rCat.data) {
      setCategorias(rCat.data);
    }
    const r = await window.ipcAPI.placeholder.findAll();
    if (r.success && r.data) {
      setPlaceholders((r.data as PlaceholderIpcData[]).map((p) => ({
        ...p,
        descricao: p.descricao || '',
        categoria_id: p.categoria_id || '',
      })));
    }
  }, []);

  const carregarEstadoIntegrados = useCallback(async () => {
    const resposta = await window.ipcAPI.template.statusIntegrados();
    if (!resposta.success || !Array.isArray(resposta.data)) return;
    const falhas = (resposta.data as EstadoTemplateIntegrado[]).filter(item => item.status === 'falha' || item.status === 'indisponivel');
    setAvisoIntegrados(falhas.length ? falhas.map(item => item.mensagem || `Template ${item.chave} indisponível`).join(' ') : null);
  }, []);

  useEffect(() => {
    carregarTemplates();
    carregarTiposExame();
    carregarPlaceholders();
    carregarEstadoIntegrados();
  }, [carregarTemplates, carregarTiposExame, carregarPlaceholders, carregarEstadoIntegrados]);

  const tipoExameCodigo = useMemo(() => {
    if (!templateForm.tipo_exame_id) return '';
    const codigo = tiposExame.find(t => t.id === templateForm.tipo_exame_id)?.codigo || '';
    return codigoExameParaFormulario(codigo);
  }, [templateForm.tipo_exame_id, tiposExame]);

  const categoriaExameId = useMemo(() => (
    tipoExameCodigo ? `cat-exam-${tipoExameCodigo}` : ''
  ), [tipoExameCodigo]);

  const exameMenuStructure = useMemo(() => {
    if (!categoriaExameId) return undefined;
    const codigo = categoriaExameId.replace('cat-exam-', '');
    return EXAM_MENU_REGISTRY[codigo];
  }, [categoriaExameId]);

  const exameToggles = useMemo(() => {
    if (!tipoExameCodigo) return undefined;
    return EXAM_TOGGLES[tipoExameCodigo];
  }, [tipoExameCodigo]);

  const secoesOrdenadas = useMemo(() => normalizarSecoesHierarquicas(secoes), [secoes]);

  const opcoesSecaoPai = useMemo<OpcaoSecaoPai[]>(() => (
    secoesOrdenadas
      .map((secao, index) => ({ secao, index }))
      .filter(({ secao }) => !secao.parent_id)
      .map(({ secao, index }) => ({
        value: getSecaoRef(secao),
        label: secao.nome.trim() || `Seção ${index + 1}`,
      }))
  ), [secoesOrdenadas]);

  const opcoesRepeticao = useMemo(() => (
    getOpcoesRepeticaoTemplate(tipoExameCodigo)
  ), [tipoExameCodigo]);

  const diagnosticosSecoes = useMemo(() => (
    Object.fromEntries(
      secoesOrdenadas.map((secao) => [
        getSecaoRef(secao),
        validarConfiguracaoSecaoTemplate(secao, tipoExameCodigo),
      ]),
    ) as Record<string, DiagnosticoSecaoTemplate[]>
  ), [secoesOrdenadas, tipoExameCodigo]);

  const buildSingleHtmlFromSecoes = useCallback((secoesFonte: SecaoForm[]) => {
    const secoesNormalizadas = normalizarSecoesHierarquicas(secoesFonte);
    if (secoesNormalizadas.length === 0) {
      return `
        <div data-template-empty="true" style="padding:12px;border:1px dashed #bbb;border-radius:8px;color:#666;">
          Nenhuma seção definida. Volte para o modo multi-editor para adicionar seções.
        </div>
      `;
    }

    return secoesNormalizadas
      .map((sec, index) => {
        const nomeRaw = (sec.nome || '').trim();
        const nome = nomeRaw
          ? (/^(?:se[cç]ão\b|\d+[\s.\-:]|[a-zA-Z][.\-:]\s|[IVXLCDM]+[.\-:]\s)/i.test(nomeRaw)
            ? nomeRaw
            : `Seção ${index + 1}: ${nomeRaw}`)
          : `Seção ${index + 1}`;
        const conteudo = possuiComplementoB601(sec.repetir_para)
          ? montarEdicaoComplementoB601(sec.conteudo, sec.repetir_para || '')
          : sec.conteudo?.trim() || '<p>&nbsp;</p>';
        const secId = getSecaoRef(sec);

        return `
          <section data-template-secao="true" data-secao-index="${index}" data-secao-id="${secId}" style="margin-bottom:16px;border:1px solid #d9d9d9;border-radius:8px;overflow:hidden;">
            <div contenteditable="false" data-template-secao-header="true" style="background:#f5f5f5;padding:8px 12px;border-bottom:1px solid #d9d9d9;font-weight:600;">
              ${nome}${criarIndicadoresSecaoHtml({ ocultarTitulo: sec.ocultar_titulo, contarNaNumeracao: sec.contar_na_numeracao })}
            </div>
            <div data-template-secao-content="true" style="padding:8px 4px;">
              ${conteudo}
            </div>
          </section>
        `;
      })
      .join('\n');
  }, []);

  const parseSingleHtmlToSecoes = useCallback((singleHtml: string, secoesBase: SecaoForm[]) => {
    if (!singleHtml || secoesBase.length === 0) return secoesBase;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(singleHtml, 'text/html');
      const sectionNodes = Array.from(doc.querySelectorAll('section[data-template-secao="true"]'));
      if (sectionNodes.length === 0) return secoesBase;

      const contentBySecao = new Map<string, string>();
      sectionNodes.forEach(node => {
        const secaoId = node.getAttribute('data-secao-id');
        const contentNode = node.querySelector('[data-template-secao-content="true"]') as HTMLElement | null;
        const secao = secoesBase.find(item => getSecaoRef(item) === secaoId);
        if (secao && contentNode) {
          contentBySecao.set(getSecaoRef(secao), possuiComplementoB601(secao.repetir_para)
            ? lerEdicaoComplementoB601(contentNode, secao.conteudo, secao.repetir_para || '')
            : (contentNode.innerHTML || '').trim() || '<p>&nbsp;</p>');
        }
      });

      return secoesBase.map(s => ({
        ...s,
        conteudo: contentBySecao.get(getSecaoRef(s)) ?? s.conteudo,
      }));
    } catch {
      return secoesBase;
    }
  }, []);

  const sincronizarSecoesPersistidas = useCallback(async (templateId: string, secoesBase: SecaoForm[]): Promise<boolean> => {
    const resposta = await window.ipcAPI.template.findSecoes(templateId);
    if (!resposta.success || !Array.isArray(resposta.data)) return false;

    setSecoesDb(resposta.data);
    const secoesSincronizadas = normalizarSecoesHierarquicas(resposta.data.map((secao: SecaoItem, indice: number) => ({
      ...hydrateSecaoForm(secao, placeholderChaves),
      chave_local: secoesBase[indice]?.chave_local || secao.id,
    })));
    setSecoes(secoesSincronizadas);
    setSingleEditorHtml(buildSingleHtmlFromSecoes(secoesSincronizadas));
    setSincronizacaoSecoesPendente(null);
    return true;
  }, [buildSingleHtmlFromSecoes, placeholderChaves]);

  const obterConteudoEditor = useCallback((editorId: string, alternativa: string): string => {
    const editor = obterEditorTinyMce(editorId);
    return editor ? lerConteudoAtualEditorLaudo(editor) : alternativa;
  }, []);

  const obterSecoesAtuais = useCallback((): SecaoForm[] => {
    if (editorMode === 'single') {
      const html = obterConteudoEditor('template-single-editor', singleEditorHtml);
      return normalizarSecoesHierarquicas(parseSingleHtmlToSecoes(html, secoes));
    }

    return normalizarSecoesHierarquicas(secoes.map(secao => {
      const referencia = getSecaoRef(secao);
      let conteudo = secao.conteudo;
      const blocos = obterBlocosColetaTemplateB601(conteudo, secao.repetir_para || '');
      for (const [indiceBloco, bloco] of blocos.entries()) {
        const fotos = obterConteudoEditor(`template-secao-${referencia}-fotos-${indiceBloco}`, bloco.fotos);
        conteudo = atualizarFotosColetaTemplateB601(conteudo, bloco.origem, fotos);
      }

      if (!ehAgrupamentoB601(secao.repetir_para)) {
        const partes = separarComplementoB601(conteudo);
        const descricao = obterConteudoEditor(`template-secao-${referencia}`, partes.descricao);
        conteudo = possuiComplementoB601(secao.repetir_para)
          ? juntarComplementoB601(descricao, partes.complemento)
          : descricao;
      }

      if (possuiComplementoB601(secao.repetir_para)) {
        const partes = separarComplementoB601(conteudo);
        const complemento = obterConteudoEditor(`template-secao-${referencia}-complemento`, partes.complemento);
        conteudo = juntarComplementoB601(partes.descricao, complemento);
      }

      return conteudo === secao.conteudo ? secao : { ...secao, conteudo };
    }));
  }, [editorMode, obterConteudoEditor, parseSingleHtmlToSecoes, secoes, singleEditorHtml]);

  const handleEditorModeChange = useCallback((nextMode: 'multi' | 'single') => {
    if (submitting) return;
    if (nextMode === editorMode) return;
    const secoesAtuais = obterSecoesAtuais();
    if (nextMode === 'single') {
      setSecoes(secoesAtuais);
      setSingleEditorHtml(buildSingleHtmlFromSecoes(secoesAtuais));
      setEditorMode('single');
      return;
    }

    setSecoes(secoesAtuais);
    setSingleEditorHtml(buildSingleHtmlFromSecoes(secoesAtuais));
    setEditorMode('multi');
  }, [buildSingleHtmlFromSecoes, editorMode, obterSecoesAtuais, submitting]);

  const inserirPlaceholder = (editorId: string, chave: string) => {
    const editor = obterEditorTinyMce(editorId);
    if (editor) {
      editor.execCommand('insertPlaceholder', false, { chave });
    }
  };

  const inserirDummyNoEditor = () => {
    if (submitting) return;
    const activeEditor = obterEditorAtivoTinyMce();
    if (!activeEditor) {
      toast.error('Selecione o editor primeiro');
      return;
    }
    const editorId = activeEditor.id;
    if (!editorId || (!editorId.startsWith('template-single-editor') && !editorId.startsWith('template-secao-'))) {
      toast.error('Editor não encontrado');
      return;
    }
    if (editorMode === 'single') {
      const selecionado = activeEditor.selection.getNode();
      if (selecionado.closest('[data-b601-descricao-template][contenteditable="false"]')) {
        toast.info('Selecione a área Conteúdo após a descrição para inserir a figura.');
        return;
      }
      activeEditor.insertContent(buildDummyFigureHtml());
    } else {
      activeEditor.execCommand('insertLaudoImageDummy', false, {});
    }
  };

  const inserirReservadoNoEditor = () => {
    if (submitting) return;
    const activeEditor = obterEditorAtivoTinyMce();
    if (!activeEditor) {
      toast.error('Selecione o editor primeiro');
      return;
    }
    const editorId = activeEditor.id;
    if (!editorId || (!editorId.startsWith('template-single-editor') && !editorId.startsWith('template-secao-'))) {
      toast.error('Editor não encontrado');
      return;
    }
    activeEditor.insertContent('<span class="campo-reservado" data-reservado="true">XXX</span>&nbsp;');
  };

  const filteredByTipo = templates.filter(t => {
    if (t.id === 'tpl-nao-definido') return false;
    return !filtroTipoExame || filtroTipoExame === 'todos' || t.tipo_exame_id === filtroTipoExame;
  });

  const filtered = filteredByTipo.filter(t =>
    t.nome.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  // ─── Modo Lista ──────────────────────────────────────

  const handleNovo = () => {
    setSincronizacaoSecoesPendente(null);
    setEditingTemplateId(null);
    setTemplateForm(emptyTemplateForm());
    setSecoes([emptySecaoForm()]);
    setSecoesDb([]);
    setEditorMode('multi');
    setSingleEditorHtml('');
    setErrors({});
    setEditMode(true);
  };

  const handleEditar = useCallback(async (template: TemplateItem) => {
    if (template.origem === 'integrado') {
      toast.error('Este template é integrado ao laWdo. Crie uma cópia personalizada para editar.');
      return;
    }
    setSincronizacaoSecoesPendente(null);
    setEditingTemplateId(template.id);
    setTemplateForm({
      nome: template.nome,
      tipo_exame_id: template.tipo_exame_id,
      descricao: template.descricao || '',
    });
    setErrors({});

    // Carregar seções existentes
    const r = await window.ipcAPI.template.findSecoes(template.id);
    if (r.success && r.data) {
      const s: SecaoItem[] = r.data;
      setSecoesDb(s);
      const forms = normalizarSecoesHierarquicas(s.map(se => hydrateSecaoForm(se, placeholderChaves)));
      setSecoes(forms);
      setSingleEditorHtml(buildSingleHtmlFromSecoes(forms));
    } else {
      setSecoesDb([]);
      setSecoes([emptySecaoForm()]);
      setSingleEditorHtml(buildSingleHtmlFromSecoes([emptySecaoForm()]));
    }
    setEditorMode('multi');
    setEditMode(true);
  }, [placeholderChaves, buildSingleHtmlFromSecoes]);

  const handleExcluir = useCallback(async (id: string) => {
    if (!confirm('Excluir este template? As seções vinculadas também serão removidas.')) return;
    const r = await window.ipcAPI.template.delete(id);
    if (r.success) {
      await carregarTemplates();
    } else {
      toast.error(r.error || 'Erro ao excluir template');
    }
  }, [carregarTemplates]);

  const handleClonar = useCallback(async (template: TemplateItem) => {
    try {
      const createR = await window.ipcAPI.template.clonar(template.id);
      if (!createR.success || !createR.data) {
        toast.error(createR.error || 'Erro ao criar cópia do template');
        return;
      }

      const novoId: string = createR.data.id;
      const copia = createR.data as TemplateItem;
      await carregarTemplates();
      setSincronizacaoSecoesPendente(null);
      setEditingTemplateId(novoId);
      setTemplateForm({
        nome: copia.nome,
        tipo_exame_id: copia.tipo_exame_id,
        descricao: copia.descricao || '',
      });
      setErrors({});

      // Carregar as seções recém-criadas
      const r = await window.ipcAPI.template.findSecoes(novoId);
      if (r.success && r.data) {
        const s: SecaoItem[] = r.data;
        setSecoesDb(s);
        const forms = normalizarSecoesHierarquicas(s.map(se => hydrateSecaoForm(se, placeholderChaves)));
        setSecoes(forms);
        setSingleEditorHtml(buildSingleHtmlFromSecoes(forms));
      } else {
        setSecoesDb([]);
        setSecoes([emptySecaoForm()]);
        setSingleEditorHtml(buildSingleHtmlFromSecoes([emptySecaoForm()]));
      }
      setEditorMode('multi');
      setEditMode(true);
    } catch {
      toast.error('Erro ao clonar template');
    }
  }, [carregarTemplates, placeholderChaves, buildSingleHtmlFromSecoes]);

  const handleVoltar = () => {
    setSincronizacaoSecoesPendente(null);
    setEditMode(false);
    carregarTemplates();
  };

  // ─── Formulário ──────────────────────────────────────

  const updateTemplateField = (field: keyof TemplateForm, value: string) => {
    if (submitting) return;
    setTemplateForm(prev => ({ ...prev, [field]: value }));
    setErrors(prev => { const n = { ...prev }; delete n[field]; return n; });
  };

  const handleAddSecao = () => {
    if (submitting) return;
    setSecoes(prev => normalizarSecoesHierarquicas([...prev, emptySecaoForm()]));
  };

  const handleRemoveSecao = (index: number) => {
    if (submitting) return;
    setSecoes(prev => {
      const secoesNormalizadas = normalizarSecoesHierarquicas(prev);
      const removida = secoesNormalizadas[index];
      if (!removida) return prev;

      return normalizarSecoesHierarquicas(secoesNormalizadas
        .filter((_, i) => i !== index)
        .map(secao => {
          const parentRef = secao.parent_id || '';
          if (parentRef === getSecaoRef(removida)) {
            return { ...secao, parent_id: '' };
          }
          return secao;
        }));
    });
  };

  const handleMoveSecao = (index: number, direction: 'up' | 'down') => {
    if (submitting) return;
    setSecoes(prev => moverSecaoHierarquica(prev, index, direction));
  };

  const updateSecao = (index: number, field: keyof SecaoForm, valor: string | boolean | ((valorAtual: string) => string)) => {
    if (submitting) return;
    const secoesAtuais = field === 'conteudo' ? null : obterSecoesAtuais();
    setSecoes(prev => {
      const fonte = secoesAtuais ?? prev;
      const secaoAtual = fonte[index];
      if (!secaoAtual) return fonte;
      const valorAtual = secaoAtual[field];
      const value = typeof valor === 'function'
        ? typeof valorAtual === 'string' ? valor(valorAtual) : valorAtual
        : valor;
      if (value === valorAtual) return fonte;
      if (field === 'ocultar_titulo' || field === 'contar_na_numeracao') {
        return fonte.map((secao, i) => i === index ? { ...secao, [field]: value === true } : secao);
      }
      if (typeof value !== 'string') return fonte;
      const secoesNormalizadas = normalizarSecoesHierarquicas(fonte);
      if (field === 'parent_id') {
        return reposicionarSecaoPorPai(secoesNormalizadas, index, value || '');
      }

      return secoesNormalizadas.map((secao, i) => (
        i === index
          ? {
            ...secao,
            [field]: value,
            ...(field === 'repetir_para' && (value === 'armas' || String(value).startsWith('b601_pecas')) && !secao.repetir_titulo?.trim()
              ? { repetir_titulo: getTituloPadraoRepeticao({ repetir_para: String(value) }, tipoExameCodigo) }
              : {}),
          }
          : secao
      ));
    });
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (submitting) return;
    if (!over || active.id === over.id) return;

    setSecoes((prev) => {
      const secoesNormalizadas = normalizarSecoesHierarquicas(prev);
      const ativa = secoesNormalizadas.find(
        (secao) => `template-secao-sortable-${getSecaoRef(secao)}` === active.id,
      );
      const destino = secoesNormalizadas.find(
        (secao) => `template-secao-sortable-${getSecaoRef(secao)}` === over.id,
      );

      if (!ativa || !destino) return prev;

      if (!ativa.parent_id) {
        const blocos = getBlocosSecoes(secoesNormalizadas);
        const origem = blocos.findIndex(({ pai }) => getSecaoRef(pai) === getSecaoRef(ativa));
        const alvoRef = destino.parent_id || getSecaoRef(destino);
        const alvo = blocos.findIndex(({ pai }) => getSecaoRef(pai) === alvoRef);
        if (origem < 0 || alvo < 0 || origem === alvo) return prev;

        const next = [...blocos];
        const [blocoAtivo] = next.splice(origem, 1);
        next.splice(alvo, 0, blocoAtivo);
        return flattenBlocosSecoes(next);
      }

      if (ativa.parent_id && destino.parent_id && ativa.parent_id === destino.parent_id) {
        const blocos = getBlocosSecoes(secoesNormalizadas);
        return flattenBlocosSecoes(
          blocos.map((bloco) => {
            if (getSecaoRef(bloco.pai) !== ativa.parent_id) return bloco;

            const filhos = [...bloco.filhos];
            const origem = filhos.findIndex((filho) => getSecaoRef(filho) === getSecaoRef(ativa));
            const alvo = filhos.findIndex((filho) => getSecaoRef(filho) === getSecaoRef(destino));
            if (origem < 0 || alvo < 0 || origem === alvo) return bloco;

            const [filhoAtivo] = filhos.splice(origem, 1);
            filhos.splice(alvo, 0, filhoAtivo);
            return { ...bloco, filhos };
          }),
        );
      }

      return prev;
    });
  };

  const handleSalvar = async () => {
    try {
      setSubmitting(true);
      setErrors({});
      if (sincronizacaoSecoesPendente) {
        const sincronizou = await sincronizarSecoesPersistidas(
          sincronizacaoSecoesPendente.templateId,
          sincronizacaoSecoesPendente.secoes,
        );
        if (!sincronizou) {
          toast.error('O template já foi salvo. Não foi possível sincronizar as seções ainda.');
        }
        return;
      }
      const secoesParaSalvar = obterSecoesAtuais();

      // Validar template
      const result = templateFormSchema.safeParse(templateForm);
      if (!result.success) {
        const fErrors: Partial<Record<keyof TemplateForm, string>> = {};
        result.error.issues.forEach(err => {
          const f = err.path[0] as keyof TemplateForm;
          if (!fErrors[f]) fErrors[f] = err.message;
        });
        setErrors(fErrors);
        setSubmitting(false);
        return;
      }

      const diagnosticos = secoesParaSalvar.flatMap(secao => (
        validarConfiguracaoSecaoTemplate(secao, tipoExameCodigo)
      ));
      if (diagnosticos.some(item => item.tipo === 'erro')) {
        toast.error('Revise as seções destacadas antes de salvar o template.');
        setSubmitting(false);
        return;
      }

      const r = await window.ipcAPI.template.salvarCompleto({
        id: editingTemplateId || undefined,
        nome: templateForm.nome,
        tipo_exame_id: templateForm.tipo_exame_id,
        descricao: templateForm.descricao || null,
        secoes: secoesParaSalvar.map(secao => ({
          id: secao.id,
          chave_local: secao.chave_local,
          nome: secao.nome.trim(),
          parent_id: secao.parent_id || null,
          conteudo: secao.conteudo,
          condicao: secao.condicao || null,
          repetir_para: secao.repetir_para || null,
          repetir_titulo: secao.repetir_titulo || null,
          ocultar_titulo: secao.ocultar_titulo === true,
          contar_na_numeracao: secao.contar_na_numeracao !== false,
        })),
      });
      if (!r.success || !r.data) {
        toast.error(r.error || 'Erro ao salvar template');
        return;
      }
      const templateId: string = r.data.id;

      toast.success(editingTemplateId ? 'Template atualizado com sucesso!' : 'Template criado com sucesso!');
      await carregarTemplates();

      if (!editingTemplateId) {
        setEditingTemplateId(templateId);
      }

      // Recarregar seções do BD
      if (templateId && !await sincronizarSecoesPersistidas(templateId, secoesParaSalvar)) {
          setSincronizacaoSecoesPendente({ templateId, secoes: secoesParaSalvar });
          setSecoes(secoesParaSalvar);
          setSingleEditorHtml(buildSingleHtmlFromSecoes(secoesParaSalvar));
          toast.error('Template salvo, mas não foi possível sincronizar as seções. Tente salvar novamente.');
      }
    } catch (e: unknown) {
      toast.error(obterMensagemErro(e, 'Erro ao salvar template'));
    } finally {
      setSubmitting(false);
    }
  };

  /** Converte HTML em PDF e exibe no dialog */
  const gerarEExibirPdf = useCallback(async (fullHtml: string, headerTemplate?: string) => {
    const result = await window.ipcAPI.template.previewPDF(renumerarTabelasHtml(fullHtml), await getMargens(), headerTemplate);
    if (result.success && result.data) {
      const byteChars = atob(result.data);
      const byteNums = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNums[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setPreviewBlobUrl(url);
    } else {
      toast.error(result.error || 'Erro ao gerar PDF');
      setShowPreview(false);
    }
  }, []);

  /** Monta o HTML com cabeçalho + placeholders substituídos. Retorna o HTML completo e o headerTemplate. */
  const montarHtmlPreview = useCallback(async (
    secoesFonte: SecaoPreview[],
    templateNome: string,
    tipoExameNome: string,
  ): Promise<{ fullHtml: string; headerTemplate: string }> => {
    const { headerTemplate, cabecalhoPrimeiraPagina, fechamentoHtml } = await buildPdfHeaderConfig({
      numeroRepFallback: '321.654-2026',
    });

    const secoesNormalizadas = normalizarSecoesHierarquicas(secoesFonte);
    const pais = secoesNormalizadas.filter(secao => !secao.parent_id && secao.nome.trim());
    const filhosPorPai = new Map<string, typeof secoesFonte>();
    secoesNormalizadas
      .filter(secao => secao.parent_id && secao.nome.trim())
      .forEach(secao => {
        const filhos = filhosPorPai.get(secao.parent_id || '') || [];
        filhos.push(secao);
        filhosPorPai.set(secao.parent_id || '', filhos);
      });

    const estruturaPreview = pais.flatMap(pai => [pai, ...(filhosPorPai.get(getSecaoRef(pai) || '') || [])]);
    const numeracoes = calcularNumeracaoSecoes(estruturaPreview.map(secao => ({
      nivel: secao.parent_id ? 3 as const : 2 as const,
      ocultarTitulo: secao.ocultar_titulo,
      contarNaNumeracao: secao.contar_na_numeracao,
    })));
    const numeracaoPorSecao = new Map(estruturaPreview.map((secao, indice) => [secao, numeracoes[indice]]));
    const secoesHtml = pais
      .map(pai => {
        const partes = [
          pai.ocultar_titulo ? '' : `<h2>${[numeracaoPorSecao.get(pai), pai.nome.trim()].filter(Boolean).join(' ')}</h2>`,
          pai.conteudo || '',
        ];

        const paiRef = getSecaoRef(pai);
        const filhos = filhosPorPai.get(paiRef || '') || [];
        filhos.forEach(filho => {
          if (!filho.ocultar_titulo) partes.push(`<h3>${[numeracaoPorSecao.get(filho), filho.nome.trim()].filter(Boolean).join(' ')}</h3>`);
          partes.push(ehAgrupamentoB601(filho.repetir_para)
            ? gerarPreviaColetaTemplateB601(filho.conteudo || '', filho.repetir_para || '') + separarComplementoB601(filho.conteudo || '').complemento
            : filho.conteudo || '<p style="color: #999; font-style: italic;">(subseção vazia)</p>');
        });

        return partes.join('\n');
      })
      .join('\n');

    let fullHtml = montarCabecalhoPrimeiraPagina(cabecalhoPrimeiraPagina);
    fullHtml += (secoesHtml || '<p style="color:#999;">Nenhuma seção definida.</p>') + fechamentoHtml;

    let peritoNome = '';
    let peritoCargo = '';
    let peritoLotacao = '';
    let peritoMatricula = '';
    const perito = lerPeritoSessao();
    peritoNome = perito.nome || perito.name || '';
    const formasPerito = obterFormasPerito(perito.cargo || perito.role, perito.forma_tratamento);
    peritoCargo = formasPerito.perito_cargo;
    peritoLotacao = perito.lotacao || '';
    peritoMatricula = perito.matricula || '';

    const replacements: Record<string, string> = {
      '{{perito.nome}}': peritoNome,
      '{{perito.cargo}}': peritoCargo,
      '{{perito_nome}}': peritoNome,
      '{{perito_cargo}}': peritoCargo,
      ...Object.fromEntries(Object.entries(formasPerito).map(([chave, valor]) => [`{{${chave}}}`, valor])),
      '{{perito_lotacao}}': peritoLotacao,
      '{{perito_matricula}}': peritoMatricula,
      '{{data_atual}}': new Date().toLocaleDateString('pt-BR'),
      '{{laudo.numero}}': '<strong>2026/00123</strong>',
      '{{numero_rep}}': '<strong>321.654-2026</strong>',
      '{{solicitante.nome}}': '<strong>Delegacia de Polícia Civil</strong>',
      '{{template.nome}}': `<strong>${templateNome || '(sem nome)'}</strong>`,
      '{{tipo_exame.nome}}': `<strong>${tipoExameNome || '(não definido)'}</strong>`,
    };

    for (const [placeholder, value] of Object.entries(replacements)) {
      fullHtml = fullHtml.split(placeholder).join(value);
      const oldFormat = `{${placeholder.slice(2, -2)}}`;
      fullHtml = fullHtml.split(oldFormat).join(value);
    }

    fullHtml = limparIndicadoresCondicionais(fullHtml);

    return { fullHtml, headerTemplate };
  }, []);

  /** Pré-visualizar a partir do editor (usa estado atual das seções) */
  const handlePreview = async () => {
    try {
      setGeneratingPdf(true);
      setShowPreview(true);
      const secoesParaPreview = obterSecoesAtuais();

      const tipoExameNome = tiposExame.find(t => t.id === templateForm.tipo_exame_id)?.nome || '';
      const { fullHtml, headerTemplate } = await montarHtmlPreview(secoesParaPreview, templateForm.nome, tipoExameNome);
      await gerarEExibirPdf(fullHtml, headerTemplate);
    } catch (err: unknown) {
      toast.error(obterMensagemErro(err, 'Erro ao gerar PDF'));
      setShowPreview(false);
    } finally {
      setGeneratingPdf(false);
    }
  };

  /** Pré-visualizar a partir do card (carrega seções do banco) */
  const handlePreviewCard = useCallback(async (template: TemplateItem) => {
    try {
      setGeneratingPdf(true);
      setShowPreview(true);

      const secResult = await window.ipcAPI.template.findSecoes(template.id);
      const secoesCarregadas = (
        secResult.success && Array.isArray(secResult.data) ? secResult.data : []
      ) as SecaoItem[];
      const loadedSecoes: SecaoPreview[] =
        secoesCarregadas.map((s) => ({
          id: s.id,
          chave_local: s.id,
          nome: s.nome,
          parent_id: s.parent_id || '',
          repetir_para: s.repetir_para || '',
          repetir_titulo: s.repetir_titulo || '',
          ocultar_titulo: s.ocultar_titulo === 1,
          contar_na_numeracao: s.contar_na_numeracao !== 0,
          conteudo: s.conteudo ? converterPlaceholdersTextuais(s.conteudo, placeholderChaves, true) : '',
        }));

      const { fullHtml, headerTemplate } = await montarHtmlPreview(
        normalizarSecoesHierarquicas(loadedSecoes),
        template.nome,
        template.tipo_exame_nome || '',
      );
      await gerarEExibirPdf(fullHtml, headerTemplate);
    } catch (err: unknown) {
      toast.error(obterMensagemErro(err, 'Erro ao gerar PDF'));
      setShowPreview(false);
    } finally {
      setGeneratingPdf(false);
    }
  }, [placeholderChaves, montarHtmlPreview, gerarEExibirPdf]);

  const handleExportarPacote = useCallback(async (template: TemplateItem) => {
    const resposta = await window.ipcAPI.template.exportarPacote(template.id);
    if (resposta.success) toast.success(`Template "${template.nome}" exportado com sucesso`);
    else if (resposta.error !== 'Exportação cancelada') toast.error(resposta.error || 'Erro ao exportar template');
  }, []);

  const handleConfirmarExportacao = useCallback(async () => {
    const template = templates.find(item => item.id === templateParaExportarId);
    if (!template) {
      toast.error('Selecione um template para exportar');
      return;
    }
    await handleExportarPacote(template);
    setShowExportDialog(false);
    setTemplateParaExportarId('');
  }, [handleExportarPacote, templateParaExportarId, templates]);

  const columnDefs = useMemo<DefinicaoColunaTabela<TemplateItem>[]>(() => [
    {
      accessorKey: 'nome',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Nome" />
      ),
      cell: ({ row }) => (
        <div>
          <div className="flex items-center gap-2">
            <p className="font-medium">{row.getValue('nome')}</p>
            {rotuloOrigemTemplate(row.original) && (
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                {rotuloOrigemTemplate(row.original)}
              </span>
            )}
          </div>
          {row.original.descricao && (
            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{row.original.descricao}</p>
          )}
        </div>
      ),
    },
    {
      id: 'tipo_exame',
      accessorFn: (row) => row.tipo_exame_codigo ? `${row.tipo_exame_codigo} - ${row.tipo_exame_nome || '—'}` : (row.tipo_exame_nome || '—'),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Tipo de Exame" />
      ),
      cell: ({ row }) => <span className="text-muted-foreground">{row.getValue('tipo_exame')}</span>,
    },
    {
      accessorKey: 'qtd_secoes',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Seções" />
      ),
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <Layers size={12} /> {row.getValue('qtd_secoes')}
        </span>
      ),
    },
    {
      id: 'actions',
      enableHiding: false,
      header: () => <span className="sr-only">Ações</span>,
      cell: ({ row }) => {
        const t = row.original;
        return (
          <div className="flex justify-end gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => handlePreviewCard(t)} aria-label="Pré-visualizar">
                  <Eye size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top"><p className="text-xs">Pré-visualizar</p></TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => handleClonar(t)} aria-label="Clonar template">
                  <Copy size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top"><p className="text-xs">Clonar template</p></TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => handleEditar(t)} aria-label="Editar" disabled={t.origem === 'integrado'}>
                  <Edit size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top"><p className="text-xs">Editar</p></TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-600"
                  onClick={() => handleExcluir(t.id)}
                  aria-label="Excluir"
                  disabled={t.id === 'tpl-nao-definido' || t.origem === 'integrado'}
                >
                  <Trash2 size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="text-xs">{t.id === 'tpl-nao-definido' || t.origem === 'integrado' ? 'Template do sistema — não pode ser excluído' : 'Excluir'}</p>
              </TooltipContent>
            </Tooltip>
          </div>
        );
      },
    },
  ], [handlePreviewCard, handleClonar, handleEditar, handleExcluir]);

  // ─── Modo Lista ──────────────────────────────────────

  if (!editMode) {
    return (
      <TooltipProvider>
        <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Templates</h1>
            <p className="text-muted-foreground mt-1">Modelos de laudo vinculados aos tipos de exame</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="border rounded-lg p-1 flex items-center gap-1 bg-muted/50">
              <Button
                variant={viewMode === 'cards' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('cards')}
                className="h-8 px-2.5"
                aria-label="Visualizar como cards"
                title="Cards"
              >
                <LayoutGrid size={14} />
              </Button>
              <Button
                variant={viewMode === 'table' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('table')}
                className="h-8 px-2.5"
                aria-label="Visualizar como lista"
                title="Lista"
              >
                <List size={14} />
              </Button>
            </div>
            <Button
              variant="outline"
              onClick={() => setShowImportDialog(true)}
              className="flex items-center gap-2"
            >
              <Upload size={16} /> Importar Template
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowExportDialog(true)}
              className="flex items-center gap-2"
            >
              <Download size={16} /> Exportar Template
            </Button>
            <Button variant="outline" onClick={handleNovo} className="flex items-center gap-2">
              <Plus size={16} /> Novo Template
            </Button>
          </div>
        </div>

        {avisoIntegrados && (
          <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Alguns templates integrados precisam de atenção: {avisoIntegrados}
          </div>
        )}

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 md:flex-row md:justify-between md:items-center">
              <div>
                <CardTitle>Lista de Templates</CardTitle>
                <CardDescription>{viewMode === 'cards' ? filtered.length : filteredByTipo.length} template(s) encontrado(s)</CardDescription>
              </div>
              <div className="flex items-center gap-3 w-full md:w-auto">
                <Select value={filtroTipoExame} onValueChange={setFiltroTipoExame}>
                  <SelectTrigger className="w-full md:w-48">
                    <SelectValue placeholder="Todos os tipos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os tipos</SelectItem>
                    {tiposExame.map(t => (
                      <SelectItem key={t.id} value={t.id}>{`${t.codigo || 'sem código'} - ${t.nome}`}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8 text-muted-foreground">Carregando...</div>
            ) : (viewMode === 'cards' ? filtered : filteredByTipo).length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {filtroTipoExame ? 'Nenhum template encontrado.' : 'Nenhum template cadastrado.'}
              </div>
            ) : viewMode === 'cards' ? (
              <>
                <div className="relative w-full md:w-72 mb-4">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nome..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filtered.map(t => (
                  <Card key={t.id} className="hover:shadow-md transition-shadow">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-base truncate">{t.nome}</h3>
                            {rotuloOrigemTemplate(t) && (
                              <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                                {rotuloOrigemTemplate(t)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{t.tipo_exame_codigo ? `${t.tipo_exame_codigo} - ${t.tipo_exame_nome || '—'}` : (t.tipo_exame_nome || '—')}</p>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Button variant="ghost" size="sm" onClick={() => handlePreviewCard(t)} aria-label="Pré-visualizar">
                            <Eye size={14} />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleClonar(t)} aria-label="Clonar template" title="Clonar template">
                            <Copy size={14} />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleEditar(t)} aria-label="Editar" disabled={t.origem === 'integrado'} title={t.origem === 'integrado' ? 'Template integrado — crie uma cópia para editar' : 'Editar'}>
                            <Edit size={14} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-600"
                            onClick={() => handleExcluir(t.id)}
                            aria-label="Excluir"
                            disabled={t.id === 'tpl-nao-definido' || t.origem === 'integrado'}
                            title={t.id === 'tpl-nao-definido' || t.origem === 'integrado' ? 'Template do sistema — não pode ser excluído' : 'Excluir'}
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </div>
                      {t.descricao && (
                        <p className="text-sm text-muted-foreground line-clamp-2">{t.descricao}</p>
                      )}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1 border-t">
                        <Layers size={12} />
                        <span>{t.qtd_secoes} seção(s)</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              </>
            ) : (
              <DataTable
                columns={columnDefs}
                data={filteredByTipo}
                searchColumn="nome"
                searchPlaceholder="Buscar por nome..."
              />
            )}
          </CardContent>
        </Card>

        {/* Dialog de Preview PDF (compartilhado com modo edição) */}
        <Dialog open={showPreview} onOpenChange={(open) => {
          if (!open && previewBlobUrl) {
            URL.revokeObjectURL(previewBlobUrl);
            setPreviewBlobUrl(null);
          }
          setShowPreview(open);
        }}>
          <DialogContent className="max-w-5xl max-h-[95vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>Pré-visualização do Laudo (PDF)</DialogTitle>
            </DialogHeader>
            <div className="flex-1 min-h-[70vh] border rounded-lg overflow-hidden bg-gray-200">
              {generatingPdf ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Gerando PDF...
                </div>
              ) : previewBlobUrl ? (
                <iframe
                  src={previewBlobUrl}
                  className="w-full h-full min-h-[70vh] border-0"
                  title="Preview PDF"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Erro ao gerar PDF
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        <ImportTemplateDialog
          open={showImportDialog}
          onOpenChange={setShowImportDialog}
          tiposExame={tiposExame}
          placeholders={placeholders}
          onImportSuccess={carregarTemplates}
          onTiposExameAtualizados={carregarTiposExame}
        />
        <Dialog open={showExportDialog} onOpenChange={setShowExportDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Exportar Template</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="template-exportar">Template</Label>
              <Select value={templateParaExportarId} onValueChange={setTemplateParaExportarId}>
                <SelectTrigger id="template-exportar"><SelectValue placeholder="Selecione o template..." /></SelectTrigger>
                <SelectContent>
                  {templates.filter(t => t.id !== 'tpl-nao-definido').map(template => (
                    <SelectItem key={template.id} value={template.id}>
                      {`${template.nome} — ${template.tipo_exame_codigo || template.tipo_exame_nome || 'Sem tipo'}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowExportDialog(false)}>Cancelar</Button>
              <Button onClick={handleConfirmarExportacao} disabled={!templateParaExportarId}>Exportar</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      </TooltipProvider>
    );
  }

  // ─── Modo Edição ─────────────────────────────────────

  return (
    <TooltipProvider>
      <div className="container mx-auto p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={handleVoltar}>
            <ArrowLeft size={18} />
          </Button>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">
              {editingTemplateId ? 'Editar Template' : 'Novo Template'}
            </h1>
            <p className="text-muted-foreground mt-1">Configure o modelo e suas seções</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={handlePreview} disabled={generatingPdf || submitting} className="flex items-center gap-2">
          <Eye size={16} /> {generatingPdf ? 'Gerando PDF...' : 'Pré-visualizar'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground mt-1 italic">Placeholders de exame (B-602, I-801) são resolvidos na exportação do laudo. Use a prévia do laudo ou exporte para visualizar os dados reais.</p>

      {/* Dialog de Preview PDF */}
      <Dialog open={showPreview} onOpenChange={(open) => {
        if (!open && previewBlobUrl) {
          URL.revokeObjectURL(previewBlobUrl);
          setPreviewBlobUrl(null);
        }
        setShowPreview(open);
      }}>
        <DialogContent className="max-w-5xl max-h-[95vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Pré-visualização do Laudo (PDF)</DialogTitle>
          </DialogHeader>
          <div className="flex-1 min-h-[70vh] border rounded-lg overflow-hidden bg-gray-200">
            {generatingPdf ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                Gerando PDF...
              </div>
            ) : previewBlobUrl ? (
              <iframe
                src={previewBlobUrl}
                className="w-full h-full min-h-[70vh] border-0"
                title="Preview PDF"
              />
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                Erro ao gerar PDF
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileText size={16} /> Dados do Template</CardTitle>
          <CardDescription>Informações básicas do modelo de laudo</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="nome">Nome *</Label>
              <Input
                id="nome"
                value={templateForm.nome}
                onChange={e => updateTemplateField('nome', e.target.value)}
                disabled={submitting}
                className={errors.nome ? 'border-red-500 focus-visible:ring-red-500' : ''}
                placeholder="Ex: Laudo de Local de Crime"
              />
              {errors.nome && <p className="text-xs text-red-600">{errors.nome}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="tipo_exame_id">Tipo de Exame *</Label>
              <Select value={templateForm.tipo_exame_id} onValueChange={v => updateTemplateField('tipo_exame_id', v)}>
                <SelectTrigger id="tipo_exame_id" disabled={submitting} className={errors.tipo_exame_id ? 'border-red-500 focus-visible:ring-red-500' : ''}>
                  <SelectValue placeholder="Selecione o tipo..." />
                </SelectTrigger>
                <SelectContent>
                  {tiposExame.map(t => (
                    <SelectItem key={t.id} value={t.id}>{`${t.codigo || 'sem código'} - ${t.nome}`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.tipo_exame_id && <p className="text-xs text-red-600">{errors.tipo_exame_id}</p>}
            </div>
          </div>
          <div className="space-y-2 mt-4">
            <Label htmlFor="descricao">Descrição</Label>
            <Textarea
              id="descricao"
              value={templateForm.descricao}
              onChange={e => updateTemplateField('descricao', e.target.value)}
              disabled={submitting}
              placeholder="Descrição breve do template..."
              rows={2}
            />
          </div>
        </CardContent>
      </Card>

      {/* Seções */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><Layers size={16} /> Seções do Laudo</CardTitle>
              <CardDescription>Adicione, edite e reordene as seções que compõem o laudo</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="border rounded-lg p-1 flex items-center gap-1 bg-muted/50">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={editorMode === 'multi' ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => handleEditorModeChange('multi')}
                      disabled={submitting}
                      className="h-8 px-2.5"
                    >
                      <Layers size={14} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">Editor com múltiplas seções separadas</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={editorMode === 'single' ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => handleEditorModeChange('single')}
                      disabled={submitting}
                      className="h-8 px-2.5"
                    >
                      <FileText size={14} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">Editor único com laudo inteiro</TooltipContent>
                </Tooltip>
              </div>
              <div className="border rounded-lg p-1 flex items-center gap-1 bg-muted/50">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={inserirDummyNoEditor}
                    disabled={submitting}
                    className="h-8 px-2.5"
                  >
                    <ImageIcon size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">Inserir Espaço para Ilustração</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={inserirReservadoNoEditor}
                    disabled={submitting}
                    className="h-8 px-2.5"
                  >
                    <Baseline size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">Inserir Campo Reservado (XXX)</TooltipContent>
              </Tooltip>
              </div>
              {editorMode === 'multi' && (
                <Button variant="outline" size="sm" onClick={handleAddSecao} disabled={submitting} className="flex items-center gap-1">
                  <Plus size={14} /> Adicionar Seção
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {editorMode === 'single' ? (
            <PlaceholderContextMenu
                editorId="template-single-editor"
                categorias={categorias}
                placeholders={placeholders}
                onInsertPlaceholder={inserirPlaceholder}
                exameMenuStructure={exameMenuStructure}
                exameCamposEspecificos={undefined}
                categoriaExameId={categoriaExameId}
              >
                  <TinyMceEditor
                    editorId="template-single-editor"
                    initialValue={singleEditorHtml}
                    onChange={(html: string) => setSingleEditorHtml(html)}
                    agruparAlteracoes
                    somenteLeitura={submitting}
                    height={520}
                    placeholder="Edite o laudo completo..."
                    placeholderChaves={placeholderChaves}
                    autoConverterReservados={true}
                    condToggles={exameToggles}
                  />
              </PlaceholderContextMenu>
          ) : secoesOrdenadas.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Nenhuma seção. Clique em &quot;Adicionar Seção&quot; para começar.
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext
                items={secoesOrdenadas.map((secao) => `template-secao-sortable-${getSecaoRef(secao)}`)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-3">
                  {secoesOrdenadas.map((secao, index) => (
                    <SortableSecaoTemplateItem
                      key={getSecaoRef(secao)}
                      secao={secao}
                      index={index}
                      total={secoesOrdenadas.length}
                      categorias={categorias}
                      placeholders={placeholders}
                      placeholderChaves={placeholderChaves}
                      exameMenuStructure={exameMenuStructure}
                      categoriaExameId={categoriaExameId}
                      tipoExameCodigo={tipoExameCodigo}
                      exameToggles={exameToggles}
                      opcoesSecaoPai={opcoesSecaoPai}
                      opcoesRepeticao={opcoesRepeticao}
                      diagnosticos={diagnosticosSecoes[getSecaoRef(secao)] || []}
                      inserirPlaceholder={inserirPlaceholder}
                      updateSecao={updateSecao}
                      handleMoveSecao={handleMoveSecao}
                      handleRemoveSecao={handleRemoveSecao}
                      podeSubir={podeMoverSecao(secoesOrdenadas, index, 'up')}
                      podeDescer={podeMoverSecao(secoesOrdenadas, index, 'down')}
                      bloqueado={submitting}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </CardContent>
      </Card>

      {/* Botões */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
        <Button variant="outline" onClick={handleVoltar} disabled={submitting}>Cancelar</Button>
        <Button onClick={handleSalvar} disabled={submitting} className="flex items-center gap-2">
          <Plus size={16} /> {submitting ? 'Salvando...' : editingTemplateId ? 'Atualizar' : 'Criar'} Template
        </Button>
      </div>
    </div>
    </TooltipProvider>
  );
};
