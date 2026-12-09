CREATE TABLE `submissions` (
  `id` text PRIMARY KEY NOT NULL,
  `kind` text NOT NULL,
  `status` text NOT NULL DEFAULT 'pending',
  `title` text NOT NULL,
  `description` text NOT NULL,
  `scene` text,
  `country` text,
  `device` text,
  `goal` text,
  `steps` text,
  `ui_feedback` text,
  `world_feedback` text,
  `outcome` text,
  `links` text,
  `name` text NOT NULL,
  `email` text NOT NULL,
  `allow_public` integer NOT NULL DEFAULT 0,
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE `attachments` (
  `id` text PRIMARY KEY NOT NULL,
  `submission_id` text NOT NULL,
  `object_key` text NOT NULL,
  `file_name` text NOT NULL,
  `mime_type` text NOT NULL,
  `size_bytes` integer NOT NULL,
  FOREIGN KEY (`submission_id`) REFERENCES `submissions` (`id`)
);
CREATE INDEX `submissions_status_created_idx` ON `submissions` (`status`, `created_at`);
