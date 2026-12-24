/* The two SELECTs that read the Cloud Billing export (standard usage cost). */

/** Days and months follow Google's billing clock, the one budgets and invoices use. */
export const BILLING_ZONE = "America/Los_Angeles";

/** Where the export lives. */
export interface ExportLocation {
  projectId: string;
  datasetId: string;
}

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const DATASET_ID = /^[A-Za-z0-9_]{1,1024}$/;
const EXPORT_TABLE = /^gcp_billing_export_v1_[A-Za-z0-9_]+$/;

export const isProjectId = (text: string) => PROJECT_ID.test(text);
export const isExportTable = (text: string) => EXPORT_TABLE.test(text);

/** Both IDs go into query text, so only well-formed ones are let through. */
export function isValidLocation(where: ExportLocation): boolean {
  return PROJECT_ID.test(where.projectId) && DATASET_ID.test(where.datasetId);
}

/** Finds the export's table. Its name ends in the billing account's ID, so it is looked up. */
export function tableQuery(where: ExportLocation): string {
  return (
    `SELECT table_name FROM \`${where.projectId}.${where.datasetId}.INFORMATION_SCHEMA.TABLES\` ` +
    `WHERE STARTS_WITH(table_name, 'gcp_billing_export_v1_') ORDER BY table_name LIMIT 1`
  );
}

/**
 * Net cost (cost plus credits, which are negative), in two parts:
 *   'cur'   this month, by day, service and project
 *   'prev'  last month up to the same day, by service and project
 */
export function costQuery(where: ExportLocation, table: string): string {
  const today = `CURRENT_DATE('${BILLING_ZONE}')`;
  const monthStart = `DATE_TRUNC(${today}, MONTH)`;
  return [
    `WITH base AS (`,
    ` SELECT DATE(usage_start_time, '${BILLING_ZONE}') AS d,`,
    ` service.description AS service,`,
    ` IFNULL(project.id, 'No project') AS project,`,
    ` currency,`,
    ` cost + IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) AS c), 0) AS net`,
    ` FROM \`${where.projectId}.${where.datasetId}.${table}\``,
    ` WHERE usage_start_time >= TIMESTAMP(DATE_SUB(${monthStart}, INTERVAL 1 MONTH), '${BILLING_ZONE}')`,
    `)`,
    ` SELECT 'cur' AS part, FORMAT_DATE('%F', d) AS day, service, project, ANY_VALUE(currency) AS currency, ROUND(SUM(net), 4) AS cost`,
    ` FROM base WHERE d >= ${monthStart} GROUP BY day, service, project`,
    ` UNION ALL`,
    ` SELECT 'prev' AS part, CAST(NULL AS STRING) AS day, service, project, ANY_VALUE(currency) AS currency, ROUND(SUM(net), 4) AS cost`,
    ` FROM base WHERE d < ${monthStart}`,
    ` AND EXTRACT(DAY FROM d) <= EXTRACT(DAY FROM ${today})`,
    ` GROUP BY service, project`,
  ].join("");
}
