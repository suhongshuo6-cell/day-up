CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_hash` text NOT NULL,
	`name` text NOT NULL,
	`props_json` text DEFAULT '{}' NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_name_at` ON `events` (`name`,`at`);--> statement-breakpoint
CREATE INDEX `events_user` ON `events` (`user_hash`,`at`);--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`message_id` text NOT NULL,
	`companion_id` text NOT NULL,
	`kind` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`text_snapshot` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_once` ON `feedback` (`user_id`,`message_id`,`kind`);--> statement-breakpoint
CREATE INDEX `feedback_status` ON `feedback` (`status`,`created_at`);--> statement-breakpoint
ALTER TABLE `days` ADD `energy` text;--> statement-breakpoint
ALTER TABLE `days` ADD `time_budget` text;--> statement-breakpoint
ALTER TABLE `days` ADD `checkin_at` text;--> statement-breakpoint
ALTER TABLE `days` ADD `wrapup_note` text;--> statement-breakpoint
ALTER TABLE `days` ADD `wrapup_at` text;--> statement-breakpoint
ALTER TABLE `days` ADD `back_choice` text;--> statement-breakpoint
ALTER TABLE `goals` ADD `restart_from` text;--> statement-breakpoint
ALTER TABLE `goals` ADD `restart_until` text;--> statement-breakpoint
ALTER TABLE `users` ADD `adult_at` text;--> statement-breakpoint
ALTER TABLE `users` ADD `quiet_date` text;