-- More people who travel for work (approved by Aubrey 2026-12-01: "nurses, sales, etc").
-- New rows only: nobody's existing role changes.
insert into public.role_categories (name, industry, sort) values
  ('Travel nurse',                       'Healthcare', 700),
  ('Travel allied health (therapy, imaging, lab)', 'Healthcare', 705),
  ('Sales and account management',       'Sales and consulting', 720),
  ('Consulting',                         'Sales and consulting', 725),
  ('Field service and engineering',      'Field work and trades', 740),
  ('Construction and skilled trades',    'Field work and trades', 745),
  ('Energy and utilities (rotation work)','Field work and trades', 750)
on conflict (name) do nothing;
