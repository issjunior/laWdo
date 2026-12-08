import { z } from 'zod';

// A senha só pode ficar em branco quando há uma guardada para o mesmo usuário.
export function criarCredenciaisProxySchema(usuarioSalvo?: string) {
  return z.object({
    usuario: z.string().trim().min(1, 'Informe o usuário do proxy').max(256, 'Usuário muito longo'),
    senha: z.string().max(1024, 'Senha muito longa'),
  }).superRefine((valores, contexto) => {
    if (!valores.senha && valores.usuario !== usuarioSalvo) {
      contexto.addIssue({ code: z.ZodIssueCode.custom, path: ['senha'], message: 'Informe a senha do proxy' });
    }
  });
}

export type CredenciaisProxyFormValues = z.infer<ReturnType<typeof criarCredenciaisProxySchema>>;
