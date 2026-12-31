# Pokkhi Explorer — isolated assistant preview

This branch is deliberately separate from main and image-preview. It must not be deployed by the production Pages workflow. No existing bird records, mapping data, taxonomic mappings or habitat computations were changed.

## Try the preview
Download the `pokkhi-assistant-preview` artifact from the branch's Assistant preview workflow run, unzip it, then serve the extracted directory using a local HTTP server (not file://):
    
    python -m http.server 8765 --bind 127.0.0.1

Open http://127.0.0.1:8765/ on your computer. The artifact includes the existing Explorer data, so it is larger than the assistant itself. For a phone, use a separate private preview server, not the production Pages workflow. No website link is added to pokkhi.in.

Click **Ask Pokkhi · Analysis & export**. Example questions:

- Hornbills in Assam from 2015 to 2025
- Reports by year for Great Hornbill in Assam
- Top 10 birds within 10 km of Tezpur
- Compare Black-necked Grebe and Little Grebe in Assam
- Reports by month for birds in Sikkim from 2020 to 2025
- Habitat within 10 km of Tezpur

The local mode supports complete English, scientific, alternate and available Assamese names; named taxonomic families; all or selected states; exact local gazetteer places or coordinates; radius (1–50 km); inclusive years (1803–2025); months; counts by taxon, year, month and state; and the current Explorer selection including existing season filters. Use the checklist to map one bird. Multiple birds can be compared in tables and charts, not plotted together on the existing single-species map. Habitat estimates reuse the existing area-weighted map method; figure export is currently for bird-report charts. Results are scoped and independently calculated. Queries outside supported grammar return a clear message rather than guessing. All analyses use the actual screened mapped observations, not individual bird counts or population estimates. CSV includes all rows, whereas the bird figure shows up to the chosen number. Dataset attribution, CC BY-NC 4.0 and reporting limitations are embedded. No cloud request, separate database or model download is necessary for local mode.

## Optional private Workers AI beta (not deployed)

1. Confirm the Cloudflare account is on **Workers Free** (not Workers Paid). Do not enable billing, paid addons, a paid gateway or automatic model fallback. Cloudflare's provider-level daily quota is the authoritative hard limit: https://developers.cloudflare.com/workers-ai/platform/pricing/ . A free plan rejects usage beyond 10,000 neurons/day, as documented at https://developers.cloudflare.com/workers-ai/platform/errors/ . If the account is ever upgraded, disable this worker first. The app's environment flag cannot itself verify the billing plan.
2. In this directory, deploy the Worker using Wrangler only after reviewing the configuration. Deploy with the default `CONFIRM_WORKERS_FREE = "no"` first. Set a unique secret using `npx wrangler secret put PREVIEW_ACCESS_KEY` (at least 24 characters). Keep the secret private, never put it in the repo, website source, or a public URL. Set ALLOWED_ORIGINS in wrangler.toml to exactly the authorised preview origin(s), then set CONFIRM_WORKERS_FREE to yes only after verification. Deploy with `npx wrangler deploy`. This is a manual setup, not part of GitHub Actions.
3. Set the empty assistantEndpoint meta tag in the extracted preview index.html to the authorised worker URL `https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/ask`. For a branch build update the checksum accordingly. The private key is entered in the dialog for testing only; it is not stored. The provider receives only the typed question, never the automatically selected pin or records. Do not enter private information. Production public access would require a reviewed abuse-control strategy (e.g. Turnstile and a suitable rate limit) before release.
4. The optional model can rephrase complex requests into supported queries (users review and run locally), or explain the documented methods and limitations. It cannot access the dataset, execute code or generate authoritative report counts. Unsupported queries, unavailable service, timeouts and exhausted quota leave the local assistant operational.

The Worker does not use paid bindings, AI Gateway credits, retries or an external model API. The private key plus in-memory per-IP throttle mitigate beta abuse; the limiter is not distributed. The billing flag defaults to disabled. Model availability and quality must still be verified on the actual Cloudflare account.

## Tests
Run `node release/assistant-preview/test-core.cjs` in the checked-out repository. It decodes the actual public point and year files using the existing Explorer code, reconciles report totals against the original aggregation routine and checks exports, unsupported inputs, dates, seasons and the worker contract using a mock AI binding. The branch CI also attempts a real Chromium smoke test on the assembled preview.
