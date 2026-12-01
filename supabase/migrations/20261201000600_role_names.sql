-- Wording: roles named for the job, not "crew", so they read right for anyone who travels for work.
-- Labels only: ids are unchanged, so every member keeps the role they picked.
update public.role_categories set name = 'Film and TV production' where name = 'Film and TV crew';
update public.role_categories set name = 'Festival production' where name = 'Festival crew';
update public.role_categories set name = 'Pilots and flight attendants' where name = 'Aviation and charter crew';
