# Headroom

A small, calm page that shows this month's Google Cloud spend against a monthly
budget, with a breakdown by service or project.

One rounded shape stands for the budget. It fills with soft bands of colour as
the month's costs come in, one band per service or project, and the space left
at the top is the budget that is left. Below it: a bar for each day, a forecast
for the end of the month, and the list behind the bands.

## How it gets its numbers

- **Sample data** by default, generated in `app/data.js`, so the page always
  opens to something.
- **Real spend** from the Cloud Billing export in BigQuery (standard usage
  cost), read with the viewer's own sign-in and read-only `SELECT` queries.
  On the public site the viewer signs in to Google in the page and the browser
  asks BigQuery directly. As a Claude artifact, the page uses the viewer's
  BigQuery connection instead. There is no backend, no key and no service
  account. Costs are net of credits, and days follow Google's billing clock
  (US Pacific).

Setting up the export and the sign-in takes a few minutes: see
[terraform/README.md](terraform/README.md).

## Layout

```
app/
  index.html   the page
  style.css    the look: tokens at the top, light only
  config.js    data set name, connector name, sign-in scope (no project or client id is stored here)
  data.js      sample month, and the summary every view is drawn from
  field.js     the two drawings (budget field, daily bars) as SVG
  live.js      real spend: queries and the conversion to the same shape as sample data
  auth.js      Google sign-in for the public site (token kept in memory only)
  app.js       wiring: state, events, text
terraform/
  main.tf      the BigQuery data set the billing export writes into
.github/workflows/
  pages.yml    publishes app/ to GitHub Pages
```

No build step and no dependencies. The page is plain HTML, CSS and scripts.

## Running it

Every push to `main` that touches `app/` publishes that folder to GitHub Pages
(see `.github/workflows/pages.yml`). The public site opens on the sample data.

To see real spend there, press **Sign in to Google Cloud** at the foot of the
page. It asks once for the project that holds the billing export and for an
OAuth client ID made for the site, then signs in with Google's pop-up and asks
for one read-only permission. The access token stays in the page's memory and
is gone when the page closes or on **Sign out**.

When the page runs as a Claude artifact it skips all of that and reads through
the viewer's BigQuery connection.

## Notes

- The budget is set in the page (slider or typed) and remembered on the device.
- The forecast carries the last seven days' average to the end of the month.
- The project ID and the OAuth client ID are asked for once in the page and
  kept on the device, so neither is committed here. Keep `terraform.tfvars`
  out of git as well.
