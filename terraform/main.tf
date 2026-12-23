# Headroom: the one piece of Google Cloud setup that Terraform can do.
#
# Creates the BigQuery data set that the Cloud Billing export writes into.
# Switching the export itself on is a console step (see README.md); Google's
# setup guide documents no other way.
#
# Nothing here costs money by itself. The export table for a personal account
# is small, and BigQuery's free tier covers storing and reading it.

terraform {
  required_version = ">= 1.6"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = ">= 5.0"
    }
  }
}

provider "google" {
  project = var.project_id
}

resource "google_bigquery_dataset" "billing_export" {
  project       = var.project_id
  dataset_id    = var.dataset_id
  friendly_name = "Cloud Billing export"
  description   = "Standard usage cost export from Cloud Billing. Read by Headroom."

  # A multi-region (US or EU) is what makes Google backfill the current and
  # previous month when the export is first switched on. A single region gets
  # data only from the day the export starts. It cannot be changed later.
  location = var.location

  # Billing rows must not expire, and Google cannot backfill deleted ones.
  default_table_expiration_ms = null
  delete_contents_on_destroy  = false

  labels = {
    app = "headroom"
  }
}

output "dataset" {
  description = "Pick this project and data set on the Billing export page."
  value       = "${google_bigquery_dataset.billing_export.project}.${google_bigquery_dataset.billing_export.dataset_id}"
}

# Optional. Only needed if Claude's BigQuery connection signs in as a different
# Google account from the one that owns this project. Leave `reader` unset when
# the connection uses the same account.
resource "google_bigquery_dataset_iam_member" "reader" {
  count      = var.reader == null ? 0 : 1
  project    = var.project_id
  dataset_id = google_bigquery_dataset.billing_export.dataset_id
  role       = "roles/bigquery.dataViewer"
  member     = var.reader
}

resource "google_project_iam_member" "reader_runs_queries" {
  count   = var.reader == null ? 0 : 1
  project = var.project_id
  role    = "roles/bigquery.jobUser"
  member  = var.reader
}
