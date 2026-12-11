ALTER TABLE `blog_posts` ADD `is_unlisted` integer DEFAULT 0 NOT NULL;
ALTER TABLE `blog_posts` ADD `unlisted_comment_key` text;
CREATE INDEX `posts_unlisted_status_idx` ON `blog_posts` (`is_unlisted`,`status`,`publish_at`);
