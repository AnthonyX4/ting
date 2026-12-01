-- Step 7: word bank search by pinyin, with or without tone marks.
--
-- words.pinyin is stored with tone marks and spaces ("nǎi chá"). Two generated
-- columns (Postgres computes and stores them on every insert/update) give
-- search-friendly forms:
--   pinyin_compact  lowercase, no spaces            "nǎichá"   for "nǎi chá", "nǎichá"
--   pinyin_plain    + tone marks removed, ü → v     "naicha"   for "nai cha", "naicha", "lv" (绿)
-- translate() maps each marked vowel to its plain letter; it is IMMUTABLE,
-- which generated columns require.

alter table public.words
  add column pinyin_compact text generated always as (replace(lower(pinyin), ' ', '')) stored,
  add column pinyin_plain text generated always as (
    replace(
      translate(lower(pinyin), 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü', 'aaaaeeeeiiiioooouuuuvvvvv'),
      ' ', ''
    )
  ) stored;
