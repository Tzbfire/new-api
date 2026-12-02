/** Server-managed appearance. Unknown/missing values use a stable neutral theme. */
export function getPlanAppearance(
  planId: number,
  theme?: string | null,
): 'cobalt' | 'sand' | 'sage' | 'graphite' {
  if (theme === 'cobalt' || theme === 'sand' || theme === 'sage' || theme === 'graphite')
    return theme
  if (!Number.isSafeInteger(planId) || planId <= 0) return 'graphite'
  const palettes = ['sage', 'graphite', 'sand'] as const
  return palettes[planId % palettes.length]
}
