BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(5);

SELECT is(
  (SELECT count(*)::int FROM public.foods
   WHERE owner_coach_id IS NULL AND micronutrients = '{}'::jsonb
     AND name IN ('Masala Dosa', 'Rajma Curry', 'Dal Makhani', 'Chicken Korma')),
  0, 'old and new Indian foods have vitamins and minerals'
);
SELECT is(
  (SELECT calories::int FROM public.foods WHERE owner_coach_id IS NULL AND name = 'Masala Dosa'),
  300, 'calories of foods already there did not change'
);
SELECT ok(
  (SELECT (micronutrients ->> 'calcium')::numeric > 200 FROM public.foods
   WHERE owner_coach_id IS NULL AND name = 'Matar Paneer'),
  'amounts are stored as numbers'
);
SELECT is(
  (SELECT count(*)::int FROM (SELECT lower(name) FROM public.foods
   WHERE owner_coach_id IS NULL GROUP BY 1 HAVING count(*) > 1) twice),
  0, 'no shared food is there twice'
);
SELECT ok(
  (SELECT count(*) FROM public.foods WHERE owner_coach_id IS NULL) > 240,
  'the shared library grew'
);

SELECT * FROM finish();
ROLLBACK;
