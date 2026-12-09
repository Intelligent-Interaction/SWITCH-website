# SWITCH project website

Public-facing site for the SWITCH benchmark and its contribution community. The site explains tangible control interfaces, displays video cases selected from the [official public dataset](https://huggingface.co/datasets/BAAI-Agents/SWITCH), links to the [paper](https://arxiv.org/abs/2511.17649) and repository, and accepts TCI data and research ideas for review.

**Live website:** https://switch-tci-world.poisedbead8.chatgpt.site

**Source repository:** https://github.com/Intelligent-Interaction/SWITCH-website

## Source

- `site/` contains the bilingual page, visual system and browser interactions.
- `worker/index.js` serves the page, selects dataset video cases, proxies public media, accepts submissions, and provides an owner-only review API.
- `drizzle/` provisions a D1 submission queue and engagement counters. Uploaded files are private R2 objects; they are never served publicly by the site.
- `scripts/build.sh` assembles the Worker and migration files into `dist/`.

Build and validate with `bash scripts/build.sh && node scripts/validate-artifact.mjs`. Preview the page locally with `node scripts/preview.mjs`.

The Site must bind D1 as `DB` and R2 as `BUCKET`. Set `ADMIN_USER_ID` to the owner's Site user ID as a secret environment variable. Visit `/admin` while signed in to review submissions. Only submissions whose contributors opted into public text display may be approved for the community page. Uploaded files require separate publication permission.

The public view counter records page loads from the landing page. Likes are deduplicated by a random browser ID stored locally and may be toggled. These are lightweight engagement indicators, not fraud-resistant analytics. No IP address or third-party analytics service is stored by the counter.

Video paths are resolved from the public `generation_open`, `openqa_hf_500` and `mcq_hf_1500` subset metadata. The public QA subsets do not contain answer labels. The official dataset card currently has conflicting license metadata and prose; confirm reuse terms with the maintainers before changing the site's contribution or asset licensing language.
