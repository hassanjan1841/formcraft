export function formatMoney(amount: number, currency: string): string {
  if (amount === 0) return 'Free'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100)
}
