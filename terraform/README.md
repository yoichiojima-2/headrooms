# Connecting real spend

Headroom reads the Cloud Billing export through your own BigQuery connection
in Claude. It only runs SELECT queries. No key or service account is involved.

Do these signed in to Google Cloud as the account whose spend you want to watch.

## 1. Create the data set

Pick a project that is linked to the billing account you want to watch.

```sh
gcloud auth application-default login
cd terraform
cp terraform.tfvars.example terraform.tfvars   # then put your project id in it
terraform init
terraform plan
terraform apply
```

This creates one empty BigQuery data set, `billing_export`, in the US
multi-region. It has not been applied or validated from Claude's side, so read
the plan first.

Prefer the console? In BigQuery, create a data set named `billing_export`,
location **US (multiple regions)**, with table expiration off. Same result.

## 2. Switch the export on

In the Google Cloud console: **Billing**, pick the billing account, then
**Billing export**, tab **BigQuery export**. Under **Standard usage cost**
enable the export, pick the project and the `billing_export` data set, and
save. Google's setup guide documents only this console way.

You need Billing Account Costs Manager or Administrator on the billing
account, and BigQuery User on the project.

## 3. Let Claude's BigQuery connection reach it

The page reads with whichever Google account the BigQuery connection in Claude
is signed in as. Either:

- connect BigQuery in Claude with the same Google account that owns the
  project, or
- keep the connection as it is and set `reader` in `terraform.tfvars` to that
  other account, for example `reader = "user:name@example.com"`, then apply
  again. That account may then read the data set and run queries in the project.

## 4. Load it

Open Headroom, press **Load real spend**, and enter the project ID once. It is
remembered on that device.

Google says the first data can take a few hours to arrive, and up to five days
to catch up on the current and previous month.

## Keep in mind

- Don't delete the export table. Google cannot backfill deleted rows.
- Don't remove Google's export service account from the data set, or the
  export stops updating.
- `terraform.tfvars` stays on your machine. It is in `.gitignore`.
