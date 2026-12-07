export function compararVersoes(primeira, segunda) {
  const partes = versao => versao.split(/[.+-]/).slice(0, 3).map(Number);
  const [a1, b1, c1] = partes(primeira);
  const [a2, b2, c2] = partes(segunda);
  return a1 - a2 || b1 - b2 || c1 - c2 || primeira.localeCompare(segunda);
}
