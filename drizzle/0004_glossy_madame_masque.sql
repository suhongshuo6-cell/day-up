CREATE TABLE `threads` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`label` text NOT NULL,
	`text` text NOT NULL,
	`due_date` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `threads_once` ON `threads` (`user_id`,`label`,`due_date`);--> statement-breakpoint
CREATE INDEX `threads_user` ON `threads` (`user_id`,`due_date`);--> statement-breakpoint
ALTER TABLE `messages` ADD `mood` text;--> statement-breakpoint
ALTER TABLE `users` ADD `spice` text DEFAULT '本色' NOT NULL;