-- Synced to-do items (see src/server/todo-db.ts). Applied to the Neon project "open-grades".
-- `account` is an HMAC of portal host + student ID (src/server/sync-auth.ts): no student IDs,
-- names or passwords are stored here.
CREATE SEQUENCE IF NOT EXISTS todo_seq;

CREATE TABLE IF NOT EXISTS todos (
  account    text        NOT NULL,
  id         text        NOT NULL,
  data       jsonb,                    -- the item; null once deleted
  deleted    boolean     NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL,     -- when the item was last edited, on the device that edited it
  seq        bigint      NOT NULL,     -- server change counter, for "changes since"
  PRIMARY KEY (account, id)
);

CREATE INDEX IF NOT EXISTS todos_account_seq ON todos (account, seq);
