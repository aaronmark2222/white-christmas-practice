-- The performers from the 1 December running order (Aaron, 28 Nov 2026), so the welcome card
-- suggests their names. They have no devices until someone picks the name and starts; from then on
-- that person's practice is counted as theirs. "Malvika Balmi Beulah & John Newton" is read as
-- Malvika Balmi, Beulah (Newton) and John Newton.
insert into public.wc_people (name, role) values
  ('Sherwin Maben', 'singer'),
  ('Ethan Tauro', 'singer'),
  ('Carl Joy', 'singer'),
  ('Beulah Newton', 'singer'),
  ('Adolf Jayathilak', 'singer'),
  ('Joshal Sweeda Dsouza', 'singer'),
  ('Sydney Sanjeevana', 'singer'),
  ('Malvika Balmi', 'singer'),
  ('John Newton', 'singer'),
  ('Darren Newton', 'singer')
on conflict (name_key) do nothing;
