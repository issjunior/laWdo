import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LIMITE_TEXTO_CROQUI } from '@shared/croqui/documento';
import type {
  AnotacaoCroqui, CotaCroqui, EstiloLinhaCroqui, ExtremidadeCota, ObjetoCroqui, SetaCroqui, TextoCroqui, TrajetoriaCroqui,
} from '@shared/types/croqui.types';
import { NOMES_ANCORAS } from '@shared/croqui/catalogo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CampoMarcacao, CampoNumero, CampoSelecao } from './campos';
import { CORES_LINHA, estiloResolvido, PONTAS, TRACOS } from './estilo';
import { textoDoBalao } from './formasAnotacoes';
import { nomeDoObjeto } from './nomes';
import { CORES_VEICULO } from './objetos';

type AlterarObjeto = (objeto: ObjetoCroqui, chave?: string) => void;

const ROTULOS = {
  cota: { texto: 'Medida', exemplo: 'Ex.: 3,20 m' },
  seta: { texto: 'Texto', exemplo: 'Ex.: sentido do V1' },
  balao: { texto: 'Texto do balão', exemplo: 'Identificador do objeto' },
  circulo: { texto: 'Texto', exemplo: 'Ex.: área de colisão' },
};

/** Aparência comum às medições e às linhas. */
function CamposTraco({ anotacao, onAlterarObjeto }: { anotacao: CotaCroqui | SetaCroqui; onAlterarObjeto: AlterarObjeto }) {
  const estilo = estiloResolvido(anotacao.tipo, anotacao.estilo);
  const alterar = (campos: EstiloLinhaCroqui, chave?: string) => onAlterarObjeto({ ...anotacao, estilo: { ...anotacao.estilo, ...campos } }, chave);
  return <>
    <CampoSelecao rotulo="Traço" valor={estilo.traco} opcoes={TRACOS} onAlterar={traco => alterar({ traco })} />
    <CampoSelecao rotulo="Ponta no início" valor={estilo.inicio} opcoes={PONTAS} onAlterar={inicio => alterar({ inicio })} />
    <CampoSelecao rotulo="Ponta no fim" valor={estilo.fim} opcoes={PONTAS} onAlterar={fim => alterar({ fim })} />
    <CampoNumero rotulo="Espessura na figura (mm)" valor={estilo.espessura / 10} minimo={0.2} maximo={3}
      onAlterar={mm => alterar({ espessura: mm * 10 }, `espessura:${anotacao.id}`)} />
    <CampoSelecao rotulo="Cor" valor={estilo.cor} opcoes={CORES_LINHA} onAlterar={cor => alterar({ cor })} />
  </>;
}

