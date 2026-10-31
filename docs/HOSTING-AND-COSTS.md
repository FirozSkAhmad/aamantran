# Hosting and costs

The goal agreed with the owner: run everything on free tiers while building, and pay
only what protects customers once real invitations are live. Prices and limits were
checked on **31 October 2026**. Free tiers change, so recheck each pricing page when
signing up.

## The stack and what it costs

| Piece | Service | Cost | Free allowance (Oct 2026) |
|---|---|---|---|
| Domain (`yourbrand.in`) | any registrar | **about ₹500–1,000 a year** | none, this is the one unavoidable cost |
| Landing page, studio, template builds | Cloudflare Pages | free | static files are effectively unlimited |
| Customer links (`*.yourbrand.in`) | Cloudflare Workers | free | 100,000 requests a day, 10 ms CPU each, resets at midnight UTC |
| Films, posters, customer photos, template builds, published site JSON | Cloudflare R2 | free | 10 GB stored, 1 million writes and 10 million reads a month, **downloads always free** |
| Drafts, sites, payments (database) | Neon Postgres | free | 0.5 GB per project; sleeps after 5 minutes idle and **wakes by itself** on the next request |
| Code and automatic checks | GitHub | free | private repos are free |
| Payments | Razorpay | **2% + 18% GST per sale** (about ₹24 on a ₹999 plan) | no setup or yearly fee |

Razorpay notes:
- New merchants activated on or after 1 July 2026 get 90 days at 0% on up to
  ₹5 lakh of sales.
- Sources disagree on whether UPI is charged the 2%. Check razorpay.com/pricing
  before setting prices.

## How far the free tiers go

- **Workers.** Opening an invitation is one Worker request; the template files come
  from Pages and R2. 100,000 a day is about 3 million opens a month. A wedding sent
  to 300 guests gets roughly 1,000 opens. That covers well over a hundred live
  weddings at once, with opens spread over the weeks they're live.
- **R2.** 100 templates' films and posters take about 0.4 GB. The rest of the 10 GB
  holds roughly 500 invitations with customer photos. Beyond that, R2 charges
  $0.015 per GB a month, about ₹13 per 10 GB.
- **Neon.** One invitation record is about 2 KB, so 0.5 GB holds over 100,000.

## Decisions

1. **Guests opening links never touch the database.** At publish time, the API
   writes the site's details as a small JSON file to R2 or KV. The Worker reads
   that file, so the database sleeping on the free tier never slows a guest down.
2. **Use Neon, not Supabase, for the free database.** Supabase's free projects
   pause after 7 days of low activity and must be woken by hand from the
   dashboard. Until then every connection fails. Neon wakes on its own.
3. **Move Workers to the $5/month plan (about ₹450) on launch day.** On the free
   plan, going over 100,000 requests in a day makes customer links show error 1027
   until midnight UTC. A broken link on someone's wedding day costs far more than
   ₹450. The paid plan includes 10 million requests a month. Stay free until then.
4. **Films are encoded as standard web video** (H.264, BT.709, limited range, CRF 22,
   faststart). This keeps them small and decoded the same on every phone.
   `tools/visual-check/media.mjs` checks it.

## Monthly cost

| Stage | Cost |
|---|---|
| Building and testing | domain only, about ₹500–1,000 a year |
| Live with customers | domain + about ₹450 a month (Workers paid) + 2% + GST per sale |
| Growing past the free storage or database | R2 about ₹13 per extra 10 GB a month; Neon paid plan when the database passes 0.5 GB |

Each sale (₹499–1,799) more than covers the monthly bill, so hosting never costs out
of pocket once invitations are selling.

## Sources (checked 31 Oct 2026)

- [Cloudflare Workers pricing (official docs)](https://developers.cloudflare.com/workers/platform/pricing/)
- [A free serverless tier built for daily traffic (Cloudflare)](https://www.cloudflare.com/perspectives/a-free-serverless-tier-built-for-daily-traffic/)
- [Cloudflare R2 pricing 2026 (Filebase)](https://filebase.com/blog/cloudflare-r2-pricing-costs-savings-and-alternatives-in-2026/)
- [Cloudflare R2 pricing explained (Mecanik)](https://mecanik.dev/en/posts/cloudflare-r2-pricing-explained-real-costs-vs-s3-and-backblaze/)
- [Neon vs Supabase 2026 (DesignRevision)](https://designrevision.com/blog/supabase-vs-neon)
- [Supabase free tier limits discussion (GitHub)](https://github.com/orgs/supabase/discussions/33121)
- [Neon vs Supabase free tiers benchmarked (DevOps Daily)](https://devops-daily.com/posts/neon-vs-supabase-free-tier-benchmarks)
- [Razorpay: payment gateway with no hidden charges](https://razorpay.com/blog/payment-gateway-transparent-pricing-explained/)
- [Razorpay review 2026 (Flozic)](https://www.flozic.ai/blog/reviews/razorpay-review)
- [Razorpay review 2026 (Xflow)](https://www.xflowpay.com/blog/razorpay-review)
