export interface OpcaoTamanho {
  valor: string;
  rotulo: string;
  /** Classe de largura da amostra; vazia para o tamanho variável da origem. */
  largura: string;
}

function AmostraImagem({ largura, selecionada }: { largura: string; selecionada: boolean }) {
  return <svg viewBox="0 0 192 120" aria-hidden="true"
    className={`${largura} rounded border bg-card text-primary shadow-sm ${selecionada ? 'border-primary ring-2 ring-primary' : 'border-border opacity-70'}`}>
    <rect width="192" height="120" className="fill-muted/40" />
    <path d="M0 90 45 48 78 72 123 27 192 91v29H0Z" className="fill-primary/20" />
    <path d="m0 90 45-42 33 24 45-45 69 64" fill="none" className="stroke-primary/70" strokeWidth="2" />
    <circle cx="158" cy="28" r="12" className="fill-primary/25 stroke-primary/70" strokeWidth="2" />
    <path d="M18 104h65M18 110h42" className="stroke-foreground/50" strokeWidth="2" />
  </svg>;
}

export function ComparacaoTamanhos({ opcoes, selecionado }: { opcoes: OpcaoTamanho[]; selecionado: string }) {
  // As opções chegam da maior para a menor; as camadas menores são desenhadas por cima.
  const camadas = opcoes.filter(opcao => opcao.largura !== '');
  const variavel = opcoes.find(opcao => opcao.largura === '');
  const rotulo = opcoes.find(opcao => opcao.valor === selecionado)?.rotulo;
  const variavelSelecionada = variavel?.valor === selecionado;
  return <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-muted/20 p-3" role="img"
    aria-label={`Comparação proporcional dos limites de imagem. Selecionado: ${rotulo}${variavelSelecionada ? ', tamanho variável' : ''}`}>
    <span className="text-xs font-medium">Comparação de tamanhos</span>
    <div className="relative h-24 w-40">
      {variavel && <div className={`absolute inset-0 rounded border-2 border-dashed ${variavelSelecionada ? 'border-primary bg-primary/5 ring-2 ring-primary' : 'border-muted-foreground/40'}`} aria-hidden="true" />}
      {camadas.map(opcao => <div key={opcao.valor} className="absolute bottom-2 left-2" aria-hidden="true">
        <AmostraImagem largura={opcao.largura} selecionada={selecionado === opcao.valor} />
      </div>)}
    </div>
    <span className="text-xs font-medium text-primary">Selecionado: {rotulo}</span>
    {variavel && <span className="text-center text-xs text-muted-foreground">Tracejado: tamanho variável da origem</span>}
  </div>;
}
