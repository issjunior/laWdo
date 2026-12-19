# Plano: `.bkp` individual cifrado, com a conversa da IA

## Progresso

Itens 1 a 6 implementados em `feature/assistente-ia-painel`.

**Verificado:** `type-check`, `lint`, `npm test`, com os testes de regressão da tabela abaixo, e o smoke E2E. No Electron, com dois perfis isolados e dados fictícios: exportação sem texto legível, recusa do `.bkp` antigo, nova tentativa após senha errada, e restauração do laudo com a conversa sobre REP existente.

**Pendente:**

- conferência no Electron com figuras e **Ver no laudo**, sem a conversa e com laudo concluído;
- restauração no Google Drive simulado de uma cópia no pacote interno anterior à cifragem.

## Contexto

Trata a seção 7 de `spec/01 planejamento/painel_ia.md`. O formato interno `LAWDO-LAUDO-1` não tem cifragem: laudo, dados da REP e figuras ficam legíveis para quem tiver o arquivo. O `.bkp` é o meio de entregar um laudo a outro perito, funciona sem internet e sem conta institucional. Por isso é cifrado com senha, leva a conversa de laudo em andamento e é restaurado pela mesma tela de importação.

## Decisões

| Tema | Decisão |
| --- | --- |
| Senha | Própria do arquivo, mínimo de 8 caracteres, digitada e confirmada a cada exportação. Sem recuperação. |
| Formato | Somente cifrado. `.bkp` antigos **deixam de ser importados**. |
| Versões anteriores do laWdo | Não abrem o `.bkp` novo. |
| Conversa | Caixa "Incluir a conversa do Assistente IA", marcada, só em laudo Em andamento. |
| Versão do banco | Registrada no manifesto, mas não exigida na importação. |
| Senha errada | Recusada antes de decifrar o arquivo, sem gravar nada em disco. |
| Aviso da senha | Uma linha abaixo do campo: própria do arquivo, mínimo e sem recuperação, na exportação; definida na exportação, na importação. |
| Google Drive | **Não muda.** Segue com o pacote interno `LAWDO-LAUDO-1` cifrado como `LAWDO-DRIVE-1`. As cópias já enviadas continuam restauráveis, e o envio automático não tem senha para pedir. |

A recusa dos antigos vale só para o arquivo escolhido pelo perito. Os módulos do formato interno permanecem, pois o Drive depende deles.

## O que já existe e será reaproveitado

| Módulo (`src/`) | Uso |
| --- | --- |
| `main/services/backup-arquivo.service.ts` (`criarArquivoBackup`, `extrairArquivoBackup`) | Contêiner AES-256-GCM + scrypt do `.bkp`. Nenhuma cifragem nova. |
| `main/services/laudo-bkp.service.ts` | Montagem do pacote, validação, prévia e importação. `importarBkpLaudo`, `remapearConversa` e `analisarConflitosBkp` ficam como estão. |
| `main/services/conversa-ia.service.ts` (`lerParaCopia`, `substituir`) | Leitura e restauração da conversa. |
| `main/ipc/handlers/laudo-bkp.handlers.ts` | Seleção, prévia, expiração e conferência do hash do arquivo. |
| `main/ipc/handlers/backup.handlers.ts` | Modelo para a senha: enviada em `analisar` e de novo ao confirmar, sem guardar no main. |
| `renderer/components/ui/campo-segredo.tsx` | Campo de senha com mostrar/ocultar. |
| `renderer/components/laudo/ImportarBkpLaudo.tsx` | Já mostra os avisos de conversa na prévia. |

## Implementação

### 1. Contêiner (`backup-arquivo.service.ts`)
- Acrescentar `'laudo'` a `TipoBackup` e à validação de `tipo` em `extrairPayload`.
- Adotar o `nomeSeguro` mais rígido de `laudo-bkp-arquivo.service.ts` (nomes reservados do Windows, segmentos terminados em ponto ou espaço) e recusar nomes repetidos no manifesto. O `.bkp` pode vir de outra pessoa.
- Ao receber a assinatura `LAWDO-LAUDO-1`, informar: arquivo de versão anterior, sem cifragem, não é mais aceito; exporte novamente na origem.
- Em `backup.handlers.ts`, manter `'laudo'` recusado em Backup completo e Configuração, com um tipo que o exclua.

### 2. Pacote do laudo (`laudo-bkp.service.ts`)
- Separar a montagem das entradas (`laudo.json`, `imagens/*`, `conversa-ia.json`) da gravação:
  - `exportarPacoteLaudo(...)`: formato interno, via `criarArquivoLaudo`, usado pelo Drive.
  - `exportarBkpLaudo(laudoId, destino, senha, opcoes)`: via `criarArquivoBackup(..., 'laudo', ...)`.
