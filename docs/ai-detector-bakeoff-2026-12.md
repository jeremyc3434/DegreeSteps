# AI-writing estimate: detector recommendation (Decision D3)
Prepared Dec 2, 2026, 12:50 AM ET. Offline evaluation only; no student text was used or sent anywhere.

## Bottom line
**Ship "Ready to submit" without the AI estimate for now.** Keep the estimate behind `LEARNING_AI_SIGNAL_ENABLED` (off),
with Fakespot's RoBERTa as the only candidate, and re-test it on consented real-student papers (plan §14 / §19) before
anyone turns it on.

Why:
- **Four of the five free detectors fail outright.** Two put ESL human essays in Strong (OpenAI RoBERTa 4/141, both
  Binoculars sizes 2/141). The ChatGPT RoBERTa never fires Strong at all (0 AI texts), so it's safe but useless.
- **Fakespot passes the ESL rule but not the full pass bar once its training data is removed.** It put 0 of 141 ESL
  human texts in Strong and caught 69% of AI texts it had never seen (71/103). But on human writing it had never seen,
  6 of 151 human texts landed in Strong: **4%, against the 2% bar**. Five of those 6 were crowdworker persuasive essays
  (Anthropic's dataset). A few read as if the writers may have used AI, so the labels may be noisy, but we can't prove that.
- **Our ESL evidence doesn't match the real use case.** The ESL texts have a median of 117 words, and the product shows
  nothing under 300 words. Only 24 ESL test texts were 300+ words (0 in Strong, 0 in Some). That's too few to promise
  ESL students they're safe.
- The 0/141 result means the true ESL false-Strong rate is very likely under about 2% (rule of three), not that it's zero.

D3 says to ship the estimate only if a detector keeps every ESL human text out of Strong *and* is genuinely useful.
Fakespot meets both of those on paper. It misses the plan's other rule (no more than 2% of all human texts in Strong),
and its ESL evidence is thin at real paper lengths. Turning it on is Jeremy's call, but my recommendation is no, not yet.

## Results
Bands were calibrated on a held-out half of the data. **Strong** means scoring above every calibration human text, and
**Some** means scoring above the 90th percentile of calibration human texts. "Honest" columns drop every RAID-derived
row (RAID AI, RAID paraphrase attack, RAID human news), because Fakespot was trained on RAID. They then add 130 texts
that Fakespot's own report lists as excluded from its training: Anthropic/persuasion (Claude 1.3 to 3 Opus, plus human
arguments) and vicgalle/alpaca-gpt4 (GPT-4). Only Fakespot was scored on the extra set; the others had already failed.

| Detector | ESL human in Strong (all 141) | All human in Strong, honest | AI in Strong, honest | Binary accuracy, honest (original) | AUROC, honest | License | Hosting |
|---|---|---|---|---|---|---|---|
| **Fakespot RoBERTa-base v1** | **0/141** ✅ | 6/151 = 4.0% ❌ (2% bar) | **71/103 = 69%** | 0.85 (0.93) | 0.954 | Apache-2.0 ✅ commercial OK | 125M params, 499 MB; CPU ~0.16 s per 300 words |
| OpenAI RoBERTa-base detector | 4/141 ❌ | 4/101 | 5/23 | 0.42 (0.69) | 0.604 | MIT | Same size as Fakespot |
| ChatGPT RoBERTa (HC3) | 0/141 | 0/101 | 0/23 ❌ useless | 0.80 (0.68) | 0.917 | None on model card ❌ | Same size as Fakespot |
| Binoculars, Qwen2.5-0.5B pair | 2/141 ❌ | 2/101 | 2/23 | 0.80 (0.81) | 0.756 | Apache-2.0 (Qwen) | Two LMs, ~2 GB; ~3.6 s per text on a loaded CPU |
| Binoculars, Qwen2.5-1.5B pair (bf16) | 2/141 ❌ | 2/101 | 0/23 | 0.74 (0.83) | 0.638 | Apache-2.0 (Qwen) | Two LMs, ~6 GB; ~7 s per text on CPU (the fp32 run ran out of memory) |

Honest test set without the extra 130 texts: 71 ESL human, 30 native human, 23 AI (GPT-3.5 college essays and
modern-LLM essays), 11 GPT-4-polished ESL. With the extra set, Fakespot's test set has 151 human and 103 AI texts.

