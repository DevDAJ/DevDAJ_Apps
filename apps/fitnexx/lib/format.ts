/** "1 exercise", "3 exercises"; pass `many` for irregular plurals. */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Spelled-out macros, e.g. "Protein 67 g · Carbs 0 g · Fat 3 g". */
export function formatMacros(m: { protein: number; carbs: number; fat: number }): string {
  return `Protein ${m.protein} g · Carbs ${m.carbs} g · Fat ${m.fat} g`;
}
