# Headroom

A small, calm page that shows this month's Google Cloud spend against a monthly
budget, with a breakdown by service or project.

One rounded shape stands for the budget. It fills with soft bands of colour as
the month's costs come in, one band per service or project, and the space left
at the top is the budget that is left. Below it: a bar for each day, a forecast
for the end of the month, and the list behind the bands.

## How it gets its numbers

- **Sample data** by default, generated in `src/data/sample.ts`, so the page
  always opens to something.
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

React and TypeScript, built with Vite. The page has no backend.

```
index.html            the page shell: fonts, stylesheet, the root element
src/
  main.tsx            starts the page
  App.tsx             the page, top to bottom
  styles.css          the look: tokens at the top, light only
  config.ts           data set name, connector name, sign-in scope (no project or client id)
  types.ts            the shapes everything is built from: Month, Summary, Group
  components/         one file per section of the page
    Hero.tsx            spent, budget, state, and the budget panel
    BudgetField.tsx     the colour field and the sentence under it
    DayBars.tsx         a bar per day, with drag-to-read
    Breakdown.tsx       the list by service or project
    Source.tsx          the foot: where the numbers come from, sign-in
  data/               numbers, with no React in them
    sample.ts           the made-up month
    summarize.ts        a month and a budget in, everything the screen shows out
    format.ts           money and month names
  live/               real spend
    queries.ts          the two SELECTs
    result.ts           BigQuery's answer, turned into the same Month as the sample
    read.ts             find the export's table, then read the costs
    claude.ts           the way in inside Claude: the BigQuery connector
    bigquery.ts         the way in on the public site: BigQuery's API with a token
    google.ts           Google sign-in (token kept in memory only)
    errors.ts           every way it can fail, by name
  state/
    useHeadroom.ts      all of the page's state and actions, in one hook
    settings.ts         what is remembered on the device
    budget.ts           starting budget and slider range
    messages.ts         the words for each failure
  hooks/              small reusable hooks (count-up, fit text, width)
  test/fakes.ts       stand-ins for Google, BigQuery and Claude, for the tests
terraform/
  main.tf             the BigQuery data set the billing export writes into
.github/workflows/
  pages.yml           tests, builds and publishes to GitHub Pages
```

Where to start reading: `src/App.tsx` for the page, `src/state/useHeadroom.ts`
for what it does, `src/types.ts` for the data.

## Running it

```sh
npm install
npm run dev      # the page on a local address, reloading as you edit
npm test         # the tests, against stand-ins for Google, BigQuery and Claude
npm run build    # type-checks, then writes the site to dist/
```

Every push to `main` that touches the page runs the tests, builds, and
publishes `dist/` to GitHub Pages (see `.github/workflows/pages.yml`). The
public site opens on the sample data.

To see real spend there, press **Sign in to Google Cloud** at the foot of the
page. It asks once for the project that holds the billing export and for an
OAuth client ID made for the site, then signs in with Google's pop-up and asks
for one read-only permission. The access token stays in the page's memory and
is gone when the page closes or on **Sign out**.

The same build also runs as a Claude artifact. There it skips all of that and
reads through the viewer's BigQuery connection.

## Notes

- The budget is set in the page (slider or typed) and remembered on the device.
- The forecast carries the last seven days' average to the end of the month.
- The project ID and the OAuth client ID are asked for once in the page and
  kept on the device, so neither is committed here. Keep `terraform.tfvars`
  out of git as well.
