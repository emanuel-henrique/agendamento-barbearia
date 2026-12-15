/** "  joão   DA silva " → "joao da silva": compara nomes sem acento, maiúscula ou espaço extra */
export function normalizeName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const CONNECTORS = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);

/**
 * "joão DA silva" → "João da Silva". Só mexe em nome digitado todo em minúscula
 * ou todo em maiúscula; quem escreveu com capricho ("McDonald") fica como está.
 */
export function prettyName(name: string) {
  const tidy = name.replace(/\s+/g, ' ').trim();
  if (tidy !== tidy.toLowerCase() && tidy !== tidy.toUpperCase()) return tidy;
  return tidy
    .split(' ')
    .map((word, i) => {
      const lower = word.toLocaleLowerCase('pt-BR');
      if (i > 0 && CONNECTORS.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
    })
    .join(' ');
}

/** Nome e sobrenome: pelo menos duas palavras com duas letras ou mais (sem contar "da", "de"...) */
export function isFullName(name: string) {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.replace(/[^\p{L}]/gu, '').length >= 2 && !CONNECTORS.has(w.toLowerCase()));
  return words.length >= 2;
}
