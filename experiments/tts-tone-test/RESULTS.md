# TTS tone test: results

Model: `gpt-4o-mini-tts` · Date: 2026-11-26

For each word, compare each voice with the native recording.
Mark ✓ (tone right), ~ (understandable but off), or ✗ (wrong tone or wrong word).

| Word | marin | cedar | Notes |
|---|---|---|---|
| 买 mǎi | | | cedar better |
| 卖 mài | | | marin better |
| 汤 tāng | | | cedar better |
| 糖 táng | | | cedar better |
| 水 shuǐ | | | |
| 茶 chá | | | |
| 你好 ní hǎo | | | (no native recording) |
| 不是 bú shì | | | |
| 妈妈 māma | | | |
| 东西 dōngxi | | | |
| 谢谢 xièxie | | | |
| 喜欢 xǐhuan | | | |

## Verdict
- Better voice: cedar (better on 3 of 4 words compared; marin won on 卖)
- Good enough as the app's main voice? ____
- Should native recordings come first when they exist? ____

---

# Round 2 (step 10): Google Gemini TTS

Model: `gemini-3.8-flash-tts` · Date: 2026-12-01 · language `cmn-CN`

`gpt-4o-mini-tts` shuts down on Jan 6, 2027, so: are Gemini's voices as good as cedar on tones?
Compare each Gemini voice with the native recording and with cedar. Same marks: ✓ / ~ / ✗.
The last three rows are sentences, like the example sentences and listening-episode lines.

| Word | Kore | Charon | Notes |
|---|---|---|---|
| 买 mǎi | | | |
| 卖 mài | | | |
| 汤 tāng | | | |
| 糖 táng | | | |
| 水 shuǐ | | | |
| 茶 chá | | | |
| 你好 ní hǎo | | | |
| 不是 bú shì | | | |
| 妈妈 māma | | | |
| 东西 dōngxi | | | |
| 谢谢 xièxie | | | |
| 喜欢 xǐhuan | | | |
| 您要点心吗？ | | | |
| 服务员，我们买单！ | | | |
| 我要一壶茶。 | | | |

## Verdict (round 2)
- Is Gemini good enough to replace cedar? **Yes: Kore is definitely better than cedar** (Anthony, 2026-12-01).
- Main voice (Kore or Charon)? **Kore** · Second voice for episodes? **Charon** (the default; change in `lib/audio/keys.ts` if it doesn't sound right)
- Language code `cmn-CN` accepted (see the top of compare.html)? **Yes**

