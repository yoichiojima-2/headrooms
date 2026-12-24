/* Where real spend lives.
 *
 * No project ID and no OAuth client ID are kept in this repository. The page
 * asks for them once and remembers them on the device.
 */
export const config = {
  /** The BigQuery data set the Cloud Billing export writes to. */
  datasetId: "billing_export",
  /** The display name of the BigQuery connector in Claude. */
  connector: "Google Cloud BigQuery",
  /** What the public site asks Google for at sign-in: read-only. */
  scope: "https://www.googleapis.com/auth/cloud-platform.read-only",
  /** The setup notes the public site links to. */
  setupUrl: "https://github.com/yoichiojima-2/headrooms/blob/main/terraform/README.md",
} as const;

/** The budget the sample month opens with, in yen. */
export const SAMPLE_BUDGET = 12000;
