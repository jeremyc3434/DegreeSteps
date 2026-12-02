# AI-writing detector bake-off (offline only)

Offline harness behind Decision D3 ("use a free detector or we build it ourselves"). Nothing here runs in the
Worker, ships to students, or sends student text anywhere. Results and the recommendation are in
[`docs/ai-detector-bakeoff-2026-12.md`](../../docs/ai-detector-bakeoff-2026-12.md).

## Pass bar (plan §14, D3)
- Zero ESL human texts in the **Strong** band (bands are calibrated on a held-out half: Strong = above every
  calibration human text; Some = above the 90th percentile of calibration human texts).
- At most 2% of all human texts in Strong.
- Useful: Strong catches at least half of the AI texts. A band that never fires is "safe but useless".

## Data (not committed; fetch it yourself, check each license)
| Group | Source | License |
|---|---|---|
| ESL human (TOEFL) | Liang et al., *GPT detectors are biased against non-native English writers* — github.com/Weixin-Liang/ChatGPT-Detector-Bias (`liang/`) | MIT |
| ESL human | ELLIPSE corpus — github.com/scrosseye/ELLIPSE-Corpus (`ellipse/`) | CC BY 4.0 |
| Native human (K-12, college), GPT-3.5 college essays, GPT-4-polished TOEFL | Liang et al. (same repo) | MIT |
| RAID human news, RAID AI, RAID paraphrase attack | huggingface.co/datasets/liamdugan/raid (`raid_sample.json`) | MIT |
| Modern AI essays | `assistant_ai_essays.json` (written for this eval) | ours |
| Extra non-RAID set | Anthropic/persuasion (Claude AI + human arguments), vicgalle/alpaca-gpt4 (GPT-4) — `build_extra.py` | see dataset cards |

**Contamination:** Fakespot's classifier was trained on RAID (and ~13 other sets, listed at
github.com/fakespot-ai/apollodft/blob/main/data/README.md). `analyze_honest.py` drops every RAID-derived row
(`ai-raid`, `ai-paraphrased`, `human-native-news`) from calibration and test for every detector, and adds the
`extra/` set, which Fakespot's report names as external evaluation data excluded from training.

## Run
```
python3 -m venv venv && venv/bin/pip install torch transformers
python3 build_set.py                 # -> data/eval_set.json (402 texts, 50/50 cal/test split, seed 7)
bash run_all.sh                      # classifier + Binoculars scores -> scores/*.json
venv/bin/python run_eval.py binoculars-qwen1.5-bf16
python3 build_extra.py               # -> extra/extra_set.json (130 texts)
venv/bin/python fakespot_extra.py 3  # extra-set scores, CPU latency, 3-sentence window scores for highlights
python3 analyze.py                   # original report (results.json)
python3 analyze_honest.py            # RAID-free report (results_honest.json)
```
