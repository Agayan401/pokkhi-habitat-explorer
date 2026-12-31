# Pokkhi Explorer — isolated assistant preview

This branch is deliberately separate from main and image-preview. Preview builds cannot deploy Pages directly; a reviewed fast-forward to main enables the GitHub Pages beta only. No existing bird records, mapping data, taxonomic mappings or habitat computations were changed.

## Try the preview
Download the `pokkhi-assistant-preview` artifact from the branch's Assistant preview workflow run, unzip it, then serve the extracted directory using a local HTTP server (not file://):
    
    python -m http.server 8765 --bind 127.0.0.1

Open http://127.0.0.1:8765/ on your computer. The artifact includes the existing Explorer data, so it is larger than the assistant itself. For a phone, use a separate private preview server, not the production Pages workflow. The separate pokkhi.in site is not modified.

Click **Ask Pokkhi**. Example questions:

- Hornbills in Assam from 2015 to 2025
- Reports by year for Great Hornbill in Assam
- Top 10 birds within 10 km of Tezpur
- Compare Black-necked Grebe and Little Grebe in Assam
- Reports by month for birds in Sikkim from 2020 to 2025
- Habitat within 10 km of Tezpur

The local mode supports complete English, scientific, alternate and available Assamese names; named taxonomic families; all or selected states; exact local gazetteer places or coordinates; radius (1–50 km); inclusive years (1803–2025); months; counts by taxon, year, month and state; and the current Explorer selection including existing season filters. Use the checklist to map one bird. Multiple birds can be compared in tables and charts, not plotted together on the existing single-species map. Habitat estimates reuse the existing area-weighted map method; figure export is currently for bird-report charts. Results are scoped and independently calculated. Queries outside supported grammar return a clear message rather than guessing. All analyses use the actual screened mapped observations, not individual bird counts or population estimates. CSV includes all rows, whereas the bird figure shows up to the chosen number. Dataset attribution, CC BY-NC 4.0 and reporting limitations are embedded. No cloud request, separate database or model download is necessary for local mode.

## Online preview (Cloudflare Workers Free; opt-in only)

The designated test URL is [pokkhi-assistant-preview.agayan401.workers.dev](https://pokkhi-assistant-preview.agayan401.workers.dev/). The deployment workflow must pass before this URL serves Explorer.

The new workflow **Cloudflare assistant preview (opt-in only)** deploys a single isolated Worker with static assets and the private AI route. It cannot deploy from main and it does not change Cloudflare DNS, any custom domain, the pokkhi.in site, or the GitHub Pages deployment itself. It builds only from the audited public release, leaves the original manifest and records untouched, and adds no-index headers to the preview. The static preview URL is unlisted but public; only the AI endpoint requires the preview access key. Do not use it for confidential content.

### One-time owner setup

1. Log in to the Cloudflare dashboard. Confirm the account is on **Workers Free**, not Workers Paid. Never upgrade or enable billing/paid AI to use this preview. On Free, Cloudflare blocks AI after the daily free allocation (10,000 neurons); static requests are free and unlimited. See [AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). If your account is already paid, stop: do not enable this deployment. The workflow cannot verify or change your billing plan.
2. Under Workers & Pages, create a new blank/Hello World Worker named exactly `pokkhi-assistant-preview`. Use its generated workers.dev URL. If that name already exists, verify it is the dedicated Pokkhi beta Worker before proceeding. Do not attach any DNS routes, custom domains or production sites.
3. Create a short-lived **account API token restricted to Editor on that individual Worker**, not the whole account. See [Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/workers/) and [Wrangler GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/). Do not grant DNS, billing, production Worker or account administration access. Find your Cloudflare account ID. If individual-Worker scope is unavailable in your interface, stop and ask; don't substitute a broader token.
4. In the GitHub Explorer repo (Settings → Environments), create environment `pokkhi-assistant-preview`, limit deployment branches to `assistant-preview` if the option is available, and add these environment **secrets**:

   | Secret | Value |
   |---|---|
   | CLOUDFLARE_API_TOKEN | The scoped preview Worker API token |
   | CLOUDFLARE_ACCOUNT_ID | The Cloudflare account ID |
   | PREVIEW_ACCESS_KEY | A unique random key at least 24 characters long; keep it securely for the private AI test |

   Never paste these into Issues, source files, public GitHub variables or a chat. The key goes to Cloudflare as a secret in the same deployment. Nothing is embedded in the frontend.
5. In the repo's Settings → Secrets and variables → Actions → Variables, add the following repository variables:

   | Variable | Value |
   |---|---|
   | POKKHI_PREVIEW_ORIGIN | The exact Worker URL, e.g. https://pokkhi-assistant-preview.YOUR-SUBDOMAIN.workers.dev (no path) |
   | POKKHI_PREVIEW_DEPLOY_FREE | `yes`, **only** after confirming the account is Workers Free |

6. Tell the developer that setup is complete. A push to `assistant-preview` triggers the workflow. The initial no-credentials check verifies the build and dry-runs Wrangler without deployment. The opt-in job deploys the existing beta Worker only, verifies the static URL, rejection of unauthenticated/unapproved-origin AI calls and exactly one authenticated inference attempt. It will not retry inference or try a paid model. If AI fails (e.g. quota or model unavailable), the static preview/local tools continue working. The verified URL is reported in the workflow summary on success.

### Using the hybrid assistant

Open the verified workers.dev preview or the GitHub Pages beta at https://agayan401.github.io/pokkhi-habitat-explorer/ and click **Ask Pokkhi**. Use one message field and Send button for everything. The chat retains up to 20 exchanges in page memory; New chat clears them. Exact follow-ups such as “by year” and “same for 2020” reuse the most recent validated analysis. Charts, checklists and sources can be expanded when needed. The assistant automatically tries validated local analysis or documented FAQs first. Only unfamiliar wording or questions beyond the supported report-count grammar can fall back to Cloudflare AI; invalid filters, ambiguous places or bird names and unavailable data must be corrected rather than guessed. In the private beta, the first AI-bound question asks for the preview key; it stays only in page memory until reload, and the password field is immediately cleared. No key is needed for local queries. Only the typed question is sent for inference; no pin, coordinates, or observation records are added automatically. Don't enter private information. The optional model proposes a query for review and local execution or explains the documented methodology. It never supplies authoritative report counts. Before any key-free public launch, add and test an abuse-control strategy (e.g. free Turnstile and enforced usage limits). The quota and private preview key protect the AI route; its per-IP throttle is in-memory and not distributed. Public key-free deployment to pokkhi.in would need a reviewed abuse-control strategy. Only the exact workers.dev origin and https://agayan401.github.io are allowed by the beta API.

To stop future deployments set `POKKHI_PREVIEW_DEPLOY_FREE` to `no`. This stops CI deployments but **does not disable an already deployed Worker or AI endpoint**. Disable the beta Worker in the Cloudflare dashboard before upgrading the account, or remove its PREVIEW_ACCESS_KEY secret. Revoke the short-lived API token when no longer needed. Do not change any live Pokkhi route.

## Tests
Run `node release/assistant-preview/test-core.cjs` in the checked-out repository. It decodes the actual public point and year files using the existing Explorer code, reconciles report totals against the original aggregation routine and checks exports, unsupported inputs, dates, seasons and the worker contract using a mock AI binding. The branch CI also attempts a real Chromium smoke test on the assembled preview.
