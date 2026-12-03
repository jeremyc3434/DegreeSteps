import {sqliteTable,text,integer,index,uniqueIndex,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';

// Opt-in weekly reminder settings. The digest is counts only (for example {"due":3}):
// no assignment titles, course names or student text are ever stored in D1.
export const learningReminders=sqliteTable('learning_reminders',{
  userId:text('user_id').primaryKey(),
  email:text('email').notNull(),
  optIn:integer('opt_in').notNull().default(0),
  weekday:integer('weekday').notNull().default(1),
  localHour:integer('local_hour').notNull().default(9),
  timezone:text('timezone').notNull(),
  digestJson:text('digest_json'),
  digestUpdatedAt:integer('digest_updated_at'),
  lastSentWeek:text('last_sent_week'),
  unsubscribeTokenHash:text('unsubscribe_token_hash')
},t=>[
  index('learning_reminders_due').on(t.optIn,t.weekday),
  uniqueIndex('learning_reminders_unsubscribe').on(t.unsubscribeTokenHash),
  check('learning_reminders_opt_in',sql`${t.optIn} IN (0,1)`),
  check('learning_reminders_schedule',sql`${t.weekday} BETWEEN 0 AND 6 AND ${t.localHour} BETWEEN 0 AND 23`),
  check('learning_reminders_timezone',sql`length(${t.timezone}) BETWEEN 1 AND 64`),
  check('learning_reminders_email',sql`length(${t.email}) BETWEEN 3 AND 320`),
  check('learning_reminders_digest',sql`${t.digestJson} IS NULL OR (json_valid(${t.digestJson}) AND length(${t.digestJson})<=1000)`),
  check('learning_reminders_week',sql`${t.lastSentWeek} IS NULL OR length(${t.lastSentWeek}) BETWEEN 7 AND 10`),
  check('learning_reminders_token',sql`${t.unsubscribeTokenHash} IS NULL OR length(${t.unsubscribeTokenHash})=64`)
]);
