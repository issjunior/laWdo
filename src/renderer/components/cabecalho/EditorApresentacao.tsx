import { TinyMceEditor } from '@/components/editor/TinyMceEditor';
import { PlaceholderContextMenu, type CategoriaItem, type PlaceholderItem } from '@/components/editor/PlaceholderContextMenu';

export type OrigemAlteracao = 'usuario' | 'normalizacao-inicial';

export interface ContextoEditor {
  carregando: boolean;
  carregado: boolean;
  categorias: CategoriaItem[];
  placeholders: PlaceholderItem[];
  chaves: string[];
}

interface EditorApresentacaoProps extends ContextoEditor {
  id: string;
  conteudo: string;
  aoAlterar: (html: string, origem?: OrigemAlteracao) => void;
}

/** Editor de texto com inserção de placeholders usado no cabeçalho e no fechamento. */
export function EditorApresentacao({ id, conteudo, aoAlterar, carregando, carregado, categorias, placeholders, chaves }: EditorApresentacaoProps) {
  if (carregando) return <p className="py-8 text-center text-muted-foreground">Carregando...</p>;
  if (!carregado) return null;
  return (
    <PlaceholderContextMenu editorId={id} categorias={categorias} placeholders={placeholders} onInsertPlaceholder={(editorId, chave) => {
      const janela = window as Window & { tinymce?: { get: (id: string) => { execCommand: (comando: string, interfaceUsuario: boolean, valor: unknown) => void } | null } };
      janela.tinymce?.get(editorId)?.execCommand('insertPlaceholder', false, { chave });
    }}>
      <TinyMceEditor editorId={id} value={conteudo} onChange={aoAlterar} height={300} placeholderChaves={chaves} />
    </PlaceholderContextMenu>
  );
}
