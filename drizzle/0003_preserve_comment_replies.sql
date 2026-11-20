-- SQLite's additive reference migration does not include the declared delete action.
-- Detach surviving replies when a parent comment or its account is removed.
CREATE TRIGGER `comments_detach_replies_before_delete`
BEFORE DELETE ON `comments`
FOR EACH ROW BEGIN
  UPDATE `comments` SET `parent_id` = NULL WHERE `parent_id` = OLD.`id`;
END;
