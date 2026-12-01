// The test words. Each one checks a specific thing about tones.
// `id` is used for file names (plain ASCII, safe on every OS).
// `native: false` means audio-cmn has no recording for this word.

export const WORDS = [
  // Pairs that differ only by tone: mixing these up changes the meaning.
  { id: "mai3", hanzi: "买", pinyin: "mǎi", english: "to buy", listenFor: "Tone 3: dips low. Must sound different from 卖." },
  { id: "mai4", hanzi: "卖", pinyin: "mài", english: "to sell", listenFor: "Tone 4: sharp fall from high." },
  { id: "tang1", hanzi: "汤", pinyin: "tāng", english: "soup", listenFor: "Tone 1: high and flat." },
  { id: "tang2", hanzi: "糖", pinyin: "táng", english: "sugar, candy", listenFor: "Tone 2: rises, like a question." },

  // Single syllables: hardest for TTS, since there's no context to lean on.
  { id: "shui3", hanzi: "水", pinyin: "shuǐ", english: "water", listenFor: "Tone 3 said alone: full dip then rise." },
  { id: "cha2", hanzi: "茶", pinyin: "chá", english: "tea", listenFor: "Tone 2: rising." },

  // Tone changes in speech (sandhi): the written tone is NOT what you say.
  { id: "ni3hao3", hanzi: "你好", pinyin: "nǐ hǎo", english: "hello", listenFor: "3+3 rule: said ní hǎo (first syllable rises).", native: false },
  { id: "bu4shi4", hanzi: "不是", pinyin: "bú shì", english: "is not", listenFor: "不 becomes rising (bú) before a tone 4." },

  // Neutral tones: the second syllable should be short and light.
  { id: "ma1ma5", hanzi: "妈妈", pinyin: "māma", english: "mom", listenFor: "Second ma: short, light, no tone." },
  { id: "dong1xi5", hanzi: "东西", pinyin: "dōngxi", english: "thing, stuff", listenFor: "Light xi. A tone-1 xī would mean east-west." },
  { id: "xie4xie5", hanzi: "谢谢", pinyin: "xièxie", english: "thank you", listenFor: "Falling, then a light second xie." },
  { id: "xi3huan5", hanzi: "喜欢", pinyin: "xǐhuan", english: "to like", listenFor: "Low xǐ, then a light huan." },

  // Round 2 (step 10): sentences, like the example sentences and listening-episode lines.
  { id: "s-dianxin", hanzi: "您要点心吗？", pinyin: "nín yào diǎnxin ma?", english: "Would you like dim sum?", listenFor: "Light xin; a question, but 吗 carries it (no big rise).", native: false },
  { id: "s-maidan", hanzi: "服务员，我们买单！", pinyin: "fúwùyuán, wǒmen mǎidān!", english: "Waiter, the bill please!", listenFor: "mǎi before dān: low, then high and flat.", native: false },
  { id: "s-yihu", hanzi: "我要一壶茶。", pinyin: "wǒ yào yì hú chá.", english: "I'd like a pot of tea.", listenFor: "一 before a tone 2 is said yì (falling).", native: false },
];
