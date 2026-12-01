-- My Off Day: a private note on each date in your route ("Hotel near Union Station, lobby call 2pm").
-- Stops are already private to their owner (row-level security), so only you ever see the note.
alter table public.stops add column if not exists note text check (char_length(note) <= 500);
