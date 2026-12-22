import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatarNumerosFiguras, ROTULOS_QUALIDADE_IMAGEM_IA } from '@shared/ia-figuras-consulta';
import type { FigurasPerguntaIa } from '@shared/types/ia.types';

export interface AcoesFigurasPergunta {
  onDefinirFiguras?: (incluir: boolean, chaves?: string[]) => void;
  onDefinirQualidadeFiguras?: (manterOriginal: boolean) => void;
}

interface Props extends AcoesFigurasPergunta {
  figuras: FigurasPerguntaIa;
  /** A pergunta digitada menciona imagens. */
  sobreImagens: boolean;
  desabilitado: boolean;
  onSelecionarModelo?: (modelo: string) => void;
}

const AVISOS_MOTIVO = {
  sem_visao: 'O modelo escolhido não analisa imagens. A pergunta segue só com texto e legendas.',
  protegido: 'O Modo protegido não envia imagens. A pergunta segue só com texto e legendas.',
  contexto_grande: 'O texto deste contexto será dividido em partes e não comporta figuras. Para incluí-las, escolha um contexto menor.',
} as const;

const rotuloNumeros = (numeros: number[]) => (
  `${numeros.length === 1 ? 'Figura' : 'Figuras'} ${formatarNumerosFiguras(numeros)}`
);

/** Informa, antes do envio, quantas figuras vão, em que qualidade e quais ficam de fora. */
export function FigurasPergunta({
  figuras, sobreImagens, desabilitado, onDefinirFiguras, onDefinirQualidadeFiguras, onSelecionarModelo,
}: Props) {
  const id = useId();
  const { itens, incluir, motivo, cabemTodas, limite, qualidade, qualidadeSalva, modeloCompativel } = figuras;
  const escolhidas = new Set(figuras.incluidas);
  const imagensEscolhidas = new Set(itens.filter(item => escolhidas.has(item.chave)).map(item => item.imagemId));
  const fora = itens.filter(item => !escolhidas.has(item.chave)).map(item => item.numero);
  const imagensDoContexto = new Set(itens.map(item => item.imagemId)).size;
  const alternar = (chave: string, marcada: boolean) => onDefinirFiguras?.(true, itens
    .filter(item => (item.chave === chave ? marcada : escolhidas.has(item.chave)))
    .map(item => item.chave));

  return (
    <div className="space-y-1 rounded-md border bg-muted/40 px-3 py-1.5 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <Checkbox
          id={id}
          checked={incluir}
          disabled={desabilitado || motivo !== null}
          onCheckedChange={valor => onDefinirFiguras?.(valor === true)}
        />
        <label htmlFor={id} className="min-w-0 flex-1 truncate font-medium">
          {incluir
            ? `Incluir figuras: ${escolhidas.size} de ${itens.length} · ${ROTULOS_QUALIDADE_IMAGEM_IA[qualidade]}`
            : `Incluir figuras (${itens.length})`}
        </label>
        {incluir && (
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 gap-1 text-xs" disabled={desabilitado}>
                Escolher
                <ChevronDown className="size-3.5" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="max-h-72 w-72 overflow-y-auto p-2">
              <ul className="space-y-1">
                {itens.map(item => {
                  const marcada = escolhidas.has(item.chave);
                  // Fotos repetidas contam uma vez no limite de imagens do modelo.
                  const excede = !marcada && imagensEscolhidas.size >= limite && !imagensEscolhidas.has(item.imagemId);
                  return (
                    <li key={item.chave}>
                      <label className="flex items-start gap-2 rounded px-1 py-0.5 text-xs hover:bg-accent">
                        <Checkbox
                          className="mt-0.5"
                          checked={marcada}
                          disabled={excede}
                          onCheckedChange={valor => alternar(item.chave, valor === true)}
                        />
                        <span className="min-w-0 break-words">
                          <strong className="font-medium">Figura {item.numero}</strong>
                          {' · '}{item.legenda || 'Sem legenda'}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </PopoverContent>
          </Popover>
        )}
      </div>
      {motivo && (
        <p className="text-muted-foreground">
          {AVISOS_MOTIVO[motivo]}
          {modeloCompativel && onSelecionarModelo && (
            <Button type="button" variant="link" size="sm" className="ml-1 h-auto p-0 text-xs" disabled={desabilitado} onClick={() => onSelecionarModelo(modeloCompativel.id)}>
              Usar {modeloCompativel.rotulo}
            </Button>
          )}
        </p>
      )}
      {!motivo && !cabemTodas && (
        <p className="text-muted-foreground">
          {imagensDoContexto > limite
            ? `Nem todas cabem num só pedido: o modelo aceita ${limite} ${limite === 1 ? 'imagem' : 'imagens'}.`
            : 'As figuras excedem o tamanho aceito num só pedido.'}
        </p>
      )}
      {incluir && fora.length > 0 && (
        <p className="text-muted-foreground">
          {escolhidas.size === 0 ? 'Nenhuma figura escolhida.' : `Ficam de fora: ${rotuloNumeros(fora)}.`}
        </p>
      )}
      {!motivo && !incluir && sobreImagens && (
        <p className="font-medium">A pergunta parece tratar de imagens: marque Incluir figuras.</p>
      )}
      {incluir && qualidadeSalva === 'original' && imagensDoContexto > 1 && (
        <p className="text-muted-foreground">
          {qualidade === 'original'
            ? 'Envio em qualidade Original, como está nas configurações.'
            : 'Com várias figuras, o envio usa a qualidade Econômica. A preferência salva não muda.'}
          <Button type="button" variant="link" size="sm" className="ml-1 h-auto p-0 text-xs" disabled={desabilitado} onClick={() => onDefinirQualidadeFiguras?.(qualidade !== 'original')}>
            {qualidade === 'original' ? 'Usar Econômica' : 'Manter Original'}
          </Button>
        </p>
      )}
    </div>
  );
}
