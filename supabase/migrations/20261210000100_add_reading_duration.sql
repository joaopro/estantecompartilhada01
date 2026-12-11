-- Optional reading-time range selected when adding a book.
ALTER TABLE public.books
ADD COLUMN IF NOT EXISTS reading_duration text;

ALTER TABLE public.books
ADD CONSTRAINT books_reading_duration_check
CHECK (reading_duration IS NULL OR reading_duration IN (
  'under_day',
  '1_3_days',
  '4_7_days',
  '1_2_weeks',
  '3_4_weeks',
  'over_month'
));
