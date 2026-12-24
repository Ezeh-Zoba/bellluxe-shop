# Discounts, referral credit and payment idempotency

## Discount codes
- Created by newsletter signup (`BELL5-XXXXXX`, locked to the email, single use, first order only) or by an admin.
- Validated on the server at preview and again when the order is placed. Percent or fixed amount, taken off the item subtotal only (never shipping), never more than the subtotal.
- **Single-use codes are held, then spent.** When an order is placed the code is *held* for that order in one atomic database step (a Firestore transaction on the live adapter). While held, any other checkout gets "being used on another order right now". The hold ends when the order is cancelled or the payment fails, or after 60 minutes. The same customer coming back after a failed payment simply takes their own hold over. When payment succeeds the code is *redeemed* (also atomic and idempotent).
- Codes that are not single-use are never held.

## Referral credit
- A new user signs up with a referral code. On their first paid order both people get `settings.referralReward` naira of credit.
- Credit is reserved on an order at checkout, deducted once when payment is confirmed, and restored once if a paid order is cancelled or refunded. Always leaves at least NGN 100 payable (Paystack cannot charge 0).
- Known limits (not changed): a second account on another email is not detected; the reward is not reversed if the referred customer's first order is refunded later; there is no minimum order value for the reward.

## Payment idempotency
- The webhook and the callback can both arrive. `markOrderPaid` now begins with `db.claimPendingOrder()`, an atomic pending-to-paid write: exactly one caller wins and does the side effects (stock, code redemption, referral reward, emails); the other returns the stored order untouched. The in-process lock stays as an extra guard but is no longer what the correctness depends on.
