-- Opt in via QNA_OPERATOR_ID. No attachments, login identifiers or advertising data are imported.
CREATE TABLE IF NOT EXISTS gop_analysis_questions (
 id uuid PRIMARY KEY,
 author_hash text NOT NULL,
 is_public boolean NOT NULL DEFAULT false,
 title text NOT NULL CHECK(char_length(title) BETWEEN 2 AND 100),
 body text NOT NULL CHECK(char_length(body) BETWEEN 2 AND 2000),
 answer text CHECK(char_length(answer) BETWEEN 1 AND 3000),
 created_at timestamptz NOT NULL DEFAULT now(),
 answered_at timestamptz,
 version integer NOT NULL DEFAULT 1,
 CHECK((answer IS NULL) = (answered_at IS NULL))
);
CREATE INDEX IF NOT EXISTS gop_analysis_questions_by_author ON gop_analysis_questions(author_hash,created_at DESC);
CREATE INDEX IF NOT EXISTS gop_analysis_questions_by_time ON gop_analysis_questions(created_at DESC,id);
REVOKE ALL ON gop_analysis_questions FROM PUBLIC;
