CREATE TABLE `registration_challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`phone_hash` text NOT NULL,
	`masked` text NOT NULL,
	`mode` text NOT NULL,
	`provider` text NOT NULL,
	`code_hash` text NOT NULL,
	`nonce` text NOT NULL,
	`expires_at` integer NOT NULL,
	`sent_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`consumed_by` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `registration_challenges_phone_hash_unique` ON `registration_challenges` (`phone_hash`);--> statement-breakpoint
ALTER TABLE `phone_challenges` ADD `provider` text DEFAULT 'local' NOT NULL;