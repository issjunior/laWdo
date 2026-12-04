import React, { useState } from 'react';
import { obterContextoCorrecao, type ContextoCorrecao } from '@/lib/corretor-editor';
import { ItensMenuCorretor } from './ItensMenuCorretor';
import { obterContextoPreenchimentoB601, type ContextoPreenchimentoB601 } from '@/lib/menu-preenchimento-b601';
import { SearchX, Tag, TriangleAlert } from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import type { MenuSection, MenuEntry, MenuGroup } from '@/components/rep/exam-fields/types';
import { getGroupCount } from '@/components/rep/exam-fields/services/b602.service';
import { obterIconeCategoria } from '@/lib/icones-categoria';
import { CATEGORIAS_PLACEHOLDERS_COMUNS, CATEGORIAS_PLACEHOLDERS_EXAME, PLACEHOLDERS_COMUNS } from '@shared/catalogos/placeholders-comuns.catalogo';

export interface PlaceholderItem {
  id: string;
  chave: string;
  descricao: string;
  categoria_id: string;
}

export interface CategoriaItem {
  id: string;
  label: string;
  icone: string;
  cor: string;
  is_sistema?: number;
}

const PlaceholderItemView: React.FC<{ chave: string; descricao: string }> = ({ chave, descricao }) => (
  <div className="flex flex-col gap-0.5">
    <div className="flex items-center gap-1.5">
      <code className="font-mono text-xs font-semibold">{`{{${chave}}}`}</code>
    </div>
    {descricao && (
      <span className="text-[10px] text-muted-foreground truncate">{descricao}</span>
    )}
  </div>
);

function buildPlaceholderKey(prefix: string, n: number, fieldName: string): string {
  if (!fieldName) return `${prefix}${n}`;
  return `${prefix}${n}_${fieldName}`;
}

export const PlaceholderContextMenu: React.FC<{
  editorId: string;
  categorias: CategoriaItem[];
  placeholders: PlaceholderItem[];
  exameMenuStructure?: MenuSection[];
  exameCamposEspecificos?: Record<string, unknown>;
  categoriaExameId?: string;
  onInsertPlaceholder: (editorId: string, chave: string) => void;
  children: React.ReactNode;
}> = ({
  editorId,
  categorias,
  placeholders,
  exameMenuStructure,
  exameCamposEspecificos,
  categoriaExameId,
  onInsertPlaceholder,
  children,
}) => {
  const [preenchimento, definirPreenchimento] = useState<ContextoPreenchimentoB601 | null>(null);
  const [correcao, definirCorrecao] = useState<ContextoCorrecao | null>(null);
  // As categorias de sistema só entram no banco pela página Placeholders; o menu não pode depender disso.
  const categoriasSistema = [...CATEGORIAS_PLACEHOLDERS_COMUNS, ...CATEGORIAS_PLACEHOLDERS_EXAME.filter(exame => exame.id === categoriaExameId)];
  const categoriasCompletas = [...categorias, ...categoriasSistema.filter(sistema => !categorias.some(cat => cat.id === sistema.id))];
  const chavesComuns = new Set(PLACEHOLDERS_COMUNS.map(item => item.chave));
  const placeholdersCompletos = [
    ...PLACEHOLDERS_COMUNS.map(comum => {
      const existente = placeholders.find(item => item.chave === comum.chave);
      return { ...comum, ...existente, id: existente?.id ?? `sistema:${comum.chave}`, categoria_id: comum.categoria_id };
    }),
    ...placeholders.filter(item => !chavesComuns.has(item.chave)),
  ];
  const categoriasFiltradas = categoriasCompletas.filter(cat => {
    if (cat.id === categoriaExameId) return true;
    return !cat.id.startsWith('cat-exam-');
  });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild onContextMenuCapture={evento => {
        definirPreenchimento(obterContextoPreenchimentoB601(evento.target));
        definirCorrecao(obterContextoCorrecao(editorId));
      }}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className={preenchimento ? 'w-72' : 'w-64'} onCloseAutoFocus={evento => {
        if (correcao) { evento.preventDefault(); correcao.restaurarFoco(); }
        else if (preenchimento) { evento.preventDefault(); preenchimento.restaurarFoco(); }
      }}>
        {correcao && <ItensMenuCorretor correcao={correcao} />}
        {!correcao && (preenchimento ? <>
          <ContextMenuLabel className="flex items-center justify-between gap-3 px-2 py-2 text-xs font-medium text-muted-foreground">
            <span>Preencher célula{preenchimento.quantidade > 1 ? 's' : ''}</span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">{preenchimento.quantidade} selecionada{preenchimento.quantidade > 1 ? 's' : ''}</span>
          </ContextMenuLabel>
          <ContextMenuSeparator />
          {([
            { valor: 'Prejudicado', letra: 'P', icone: TriangleAlert },
            { valor: 'Ausente', letra: 'A', icone: SearchX },
          ] as const).map(({ valor, letra, icone: Icone }) => (
            <ContextMenuItem key={valor} className="gap-2.5 py-2" textValue={valor}
              aria-label={`Marcar ${preenchimento.quantidade > 1 ? 'células' : 'célula'} como ${valor}`}
              aria-keyshortcuts={`Control+Shift+${letra}`} disabled={!preenchimento.disponivel}
              onSelect={() => preenchimento.aplicar(valor)}>
              <Icone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="font-medium">{valor}</span>
              <kbd className="ml-auto shrink-0 whitespace-nowrap rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">Ctrl + Shift + {letra}</kbd>
            </ContextMenuItem>
          ))}
          {!preenchimento.disponivel && <>
            <ContextMenuSeparator />
            <p className="px-2 py-1.5 text-xs text-muted-foreground">Preenchimento indisponível para esta seleção.</p>
          </>}
        </> : <>
        <ContextMenuLabel>Inserir Placeholder</ContextMenuLabel>
        <ContextMenuSeparator />
        {categoriasFiltradas
          .sort((a, b) => {
            const aIsExam = a.id.startsWith('cat-exam-');
            const bIsExam = b.id.startsWith('cat-exam-');
            const ordemA = aIsExam ? 1 : (a.is_sistema === 1 ? 0 : 2);
            const ordemB = bIsExam ? 1 : (b.is_sistema === 1 ? 0 : 2);
            return ordemA - ordemB;
          })
          .map(cat => {
            const isExamCat = cat.id === categoriaExameId;

            if (isExamCat && exameMenuStructure && exameMenuStructure.length > 0) {
              const IconComp = obterIconeCategoria(cat.icone, Tag);
              return (
                <ContextMenuSub key={cat.id}>
                  <ContextMenuSubTrigger>
                    <IconComp size={14} className="mr-2" />
                    <span>{cat.label}</span>
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-64 max-h-[400px] overflow-y-auto">
                    {exameMenuStructure.map(section => (
                      <ExamSectionSubmenu
                        key={section.id}
                        section={section}
                        b602Data={exameCamposEspecificos}
                        editorId={editorId}
                        onInsertPlaceholder={onInsertPlaceholder}
                      />
                    ))}
                  </ContextMenuSubContent>
                </ContextMenuSub>
              );
            }

            const items = placeholdersCompletos.filter(p => p.categoria_id === cat.id);
            if (items.length === 0) return null;
            const IconComp = obterIconeCategoria(cat.icone, Tag);
            return (
              <ContextMenuSub key={cat.id}>
                <ContextMenuSubTrigger>
                  <IconComp size={cat.icone === 'Car' ? 16 : 14} className="mr-2" />
                  <span>{cat.label}</span>
                </ContextMenuSubTrigger>
                <ContextMenuSubContent className="w-56 max-h-[350px] overflow-y-auto">
                  {items
                    .sort((a, b) => a.chave.localeCompare(b.chave))
                    .map(p => (
                      <ContextMenuItem
                        key={p.id}
                        onClick={() => onInsertPlaceholder(editorId, p.chave)}
                      >
                        <PlaceholderItemView chave={p.chave} descricao={p.descricao} />
                      </ContextMenuItem>
                    ))}
                </ContextMenuSubContent>
              </ContextMenuSub>
            );
          })}
        </>)}
      </ContextMenuContent>
    </ContextMenu>
  );
};

