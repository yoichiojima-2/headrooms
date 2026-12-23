/* Headroom: where real spend lives.
 *
 *   projectId  the Google Cloud project that holds the billing export data
 *              set and that the read-only queries run in. Left empty on
 *              purpose: the page asks for it once and remembers it on the
 *              device, so no project name sits in this source.
 *   datasetId  the BigQuery data set the Cloud Billing export writes to
 *   server     the display name of the BigQuery connector in Claude
 */
(function (root) {
  "use strict";
  root.Headroom = root.Headroom || {};
  root.Headroom.config = {
    projectId: "",
    datasetId: "billing_export",
    server: "Google Cloud BigQuery"
  };
})(typeof window !== "undefined" ? window : globalThis);
