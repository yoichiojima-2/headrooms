# Connecting real spend

Headroom reads the Cloud Billing export from BigQuery with your own sign-in.
It only runs SELECT queries. No key or service account is involved.

There are two places it runs, and steps 1 and 2 are the same for both:

- **The public site** (GitHub Pages): you sign in to Google in the page. Do
  steps 1, 2 and 3a.
- **The private page inside Claude**: it uses your BigQuery connection in
  Claude. Do steps 1, 2 and 3b.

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

## 3a. Public site: make a sign-in client

The page signs you in with Google's own pop-up and asks BigQuery directly from
your browser. For that, Google needs to know the site. This is a console step,
done once, in the same project as the data set (any project of yours works).

1. Open **Google Auth Platform** in the Google Cloud console. If it asks you to
   set the app up first, give it a name such as Headroom and your email.
2. On the **Audience** page, pick who may sign in:
   - **Internal** if the project belongs to an organisation (a Google Workspace
     or Cloud Identity account). Only people in it can sign in, and there is
     nothing more to do.
   - Otherwise **External**, left in **Testing**, with your own address added
     under **Test users**. Google then shows a "hasn't verified this app"
     notice when you sign in, and asks you to allow access again every seven
     days. Both are normal for a private tool.
3. On the **Clients** page, **Create client**, type **Web application**. Under
   **Authorized JavaScript origins** add the site's origin: scheme and host
   only, no path. For this repository's Pages site that is
   `https://yoichiojima-2.github.io`. Leave the redirect URIs empty.
4. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). The
   client secret is not used anywhere.

Then open the site, press **Sign in to Google Cloud**, enter the project ID and
the client ID once, press the button again and choose your account. Both IDs
are remembered on that device only. Neither is in this repository, and the
access token Google hands back lives in the page's memory until you close it
or press **Sign out**.

What you allow: the page asks for one permission, *view your data across
Google Cloud services* (`cloud-platform.read-only`). BigQuery's API accepts
three scopes for running a query and this is the only read-only one. The
account you sign in with needs to be able to read the data set and run queries
in the project (BigQuery Data Viewer and BigQuery Job User, or Owner).

This sign-in has been tested against simulated answers from Google, not yet
against a real client.

## 3b. Inside Claude: let the BigQuery connection reach it

The page reads with whichever Google account the BigQuery connection in Claude
is signed in as. Either:

- connect BigQuery in Claude with the same Google account that owns the
  project, or
- keep the connection as it is and set `reader` in `terraform.tfvars` to that
  other account, for example `reader = "user:name@example.com"`, then apply
  again. That account may then read the data set and run queries in the project.

Then open Headroom inside Claude, press **Load real spend**, and enter the
project ID once. It is remembered on that device.

## 4. First numbers

Google says the first data can take a few hours to arrive, and up to five days
to catch up on the current and previous month.

## Keep in mind

- Don't delete the export table. Google cannot backfill deleted rows.
- Don't remove Google's export service account from the data set, or the
  export stops updating.
- `terraform.tfvars` stays on your machine. It is in `.gitignore`.