const ExamSectionSubmenu: React.FC<{
  section: MenuSection;
  b602Data: Record<string, unknown> | undefined;
  editorId: string;
  onInsertPlaceholder: (editorId: string, chave: string) => void;
}> = ({ section, b602Data, editorId, onInsertPlaceholder }) => (
  <ContextMenuSub key={section.id}>
    <ContextMenuSubTrigger>
      <span className="text-sm font-medium">{section.label}</span>
    </ContextMenuSubTrigger>
    <ContextMenuSubContent className="w-64 max-h-[350px] overflow-y-auto">
      {section.items.map((item, idx) => {
        if (item.type === 'field') {
          const entry = item as MenuEntry;
          return (
            <ContextMenuItem
              key={`${section.id}-field-${idx}`}
              onClick={() => onInsertPlaceholder(editorId, entry.name)}
            >
              <PlaceholderItemView chave={entry.name} descricao={entry.label} />
            </ContextMenuItem>
          );
        }

        if (item.type === 'group') {
          const group = item as MenuGroup;
          const count = group.prefix === 'b601_peca_' || group.prefix === 'i801_item_'
            ? (Array.isArray(b602Data?.pecas) ? b602Data.pecas.length : b602Data === undefined ? 1 : 0)
            : getGroupCount(group.prefix, b602Data);

          if (count === 0) return null;

          return (
            <ContextMenuSub key={`${section.id}-group-${idx}`}>
              <ContextMenuSubTrigger>
                <span className="text-sm">{group.label}</span>
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-64 max-h-[350px] overflow-y-auto">
                {Array.from({ length: count }, (_, i) => {
                  const n = i + 1;
                  const chave = buildPlaceholderKey(group.prefix, n, group.fields[0]?.name || '');

                  if (group.fields.length === 1) {
                    return (
                      <ContextMenuItem
                        key={`${group.prefix}${n}`}
                        onClick={() => onInsertPlaceholder(editorId, chave)}
                      >
                        <PlaceholderItemView
                          chave={chave}
                          descricao={`${group.label} ${n}`}
                        />
                      </ContextMenuItem>
                    );
                  }

                  return (
                    <ContextMenuSub key={`${group.prefix}${n}`}>
                      <ContextMenuSubTrigger>
                        <span className="text-sm">{group.label} {n}</span>
                      </ContextMenuSubTrigger>
                      <ContextMenuSubContent className="w-56 max-h-[300px] overflow-y-auto">
                        {group.fields.map(field => {
                          const fchave = buildPlaceholderKey(group.prefix, n, field.name);
                          return (
                            <ContextMenuItem
                              key={fchave}
                              onClick={() => onInsertPlaceholder(editorId, fchave)}
                            >
                              <PlaceholderItemView chave={fchave} descricao={field.label} />
                            </ContextMenuItem>
                          );
                        })}
                      </ContextMenuSubContent>
                    </ContextMenuSub>
                  );
                })}
              </ContextMenuSubContent>
            </ContextMenuSub>
          );
        }

        return null;
      })}
    </ContextMenuSubContent>
  </ContextMenuSub>
);
