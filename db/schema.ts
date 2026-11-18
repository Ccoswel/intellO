import {sql} from 'drizzle-orm';
import {sqliteTable,text,integer,index,check} from 'drizzle-orm/sqlite-core';
export const accounts=sqliteTable('accounts',{
 id:text('id').primaryKey(),identityId:text('identity_id').notNull().unique(),username:text('username').notNull().unique(),name:text('name').notNull(),bio:text('bio').notNull().default(''),avatar:text('avatar'),balance:integer('balance').notNull().default(280),checkin:text('checkin').notNull().default(''),joinedAt:integer('joined_at').notNull()
},t=>[check('accounts_balance_nonnegative',sql`${t.balance} >= 0`)]);
export const posts=sqliteTable('posts',{id:text('id').primaryKey(),author:text('author').notNull().references(()=>accounts.id,{onDelete:'cascade'}),body:text('body').notNull(),createdAt:integer('created_at').notNull()},t=>[index('posts_author_idx').on(t.author)]);
export const comments=sqliteTable('comments',{id:text('id').primaryKey(),postId:text('post_id').notNull(),author:text('author').notNull().references(()=>accounts.id,{onDelete:'cascade'}),text:text('text').notNull(),createdAt:integer('created_at').notNull()},t=>[index('comments_post_idx').on(t.postId)]);
export const saved=sqliteTable('saved',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),postId:text('post_id').notNull()});
export const follows=sqliteTable('follows',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),targetId:text('target_id').notNull()});
export const ledger=sqliteTable('ledger',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),amount:integer('amount').notNull(),title:text('title').notNull(),createdAt:integer('created_at').notNull()},t=>[index('ledger_user_idx').on(t.userId)]);
export const tips=sqliteTable('tips',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),postId:text('post_id').notNull(),amount:integer('amount').notNull(),createdAt:integer('created_at').notNull()});
export const shares=sqliteTable('shares',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),postId:text('post_id').notNull()});
export const feedback=sqliteTable('feedback',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),text:text('text').notNull(),createdAt:integer('created_at').notNull()});
