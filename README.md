Astro Turbo AI Agent

An AI-powered astrology application that generates personalized natal chart readings using birth details. Built on Cloudflare's serverless platform with LLM integration and conversational memory.

Personalized Natal Charts: Get detailed astrology readings using your birth date, time, and location.

AI Insights: Uses advanced AI (via OpenRouter + Minimax) to interpret planetary positions.

Chat Memory: Remembers past conversations using Cloudflare KV storage.

Smooth Chat Interface: Clean, responsive chat that updates in real time.

Flexible AI Models: Easily switch between different language models.

Astrology API Integration: Fetches accurate planetary data for your natal chart.


Quick Start


Option 1: Try the Deployed Version

Visit: https://astro-turbo-ai-agent.ksa27101990.workers.dev/astro-chat.html

Sample Input Format: `John, 1990-05-15, 14:30, lat: 40.7128, lon: -74.0060`


Option 2: Run Locally

Prerequisites:
- Node.js 18+
- Wrangler CLI: `npm install -g wrangler`
- Cloudflare account with:
  - Workers access
  - KV namespace
  - OpenRouter API account

 Setup Steps
 
 https://github.com/SergioKosh/cf_ai_astro-turbo-agent


 Configure Environment

# Login to Cloudflare
wrangler login

# Create KV namespace
wrangler kv:namespace create "ASTRO_MEMORY"

wrangler.toml:
name = "astro-turbo-ai-chat"
compatibility_date = "2023-10-01"

[[kv_namespaces]]
binding = "ASTRO_MEMORY"
id = "2f21e27a4a024154b31abd4e9f60f390"

[vars]
LLM_MODEL = "minimax/minimax-m2:free"

FREE_ASTROLOGY_API_KEY = kGmsENvewQ3WfedW77D9R2m6pmvrErVP8V0Q4ziJ
LLM_MODEL_API_KEY =  visit https://openrouter.ai/settings/keys and choose the model 

# Features which might be developed it the future:
- Personalized Predictions (Monthly transits, Love/career predictions and etc)
- Smart Follow-Up Questions (if data incomplete ask, if question unclear - clarify ask)
- Return PDF Exports