**Fakespot by group (honest; Strong / n, with Some count):**
- ESL TOEFL 0/44 (11 Some) · ESL ELLIPSE 0/27 (0 Some). Native K-12 0/16. Native college 1/14 (1 Some).
- Crowdworker persuasive essays 5/50 (13 Some).
- GPT-3.5 college essays 14/14. Modern-LLM essays 9/9. GPT-4 (alpaca) 21/30 (9 Some). Claude persuasion 27/50 (17 Some).
- GPT-4-polished ESL essays 8/11 Strong. Students who let a tool polish their own draft will often see Strong, so
  the UI copy has to say so.
- With the original, RAID-contaminated set it looked better: AI Strong 60/73, accuracy 0.93, and RAID AI 33/38.
  That gap is the contamination.
- **Fairness gap:** 11 of 71 ESL texts (15%) land in Some, against 0 of 16 native K-12 texts.

## Fakespot details
- **License:** Apache-2.0, according to the Hugging Face model card and the fakespot-ai/apollodft README. Commercial
  self-hosting is allowed with attribution and the license notice.
- **Training data:** RAID plus about 13 other open sets (CHEAT, GPT-Sentinel, MGTBench, TuringBench, Amazon
  Reviews 2023, Ghostbuster, HC3, TweepFake, HAP-E, dmitva human_ai_generated_text, Human-Style-Answers, Claude-3-Opus
  instruct, falcon-refinedweb), plus generated data. Liang's TOEFL/ASAP/college data and ELLIPSE aren't on that list.
- **Size and speed:** RoBERTa-base, 125M parameters, a 499 MB fp32 file (an int8 ONNX export would be about 130 MB;
  not tested). On this shared box (3 threads, load around 15 to 25), it took **0.16 s for a 300-word text and 0.37 s for
  a full 512-token chunk**. A 1,500-word paper (4 chunks plus about 75 sentence windows, batched) should take about
  3 to 5 s on 2 to 4 vCPU.
- **Sentence highlights (D2):** the model only scores whole texts, but scoring 3-sentence windows works. Rule tested:
  highlight a sentence only when the paper's band is Some or Strong *and* its window scores above the Strong
  threshold.
  - ESL human: 1 of 71 papers got any highlight (0.4% of sentences).
  - All human: 11 of 151 papers.
  - AI: 74 of 103 papers, with 37% of their sentences highlighted on average.
  - Mixed: 8 of 11 papers.
  - Two reviewers still need to judge whether the highlights make sense (plan §14).
- **Cost to host:** it can't run inside a Cloudflare Worker (the model is about 500 MB and Workers allow 10 MB of
  code and 128 MB of memory). It needs a small always-on CPU service, for example 2 vCPU and 4 GB RAM, which
  typically costs about $5–$30 a month depending on provider (estimate; no provider chosen or priced yet).
  - At about 4 s per scan, one such server handles roughly 900 scans an hour. A typical student's 8 scans a month
    cost almost nothing beyond the fixed server fee.
  - This replaces the plan's GPTZero/Pangram estimate of $1.80–$6.00 per student a month.
  - Standing up that service, whether on Cloudflare Containers or another host, is new infrastructure and config,
    so it needs Jeremy's approval.

## Binoculars, Qwen2.5-1.5B (task 1)
The fp32 run ran out of memory on this 16 GB shared box. The bf16 rerun finished in 2,908 s.
- It **fails**: 2 TOEFL essays in Strong, and only 0/23 non-RAID AI texts in Strong (36/73 with RAID, mostly
  paraphrased RAID).
- It's no better than the 0.5B pair and costs about twice the compute.

## What would change the answer
1. **Real-student test.** Score 40+ consented student papers of 300 words or more (at least 20 ESL), with permission
   from the uncoached sessions. That needs **0 ESL in Strong** and **2% or less of humans in Strong**. Add 40
   student-edited AI texts. This decides it.
2. If Fakespot passes, ship it as a CPU service, behind the flag. Show bands and highlights only at 300+ words, with
   the §9.1 caveat copy, plus a line that tool-polished writing often reads as AI.
3. Optionally, raise Strong to the 99.9th percentile of a much larger human calibration set (for example 2,000
   pre-2022 student essays) to buy margin. That will cut AI recall below 69%.

## Files
`results.json` (original set), `results_honest.json` (RAID-free plus extra set), `scores/`, `extra/extra_set.json`,
`analyze_honest.py`, `fakespot_extra.py`. All live in `tools/ai-detector-eval/` (datasets not committed; see its README).