export function CamposAnotacao({ anotacao, objetos, onAlterarObjeto }: {
  anotacao: AnotacaoCroqui; objetos: ObjetoCroqui[]; onAlterarObjeto: AlterarObjeto;
}) {
  const descrever = (ponta: ExtremidadeCota) => {
    if (ponta.tipo === 'livre') return 'ponto livre';
    const alvo = objetos.find(objeto => objeto.id === ponta.objetoId);
    const nome = alvo ? ('rotulo' in alvo && alvo.rotulo) || nomeDoObjeto(alvo).toLowerCase() : 'objeto';
    return ponta.ancora === 'centro' ? `${nome} (centro)` : `${nome} (${NOMES_ANCORAS[ponta.ancora] ?? ponta.ancora})`;
  };
  const pontas: [string, ExtremidadeCota][] = anotacao.tipo === 'balao' ? [['Aponta para', anotacao.alvo]]
    : anotacao.tipo === 'circulo' ? [['Centro', anotacao.centro]]
      : [['Início', anotacao.inicio], ['Fim', anotacao.fim]];
  const { texto, exemplo } = ROTULOS[anotacao.tipo];
  return <>
    <Label className="grid gap-1.5">
      {texto}
      <Input key={anotacao.id} autoFocus={anotacao.tipo === 'cota' && !anotacao.texto}
        placeholder={anotacao.tipo === 'balao' ? textoDoBalao({ ...anotacao, texto: '' }, objetos) : exemplo}
        value={anotacao.texto} maxLength={LIMITE_TEXTO_CROQUI}
        onChange={evento => onAlterarObjeto({ ...anotacao, texto: evento.target.value }, `medida:${anotacao.id}`)}
        onKeyDown={evento => { if (evento.key === 'Enter') evento.currentTarget.blur(); }} />
    </Label>
    <dl className="grid gap-1 text-sm">
      {pontas.map(([nome, ponta]) => <div key={nome}><dt className="text-xs text-muted-foreground">{nome}</dt><dd>{descrever(ponta)}</dd></div>)}
    </dl>
    {(anotacao.tipo === 'cota' || anotacao.tipo === 'seta') && <CamposTraco anotacao={anotacao} onAlterarObjeto={onAlterarObjeto} />}
    {anotacao.tipo === 'circulo' && <>
      <CampoNumero rotulo="Raio na figura (mm)" valor={anotacao.raio / 10} minimo={1} maximo={150} onAlterar={mm => onAlterarObjeto({ ...anotacao, raio: mm * 10 }, `raio:${anotacao.id}`)} />
      <CampoMarcacao rotulo="Linha tracejada" marcado={anotacao.tracejado} onAlterar={tracejado => onAlterarObjeto({ ...anotacao, tracejado })} />
    </>}
    {anotacao.tipo !== 'balao' && anotacao.deslocamentoTexto && (
      <Button type="button" variant="outline" size="sm" onClick={() => {
        const semDeslocamento = { ...anotacao };
        delete semDeslocamento.deslocamentoTexto;
        onAlterarObjeto(semDeslocamento);
      }}>Reposicionar texto automaticamente</Button>
    )}
    <p className="text-xs text-muted-foreground">{anotacao.tipo === 'cota'
      ? 'A medida é a digitada: o desenho não tem escala.'
      : anotacao.tipo === 'balao' ? 'Em branco, o balão acompanha o identificador do objeto.' : 'Arraste os pontos para prendê-los a outro objeto.'}
      {anotacao.tipo !== 'balao' && anotacao.texto && ' A alça verde move somente o texto.'}</p>
  </>;
}

export function CamposTexto({ objeto, onAlterarObjeto }: { objeto: TextoCroqui; onAlterarObjeto: AlterarObjeto }) {
  const alterar = (campos: Partial<TextoCroqui>, campo: string) => onAlterarObjeto({ ...objeto, ...campos }, `${campo}:${objeto.id}`);
  return <>
    <div className="grid gap-1.5">
      <Label htmlFor={`texto-${objeto.id}`}>Conteúdo</Label>
      <Textarea id={`texto-${objeto.id}`} value={objeto.texto} maxLength={LIMITE_TEXTO_CROQUI} rows={3} onChange={evento => alterar({ texto: evento.target.value }, 'texto')} />
    </div>
    <CampoNumero rotulo="Altura da letra (mm)" valor={objeto.tamanho / 10} minimo={1.5} maximo={20} onAlterar={mm => alterar({ tamanho: mm * 10 }, 'tamanho')} />
    <CampoNumero rotulo="Rotação (graus)" valor={objeto.rotacao} minimo={-180} maximo={180} onAlterar={rotacao => alterar({ rotacao }, 'rotacao')} />
  </>;
}

export function CamposTrajetoria({ trajetoria, onAlterarObjeto }: { trajetoria: TrajetoriaCroqui; onAlterarObjeto: AlterarObjeto }) {
  return <>
    <Label className="grid gap-1.5">
      Identificação
      <Input value={trajetoria.rotulo} maxLength={LIMITE_TEXTO_CROQUI} onChange={evento => onAlterarObjeto({ ...trajetoria, rotulo: evento.target.value }, `rotulo:${trajetoria.id}`)} />
    </Label>
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">Cor</span>
      <div className="flex flex-wrap gap-2">
        {CORES_VEICULO.map(cor => (
          <button key={cor.valor} type="button" aria-label={cor.nome} aria-pressed={trajetoria.cor === cor.valor}
            className={cn('h-7 w-7 rounded-full border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', cor.classe, trajetoria.cor === cor.valor && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
            onClick={() => onAlterarObjeto({ ...trajetoria, cor: cor.valor })} />
        ))}
      </div>
    </div>
    <p className="text-xs text-muted-foreground">Arraste os pontos para ajustar o percurso; a seta indica o fim.</p>
  </>;
}
