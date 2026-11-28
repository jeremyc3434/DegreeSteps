ALTER TABLE `learning_billing_accounts` ADD `writing_granted` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `learning_billing_accounts` ADD `study_granted` integer DEFAULT 10 NOT NULL;--> statement-breakpoint
-- Old disabled-pilot attempts could create an account without granting any units.
-- Retained first-charge pilot runs prove a grant, even when they failed or remain pending.
-- Classify only grant metadata; balances, usage, paid orders and refunds stay intact.
UPDATE `learning_billing_accounts`
SET `writing_granted` = 0, `study_granted` = 0
WHERE `writing_remaining` = 0 AND `study_remaining` = 0
  AND `writing_granted` = 1 AND `study_granted` = 10
  AND NOT EXISTS (
    SELECT 1 FROM `learning_billing_runs` AS r
    WHERE r.user_id = learning_billing_accounts.user_id
      AND r.month = learning_billing_accounts.month
      AND r.first_charge = 1 AND r.credit_source = 'pilot'
  );
