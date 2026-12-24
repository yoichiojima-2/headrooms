/* Headroom: where real spend lives.
 *
 *   projectId  the Google Cloud project that holds the billing export data
 *              set and that the read-only queries run in. Left empty on
 *              purpose: the page asks for it once and remembers it on the
 *              device, so no project name sits in this source.
 *   datasetId  the BigQuery data set the Cloud Billing export writes to
 *   server     the display name of the BigQuery connector in Claude
 *   scope      what the public site asks Google for at sign-in: read-only
 *   setupUrl   the setup notes the public site links to
 *
 * The OAuth client ID the public site signs in with is not kept here either.
 * Like the project ID, it is typed once in the page and stays on the device.
 */
(function (root) {
  "use strict";
  root.Headroom = root.Headroom || {};
  root.Headroom.config = {
    projectId: "",
    datasetId: "billing_export",
    server: "Google Cloud BigQuery",
    scope: "https://www.googleapis.com/auth/cloud-platform.read-only",
    setupUrl: "https://github.com/yoichiojima-2/headrooms/blob/main/terraform/README.md"
  };
})(typeof window !== "undefined" ? window : globalThis);
