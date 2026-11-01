CREATE TABLE `companion_stories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`companion_id` text NOT NULL,
	`week_start` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`beats_json` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companion_stories_once` ON `companion_stories` (`user_id`,`companion_id`,`week_start`);--> statement-breakpoint
CREATE INDEX `companion_stories_user` ON `companion_stories` (`user_id`,`week_start`);