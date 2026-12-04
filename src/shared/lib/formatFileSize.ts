const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

export function formatFileSize(bytes: number) {
  if (bytes < 1_000) return `${numberFormat.format(bytes)} o`
  if (bytes < 1_000_000) return `${numberFormat.format(bytes / 1_000)} Ko`
  return `${numberFormat.format(bytes / 1_000_000)} Mo`
}
