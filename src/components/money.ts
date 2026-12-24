// Naira amounts, whole naira (NGN): used for the Db, quotes, orders and Paystack amounts, and by every
// screen that is always Nigerian (orders, rewards, shipping rates). Storefront prices that follow the
// shopper's market use `useMarket().fmt` instead. Both go through the pricing module so output is identical.
import { formatMoney } from '@/lib/pricing/money'

export const money = (n: number): string => formatMoney(n, 'NGN')
