-- The two tables the worker queries, empty. Lets the worker run (TTS and the sutra trainer) before the
-- audio corpus is downloaded; importing data/entry_and_pitch_db.sql later fills them.
CREATE TABLE IF NOT EXISTS entries (expression TEXT, reading TEXT, source TEXT, file TEXT, display TEXT);
CREATE INDEX IF NOT EXISTS entries_expression ON entries (expression);
CREATE TABLE IF NOT EXISTS pitch_accents (id INTEGER PRIMARY KEY, expression TEXT, reading TEXT, pitch TEXT, count INTEGER);
CREATE INDEX IF NOT EXISTS pitch_expression ON pitch_accents (expression);
