CREATE TABLE `site_metrics` (
  `key` text PRIMARY KEY NOT NULL,
  `value` integer NOT NULL DEFAULT 0
);
INSERT INTO `site_metrics` (`key`, `value`) VALUES ('views', 0);
CREATE TABLE `site_likes` (
  `visitor_id` text PRIMARY KEY NOT NULL,
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
