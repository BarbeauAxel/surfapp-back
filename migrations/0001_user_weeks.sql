CREATE TABLE `user_weeks` (
	`user_id` text NOT NULL,
	`week_start` integer NOT NULL,
	`had_adapted` integer NOT NULL,
	PRIMARY KEY(`user_id`, `week_start`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
