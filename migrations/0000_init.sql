-- Les tables forecasts, spot_scores et tide_extremes sont WITHOUT ROWID (édité à la main après drizzle-kit generate) :
-- une seule ligne écrite par enregistrement au lieu de deux (table + index), pour tenir dans les 100 000 lignes écrites/jour de l'offre gratuite D1.
CREATE TABLE `auth_identities` (
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`subject` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_identities_provider_subject` ON `auth_identities` (`provider`,`subject`);--> statement-breakpoint
CREATE TABLE `boards` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`length_in` real,
	`width_in` real,
	`thickness_in` real,
	`volume_l` real NOT NULL,
	`fins` text,
	`is_main` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `boards_user` ON `boards` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `boards_one_main_per_user` ON `boards` (`user_id`) WHERE is_main = 1;--> statement-breakpoint
CREATE TABLE `email_challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`code_hash` text NOT NULL,
	`link_token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`consumed_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_challenges_link_token_hash_unique` ON `email_challenges` (`link_token_hash`);--> statement-breakpoint
CREATE INDEX `email_challenges_email` ON `email_challenges` (`email`);--> statement-breakpoint
CREATE TABLE `favorites` (
	`user_id` text NOT NULL,
	`spot_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `spot_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`spot_id`) REFERENCES `spots`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `forecasts` (
	`spot_id` text NOT NULL,
	`time` integer NOT NULL,
	`wave_height` real,
	`swell_height` real,
	`swell_period` real,
	`swell_direction` real,
	`wind_speed` real,
	`wind_direction` real,
	`wind_gusts` real,
	`sea_level` real,
	`water_temp` real,
	`fetched_at` integer NOT NULL,
	PRIMARY KEY(`spot_id`, `time`),
	FOREIGN KEY (`spot_id`) REFERENCES `spots`(`id`) ON UPDATE no action ON DELETE cascade
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE `ingest_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`cursor` integer DEFAULT 0 NOT NULL,
	`last_run_at` integer,
	`last_success_at` integer,
	`last_error` text
);
--> statement-breakpoint
CREATE TABLE `login_tickets` (
	`ticket_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `oauth_states` (
	`state` text PRIMARY KEY NOT NULL,
	`code_verifier` text NOT NULL,
	`redirect` text,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`window_start` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `regions` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`facade` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`last_used_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `spot_scores` (
	`spot_id` text NOT NULL,
	`time` integer NOT NULL,
	`score` real NOT NULL,
	`quality` text NOT NULL,
	`effective_wave_min` real NOT NULL,
	`effective_wave_max` real NOT NULL,
	`wind_relation` text NOT NULL,
	`reasons` text NOT NULL,
	`computed_at` integer NOT NULL,
	PRIMARY KEY(`spot_id`, `time`),
	FOREIGN KEY (`spot_id`) REFERENCES `spots`(`id`) ON UPDATE no action ON DELETE cascade
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE `spots` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`town` text NOT NULL,
	`region_id` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`forecast_lat` real NOT NULL,
	`forecast_lon` real NOT NULL,
	`facing_deg` integer NOT NULL,
	`swell_window_min_deg` integer NOT NULL,
	`swell_window_max_deg` integer NOT NULL,
	`break_type` text NOT NULL,
	`difficulty` integer NOT NULL,
	`beginner_friendly` integer NOT NULL,
	`ideal_tide` text NOT NULL,
	`ideal_tide_move` text DEFAULT 'any' NOT NULL,
	`tide_negligible` integer DEFAULT false NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`notes` text,
	FOREIGN KEY (`region_id`) REFERENCES `regions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `spots_region` ON `spots` (`region_id`);--> statement-breakpoint
CREATE TABLE `surf_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`spot_id` text NOT NULL,
	`board_id` text,
	`started_at` integer NOT NULL,
	`duration_min` integer NOT NULL,
	`rating` integer,
	`notes` text,
	`xp_awarded` integer NOT NULL,
	`above_level` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`spot_id`) REFERENCES `spots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`board_id`) REFERENCES `boards`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `surf_sessions_user` ON `surf_sessions` (`user_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `tide_extremes` (
	`spot_id` text NOT NULL,
	`time` integer NOT NULL,
	`type` text NOT NULL,
	`height` real NOT NULL,
	PRIMARY KEY(`spot_id`, `time`),
	FOREIGN KEY (`spot_id`) REFERENCES `spots`(`id`) ON UPDATE no action ON DELETE cascade
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE `user_badges` (
	`user_id` text NOT NULL,
	`badge_id` text NOT NULL,
	`unlocked_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `badge_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_quests` (
	`user_id` text NOT NULL,
	`quest_id` text NOT NULL,
	`week_start` integer NOT NULL,
	`completed_at` integer,
	PRIMARY KEY(`user_id`, `quest_id`, `week_start`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text,
	`display_name` text,
	`birth_year` integer,
	`height_cm` integer,
	`weight_kg` real,
	`surfing_since` text,
	`level` text DEFAULT 'debutant' NOT NULL,
	`home_lat` real,
	`home_lon` real,
	`home_label` text,
	`home_region_id` text,
	`max_distance_km` integer DEFAULT 100 NOT NULL,
	`notifications_enabled` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);