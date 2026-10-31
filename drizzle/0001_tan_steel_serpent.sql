CREATE TABLE `bond_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`companion_id` text NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`xp` integer DEFAULT 0 NOT NULL,
	`title` text,
	`date` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bond_events_once` ON `bond_events` (`user_id`,`companion_id`,`kind`,`ref`);--> statement-breakpoint
CREATE TABLE `memories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`text` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `memories_user` ON `memories` (`user_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `users` ADD `personality` text;--> statement-breakpoint
ALTER TABLE `users` ADD `memory_on` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `kind` text DEFAULT 'chat' NOT NULL;--> statement-breakpoint
UPDATE `users` SET `companion_id` = CASE `companion_id` WHEN 'zhixia' THEN 'natsu' WHEN 'yanchuan' THEN 'ren' WHEN 'cheng' THEN 'mio' WHEN 'yubai' THEN 'haru' ELSE `companion_id` END;--> statement-breakpoint
UPDATE `messages` SET `companion_id` = CASE `companion_id` WHEN 'zhixia' THEN 'natsu' WHEN 'yanchuan' THEN 'ren' WHEN 'cheng' THEN 'mio' WHEN 'yubai' THEN 'haru' ELSE `companion_id` END;--> statement-breakpoint
UPDATE `users` SET `rel` = '朋友' WHERE `rel` NOT IN ('朋友', '恋人', '教练');--> statement-breakpoint
UPDATE `users` SET `remind` = CASE `remind` WHEN '只在我找时' THEN '安静' WHEN '每天陪我开始' THEN '活跃' ELSE '适度' END;