- Separar a leitura do mesmo modo: `lerPacoteLaudo` (Drive) e `lerBkpLaudo(arquivo, senha, diretorio)`, ambos com uma única validação pós-extração (lista exata de entradas, hash das imagens, `validarPacoteConteudo`).
- Nessa validação, manter o limite de 64 MB para `.json` antes do `JSON.parse`. No `.bkp`, exigir `tipo === 'laudo'`.
- Em `google-drive.service.ts`, apenas trocar os nomes chamados (envio, validação após upload, migração de chave e restauração).

### 3. IPC e contratos
- `laudo:exportarBkp(laudoId, senha, incluirConversa)` e `laudo:analisarBkp(selecaoId, senha)`; `laudo:importarBkp(operacaoId, senha, confirmar)`.
- O main valida tipo e tamanho mínimo da senha. A senha não é guardada no estado da operação nem registrada em log.
- Atualizar `ApiBkpLaudo` e a constante de tamanho mínimo em `shared/types/laudo-bkp.types.ts`, `preload/index.ts` e o stub em `renderer/index.tsx`. Os canais não mudam.

### 4. Exportação (interface)
- Novo `renderer/components/laudo/ExportarBkpLaudoDialog.tsx`, aberto por `handleExportar('bkp')` em `LaudosPage.tsx` depois de salvar a edição e antes do "Salvar como".
- Conteúdo: senha, confirmação, aviso de que não há recuperação e, em laudo Em andamento, a caixa da conversa.
- Se houver `falhaConversa`, avisar no diálogo que a conversa do arquivo pode estar desatualizada.
- O toast passa a dizer se a conversa foi solicitada, no lugar de "não acompanha este arquivo".

### 5. Restauração (interface, `ImportarBkpLaudo.tsx`)
- Fluxo: selecionar arquivo → informar senha → prévia → confirmar.
- Senha errada mantém a seleção e permite tentar de novo. A seleção expirada pede o arquivo novamente.
- A senha fica só no estado do componente e é limpa ao fechar ou concluir.

### 6. Recusa antecipada da senha errada
- Todo contêiner começa com os 4 bytes de tamanho e `{"nome":"manifesto.json",`. O AES-GCM permite decifrar esse trecho sem a tag, então `extrairArquivoBackup` o confere antes de criar o destino. Vale para Backup completo, configuração e `.bkp`, sem mudança de formato.
- A conferência só recusa cedo. Com a senha certa, a decifragem completa e a verificação da tag continuam antes de qualquer uso do conteúdo.
- `laudo:analisarBkp` chama `conferirSenhaBackup` antes de calcular o hash do arquivo, ao custo de uma derivação a mais quando a senha está certa.

## Ordem e branch

Continuar em `feature/assistente-ia-painel`, pois a conversa ainda não está no `main`, com commit próprio quando solicitado. Primeiro passo: registrar este plano em `spec/01 planejamento/bkp_cifrado.md`. Depois, itens 1 a 5.

## Testes de regressão (antes do PR)

| Suíte em `src/__tests__/` | Cenários |
| --- | --- |
| `main/backup-arquivo.service.test.ts` | Tipo `laudo`, nomes reservados e repetidos, entradas não declaradas, mensagem para `.bkp` antigo. |
| `main/laudo-bkp.integration.test.ts` | Ida e volta cifrada com e sem conversa; senha errada; `.lawdo-backup` renomeado recusado; pacote interno do Drive continua legível. |
| `main/laudo-bkp.handlers.test.ts` | Senha inválida recusada, nova tentativa e senha não retida. |
| `renderer/importar-bkp-laudo.component.test.tsx` | Etapa de senha e erro com nova tentativa. |
| `renderer/exportar-bkp-laudo-dialog.component.test.tsx` | Confirmação divergente, caixa da conversa conforme o status. |
| `main/google-drive.*.test.ts` | Ajuste dos nomes simulados. |

## Verificação

1. `npm run type-check`, `npm run lint` e `npm test`.
2. No Electron, com perfil isolado e dados fictícios:
   - exportar laudo em andamento com conversa e figuras, conferir que o arquivo não tem texto legível;
   - importar em outro perfil e conferir laudo, figuras, conversa e **Ver no laudo**;
   - repetir sem a conversa, com senha errada, sobre laudo existente e com laudo concluído;
   - tentar um `.bkp` antigo e conferir a mensagem.
3. Google Drive simulado: restaurar uma cópia gerada antes da mudança.

## Specs (via `/spec`, com aprovação)

- `spec/03 laudo/laudo_ciclo_vida.md`, "Portabilidade por BKP".
- `spec/14 backup/backup_usuario.md`, modalidade `laudo` no contêiner.
- `spec/01 planejamento/painel_ia.md`: tabela da seção 3.4, "Limites conhecidos" da etapa 5 e seção 7.
- `spec/03 laudo/exportar_laudo.md`, "BKP individual do laudo".
- `spec/14 backup/google_drive.md`: apenas conferir.
