import { useRef, useState } from 'react';
import type { ReferenciaOrigemGdl } from '@shared/types/b602-gdl.types';
import { FormControl } from '@/components/forms/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const MANUAL = 'manual';

interface NumeroOrigemSelectProps {
  rotulo: string;
  placeholder: string;
  valor: string;
  referencias: ReferenciaOrigemGdl[];
  className?: string;
  formatar?: (numero: string) => string;
  onValorChange: (valor: string) => void;
}

/** Uma opção por número, com todos os tipos de origem que o informaram. */
function agruparPorNumero(referencias: ReferenciaOrigemGdl[], formatar: (numero: string) => string) {
  const tipos = new Map<string, Set<string>>();
  for (const referencia of referencias) {
    const numero = formatar(referencia.numero);
    if (numero) tipos.set(numero, (tipos.get(numero) ?? new Set()).add(referencia.tipo));
  }
  return Array.from(tipos, ([numero, nomes]) => ({ numero, rotulo: `${[...nomes].join(', ')} — ${numero}` }));
}

/** Número de BO ou IP: lista as origens do GDL e, sem elas, é um campo de texto. */
export function NumeroOrigemSelect({
  rotulo, placeholder, valor, referencias, className, formatar = numero => numero, onValorChange,
}: NumeroOrigemSelectProps) {
  const interacaoUsuarioRef = useRef(false);
  const [manualEscolhido, setManualEscolhido] = useState(false);
  const opcoes = agruparPorNumero(referencias, formatar);

  const campoTexto = (
    <Input
      placeholder={placeholder}
      className={opcoes.length ? 'mt-2' : className}
      value={valor}
      onChange={evento => {
        setManualEscolhido(true);
        onValorChange(formatar(evento.target.value));
      }}
    />
  );
  if (!opcoes.length) return <FormControl>{campoTexto}</FormControl>;

  const selecionada = opcoes.find(opcao => opcao.numero === formatar(valor));
  const manual = manualEscolhido || Boolean(valor && !selecionada);

  // Só a ação do usuário altera o campo: abrir o formulário não pode marcá-lo como editado.
  const selecionar = (escolha: string): void => {
    if (!interacaoUsuarioRef.current) return;
    interacaoUsuarioRef.current = false;
    setManualEscolhido(escolha === MANUAL);
    if (escolha !== MANUAL) onValorChange(escolha);
  };

  return (
    <>
      <Select
        value={manual ? MANUAL : selecionada?.numero ?? ''}
        onValueChange={selecionar}
        onOpenChange={aberto => {
          if (!aberto) interacaoUsuarioRef.current = false;
        }}
      >
        <FormControl>
          <SelectTrigger
            aria-label={rotulo}
            className={className}
            onPointerDown={() => { interacaoUsuarioRef.current = true; }}
            onKeyDown={() => { interacaoUsuarioRef.current = true; }}
          >
            <SelectValue placeholder="Selecione..." />
          </SelectTrigger>
        </FormControl>
        <SelectContent>
          <div className="px-2 py-1.5 text-sm font-semibold">Origens cadastradas nesta REP</div>
          {opcoes.map(opcao => (
            <SelectItem key={opcao.numero} value={opcao.numero}>{opcao.rotulo}</SelectItem>
          ))}
          <div className="-mx-1 my-1 h-px bg-muted" />
          <SelectItem value={MANUAL}>Preenchimento manual</SelectItem>
        </SelectContent>
      </Select>
      {manual && campoTexto}
    </>
  );
}
