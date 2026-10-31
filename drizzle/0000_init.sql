CREATE TABLE `adjustments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`weekdays_json` text NOT NULL,
	`slot` integer NOT NULL,
	`title` text NOT NULL,
	`target` real NOT NULL,
	`unit` text NOT NULL,
	`kind` text NOT NULL,
	`summary` text NOT NULL,
	`source` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `adjustments_goal` ON `adjustments` (`goal_id`,`effective_from`);--> statement-breakpoint
CREATE TABLE `ai_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`ok` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ai_usage_user` ON `ai_usage` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `auth_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_attempts_key` ON `auth_attempts` (`key`,`created_at`);--> statement-breakpoint
CREATE TABLE `daily_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`stage_id` text NOT NULL,
	`date` text NOT NULL,
	`slot` integer NOT NULL,
	`title` text NOT NULL,
	`why` text NOT NULL,
	`kind` text NOT NULL,
	`target` real NOT NULL,
	`unit` text NOT NULL,
	`light_title` text,
	`light_target` real,
	`progress` real DEFAULT 0 NOT NULL,
	`use_light` integer DEFAULT 0 NOT NULL,
	`skipped` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_tasks_day_slot` ON `daily_tasks` (`user_id`,`goal_id`,`date`,`slot`);--> statement-breakpoint
CREATE INDEX `daily_tasks_goal_date` ON `daily_tasks` (`goal_id`,`date`);--> statement-breakpoint
CREATE TABLE `days` (
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`date` text NOT NULL,
	`mode` text NOT NULL,
	PRIMARY KEY(`user_id`, `goal_id`, `date`)
);
--> statement-breakpoint
CREATE TABLE `drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`input_json` text NOT NULL,
	`plan_json` text NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `drafts_user` ON `drafts` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`title` text NOT NULL,
	`short` text NOT NULL,
	`type` text NOT NULL,
	`outcome` text NOT NULL,
	`start_text` text NOT NULL,
	`budget_minutes` integer NOT NULL,
	`weeks` integer NOT NULL,
	`start_date` text NOT NULL,
	`deadline` text NOT NULL,
	`metric_name` text NOT NULL,
	`metric_unit` text NOT NULL,
	`metric_target` real NOT NULL,
	`metric_start` real,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `goals_user_status` ON `goals` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`companion_id` text NOT NULL,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`card_slot` integer,
	`opts_json` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `messages_user_created` ON `messages` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `metric_records` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`date` text NOT NULL,
	`value` real NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `metric_records_goal` ON `metric_records` (`goal_id`,`date`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`week_start` text NOT NULL,
	`finding` text NOT NULL,
	`change_text` text NOT NULL,
	`edits_json` text NOT NULL,
	`letter` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reviews_goal_week` ON `reviews` (`user_id`,`goal_id`,`week_start`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `stages` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`idx` integer NOT NULL,
	`title` text NOT NULL,
	`criterion` text NOT NULL,
	`planned_days` integer NOT NULL,
	`status` text NOT NULL,
	`started_on` text,
	`done_on` text,
	`evidence` text,
	`feel` text,
	`tasks_json` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stages_goal` ON `stages` (`goal_id`,`idx`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`pass_hash` text NOT NULL,
	`pass_salt` text NOT NULL,
	`tz` text DEFAULT 'Asia/Shanghai' NOT NULL,
	`companion_id` text DEFAULT 'zhixia' NOT NULL,
	`rel` text DEFAULT '搭档' NOT NULL,
	`remind` text DEFAULT '适度提醒' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email` ON `users` (`email`);