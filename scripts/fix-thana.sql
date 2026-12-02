-- Import-e bhul vabe lekha thana (Dhaka jela) thik kora.
-- Chalano:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/fix-thana.sql
-- Ager lekha donor_area_backup table-e thake. Bar bar chalale-o khoti nei.
-- note = 'review' mane lekha theke thana puropuri nishchit na, ekbar miliye niben.
BEGIN;

CREATE TABLE IF NOT EXISTS donor_area_backup (
  donor_id    integer PRIMARY KEY,
  old_upazila text NOT NULL,
  new_upazila text NOT NULL,
  note        text NOT NULL,
  changed_at  timestamp NOT NULL DEFAULT now()
);

CREATE TEMP TABLE thana_fix (raw text PRIMARY KEY, thana text NOT NULL, note text NOT NULL) ON COMMIT DROP;
-- raw: chhoto hater okkhor, extra space chhara
INSERT INTO thana_fix (raw, thana, note) VALUES
  ('mirpur dohs',                                            'Pallabi',     'sure'),
  ('mirpur, dohs',                                           'Pallabi',     'sure'),
  ('mirpur,dohs',                                            'Pallabi',     'sure'),
  ('mirpur dohs, road-13',                                   'Pallabi',     'sure'),
  ('mirpur dohs, avenue-2, road-15',                         'Pallabi',     'sure'),
  ('house no.1331 road 13 avenue 2a, mirpur dohs, dhaka',    'Pallabi',     'sure'),
  ('pallabi,mirpur,dhaka',                                   'Pallabi',     'sure'),
  ('pollobi, mirpur-11.5',                                   'Pallabi',     'sure'),
  ('dhaka cant.',                                            'Cantonment',  'sure'),
  ('dhaka cantonment',                                       'Cantonment',  'sure'),
  ('dhaka cantonment and nearby',                            'Cantonment',  'sure'),
  ('mohammodpur',                                            'Mohammadpur', 'sure'),
  ('uttora',                                                 'Uttara',      'sure'),
  ('nikunja',                                                'Khilkhet',    'sure'),
  ('farmgate',                                               'Tejgaon',     'sure'),
  ('siddeshowri',                                            'Ramna',       'sure'),
  ('khilgaon chowdhurypara, matir masjid',                   'Khilgaon',    'sure'),
  ('genda, savar , dhaka',                                   'Savar',       'sure'),
  ('mirpur 11',                                              'Pallabi',     'review'),
  ('mirpur 12',                                              'Pallabi',     'review'),
  ('mirpur 10',                                              'Mirpur',      'review'),
  ('mirpu 10',                                               'Mirpur',      'review'),
  ('mirpur 2',                                               'Mirpur',      'review'),
  ('mipur 2',                                                'Mirpur',      'review'),
  ('mirpur-1',                                               'Mirpur',      'review'),
  ('mirpur 14',                                              'Kafrul',      'review'),
  ('kazipara, mirpur',                                       'Mirpur',      'review'),
  ('mirpur,kazipara, shawrapara',                            'Mirpur',      'review'),
  ('cantonment, mirpur',                                     'Cantonment',  'review'),
  ('ecb',                                                    'Cantonment',  'review'),
  ('ecb.chottor',                                            'Cantonment',  'review'),
  ('manikdee',                                               'Cantonment',  'review'),
  ('barontake',                                              'Cantonment',  'review'),
  ('nirjhor',                                                'Cantonment',  'review'),
  ('444/1, nakhalpara.',                                     'Tejgaon',     'review'),
  ('dhanmondi, lalmatia',                                    'Dhanmondi',   'review'),
  ('malibagh',                                               'Rampura',     'review');

WITH hit AS (
  SELECT d.id, d.upazila AS old_upazila, f.thana, f.note
  FROM donors d
  JOIN thana_fix f ON f.raw = lower(regexp_replace(btrim(d.upazila), '\s+', ' ', 'g'))
  WHERE d.division = 'Dhaka' AND d.district = 'Dhaka'
), saved AS (
  INSERT INTO donor_area_backup (donor_id, old_upazila, new_upazila, note)
  SELECT id, old_upazila, thana, note FROM hit
  ON CONFLICT (donor_id) DO NOTHING
)
UPDATE donors d SET upazila = hit.thana, updated_at = now()
FROM hit WHERE d.id = hit.id;

COMMIT;

SELECT note, count(*) AS fixed FROM donor_area_backup GROUP BY note ORDER BY note;
