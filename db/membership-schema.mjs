import {sqliteTable,text,integer,index,uniqueIndex,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';

export const membershipSubscriptions=sqliteTable('membership_subscriptions',{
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
  uniqueIndex('membership_subscriptions_customer').on(t.customerId),
  uniqueIndex('membership_subscriptions_subscription').on(t.subscriptionId),
  index('membership_subscriptions_access').on(t.livemode,t.status,t.accessUntil),
  check('membership_subscriptions_status',sql`${t.status} IN ('incomplete','incomplete_expired','trialing','active','past_due','unpaid','canceled','paused')`),
  check('membership_subscriptions_ids',sql`${t.customerId} GLOB 'cus_*' AND length(${t.customerId}) BETWEEN 8 AND 255 AND ${t.subscriptionId} GLOB 'sub_*' AND length(${t.subscriptionId}) BETWEEN 8 AND 255 AND ${t.priceId} GLOB 'price_*' AND length(${t.priceId}) BETWEEN 10 AND 255`),
  check('membership_subscriptions_flags',sql`${t.livemode} IN (0,1) AND ${t.cancelAtPeriodEnd} IN (0,1)`),
  check('membership_subscriptions_dates',sql`${t.currentPeriodEnd}>=0 AND ${t.accessUntil}>=0 AND ${t.accessUntil}<=${t.currentPeriodEnd}`)
]);

export const membershipProgress=sqliteTable('membership_progress',{
  userId:text('user_id').notNull(),
  examCode:text('exam_code').notNull(),
  payload:text('payload').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  uniqueIndex('membership_progress_owner_exam').on(t.userId,t.examCode),
  check('membership_progress_exam',sql`length(${t.examCode}) BETWEEN 4 AND 32`),
  check('membership_progress_payload',sql`length(${t.payload}) BETWEEN 2 AND 20000`)
]);

export const membershipPla=sqliteTable('membership_pla',{
  userId:text('user_id').primaryKey(),
  schoolSlug:text('school_slug').notNull(),
  payload:text('payload').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  check('membership_pla_school',sql`length(${t.schoolSlug}) BETWEEN 1 AND 80`),
  check('membership_pla_payload',sql`length(${t.payload}) BETWEEN 2 AND 20000`)
]);
