import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { AvisoLegendaIa } from './useGeracaoLegendaIa';

interface Props {
  aviso: AvisoLegendaIa;
  rotuloAplicar: string;
  onAplicar: (texto: string) => void;
  onCopiar: (texto: string) => void;
  onAguardar: () => void;
  onCancelarOperacao: () => void;
  onUsarModelo: (modelo: string) => void;
  onTentarNovamente: () => void;
  onDescartar: () => void;
}

export function AvisoGeracaoLegenda({ aviso, rotuloAplicar, onAplicar, onCopiar, onAguardar, onCancelarOperacao, onUsarModelo, onTentarNovamente, onDescartar }: Props) {
  const [texto, setTexto] = useState('');
  const proposta = aviso.tipo === 'proposta' ? aviso.texto : '';

  useEffect(() => setTexto(proposta), [proposta]);

  return (
    <div role="status" className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs">
      <p>
        {aviso.tipo === 'ocupada'
          ? aviso.aguardando ? 'Aguardando a outra operação de IA terminar...' : 'Há outra operação de IA em andamento.'
          : aviso.mensagem}
      </p>
      {aviso.tipo === 'proposta' && (
        <Textarea aria-label="Legenda sugerida" rows={3} className="text-xs" value={texto} onChange={evento => setTexto(evento.target.value)} />
      )}
      <div className="flex flex-wrap gap-1">
        {aviso.tipo === 'ocupada' && (
          <>
            {!aviso.aguardando && <Button type="button" size="sm" className="h-7 text-xs" onClick={onAguardar}>Aguardar</Button>}
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onCancelarOperacao}>Cancelar operação</Button>
          </>
        )}
        {aviso.tipo === 'modelo' && aviso.modelo && (
          <Button type="button" size="sm" className="h-7 text-xs" onClick={() => onUsarModelo(aviso.modelo!.id)}>Usar {aviso.modelo.rotulo}</Button>
        )}
        {aviso.tipo === 'proposta' && (
          <>
            <Button type="button" size="sm" className="h-7 text-xs" disabled={!texto.trim()} onClick={() => onAplicar(texto.replace(/\s+/g, ' ').trim())}>{rotuloAplicar}</Button>
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" disabled={!texto.trim()} onClick={() => onCopiar(texto.trim())}>Copiar</Button>
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onTentarNovamente}>Tentar novamente</Button>
          </>
        )}
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={onDescartar}>
          {aviso.tipo === 'ocupada' && aviso.aguardando ? 'Desistir' : 'Descartar'}
        </Button>
      </div>
    </div>
  );
}
