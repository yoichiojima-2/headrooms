variable "project_id" {
  description = "Project that holds the billing export data set. It should be linked to the billing account you want to watch."
  type        = string
}

variable "dataset_id" {
  description = "Name of the BigQuery data set. Headroom looks for this name."
  type        = string
  default     = "billing_export"
}

variable "location" {
  description = "US or EU. Keep a multi-region so Google backfills the current and previous month."
  type        = string
  default     = "US"

  validation {
    condition     = contains(["US", "EU"], var.location)
    error_message = "Use US or EU so the export is backfilled."
  }
}

variable "reader" {
  description = "Optional. Another Google account that may read the export and run queries here, as an IAM member such as \"user:name@example.com\". Leave unset when Claude's BigQuery connection signs in as the account that owns the project."
  type        = string
  default     = null
}
