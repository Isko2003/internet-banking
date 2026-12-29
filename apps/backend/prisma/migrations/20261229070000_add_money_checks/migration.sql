-- NOT VALID: köhnə sətirlər yoxlanmır (migration mövcud data səbəbindən dayanmır),
-- amma bundan sonrakı hər INSERT/UPDATE yoxlanır.
ALTER TABLE "Account" ADD CONSTRAINT "Account_balance_nonnegative" CHECK ("balance" >= 0) NOT VALID;
ALTER TABLE "Account" ADD CONSTRAINT "Account_blockedAmount_nonnegative" CHECK ("blockedAmount" >= 0) NOT VALID;
ALTER TABLE "Card" ADD CONSTRAINT "Card_dailyLimit_nonnegative" CHECK ("dailyLimit" >= 0) NOT VALID;
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_amount_positive" CHECK ("amount" > 0) NOT VALID;
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_amounts_valid" CHECK ("amount" > 0 AND "fee" >= 0 AND "finalAmount" > 0) NOT VALID;
ALTER TABLE "UserTransfer" ADD CONSTRAINT "UserTransfer_amounts_valid" CHECK ("amount" > 0 AND "fee" >= 0) NOT VALID;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_positive" CHECK ("amount" > 0) NOT VALID;
ALTER TABLE "TransferTemplate" ADD CONSTRAINT "TransferTemplate_amount_positive" CHECK ("amount" > 0) NOT VALID;
