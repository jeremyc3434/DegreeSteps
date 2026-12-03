import {sqliteTable,text,integer,index,uniqueIndex,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';

// One Course Help monthly-plan record per account. Stripe identifiers and dates only:
// no card, address, email or coursework is stored. Every webhook re-fetches the
// subscription from Stripe and overwrites this row, so replays are harmless.
export const learningSubscriptions=sqliteTable('learning_subscriptions',{
  userId:text('user_id').primaryKey(),
  customerId:text('customer_id').notNull(),
  subscriptionId:text('subscription_id').notNull(),
  priceId:text('price_id').notNull(),
  status:text('status').notNull(),
  livemode:integer('livemode').notNull(),
  currentPeriodEnd:integer('current_period_end').notNull(),
  accessUntil:integer('access_until').notNull(),
  cancelAtPeriodEnd:integer('cancel_at_period_end').notNull().default(0),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  uniqueIndex('learning_subscriptions_customer').on(t.customerId),
  uniqueIndex('learning_subscriptions_subscription').on(t.subscriptionId),
  index('learning_subscriptions_access').on(t.livemode,t.status,t.accessUntil),
  check('learning_subscriptions_status',sql`${t.status} IN ('incomplete','incomplete_expired','trialing','active','past_due','unpaid','canceled','paused')`),
  check('learning_subscriptions_ids',sql`${t.customerId} GLOB 'cus_*' AND length(${t.customerId}) BETWEEN 8 AND 255 AND ${t.subscriptionId} GLOB 'sub_*' AND length(${t.subscriptionId}) BETWEEN 8 AND 255 AND ${t.priceId} GLOB 'price_*' AND length(${t.priceId}) BETWEEN 10 AND 255`),
  check('learning_subscriptions_flags',sql`${t.livemode} IN (0,1) AND ${t.cancelAtPeriodEnd} IN (0,1)`),
  check('learning_subscriptions_dates',sql`${t.currentPeriodEnd}>=0 AND ${t.accessUntil}>=0 AND ${t.accessUntil}<=${t.currentPeriodEnd}`)
]);
