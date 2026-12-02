#!/bin/bash
cd "$(dirname "$0")"

for m in openai-community/roberta-base-openai-detector Hello-SimpleAI/chatgpt-detector-roberta fakespot-ai/roberta-base-ai-text-detection-v1 binoculars-qwen0.5 binoculars-qwen1.5; do
  f=scores/${m//\//__}.json
  [ -f "$f" ] && { echo "skip $m"; continue; }
  venv/bin/python run_eval.py "$m" || echo "FAILED $m"
done
echo ALLDONE
