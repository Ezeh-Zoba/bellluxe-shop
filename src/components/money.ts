// Prices are whole naira (NGN) everywhere: the Db, quotes, orders and Paystack amounts.
// Hand-rolled grouping (not Intl) so server and browser always render the same string.

export const money = (n: number): string => {
  const v = Math.round(Number.isFinite(n) ? n : 0)
  return `${v < 0 ? '-' : ''}₦${Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`
}
