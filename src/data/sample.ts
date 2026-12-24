import type { CostRow, Month, PreviousTotals } from "../types";

/* A made-up month, so the page always opens to something. */

interface SampleService {
  name: string;
  /** Typical cost per day, in yen. */
  base: number;
  /** How much a day can stray from the base, as a share of it. */
  swing: number;
  /** How the cost divides between the sample projects. */
  split: number[];
  /** Last month's cost relative to this month's. */
  lastMonth: number;
}

const SERVICES: SampleService[] = [
  { name: "Vertex AI", base: 148, swing: 0.45, split: [0.8, 0.05, 0.15], lastMonth: 0.74 },
  { name: "Cloud Run", base: 82, swing: 0.18, split: [0.45, 0.45, 0.1], lastMonth: 1.06 },
  { name: "BigQuery", base: 47, swing: 0.6, split: [0.6, 0.1, 0.3], lastMonth: 1.31 },
  { name: "Cloud Storage", base: 23, swing: 0.05, split: [0.3, 0.5, 0.2], lastMonth: 0.98 },
  { name: "Networking", base: 13, swing: 0.3, split: [0.3, 0.6, 0.1], lastMonth: 0.9 },
  { name: "Artifact Registry", base: 6, swing: 0.1, split: [0.5, 0.3, 0.2], lastMonth: 1.0 },
];
const PROJECTS = ["agent-lab", "personal-site", "sandbox"];

/** A small seeded generator, so the sample month is the same on every visit. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shaped like a small personal account: a steady base, quieter weekends, and
 * one busy day on the largest service.
 */
export function sampleMonth(now: Date = new Date()): Month {
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const today = now.getDate();
  const random = seededRandom(year * 100 + monthIndex + 1);
  const busyDay = Math.max(2, Math.round(daysInMonth * 0.55));

  const rows: CostRow[] = [];
  const previous: PreviousTotals = { service: {}, project: {} };
  for (const service of SERVICES) previous.service[service.name] = 0;
  for (const project of PROJECTS) previous.project[project] = 0;

  for (let day = 1; day <= today; day++) {
    const weekday = new Date(year, monthIndex, day).getDay();
    const weekend = weekday === 0 || weekday === 6 ? 0.72 : 1;

    SERVICES.forEach((service, s) => {
      let cost = service.base * weekend * (1 + (random() - 0.5) * 2 * service.swing);
      if (s === 0 && day === busyDay) cost *= 3.4;
      if (s === 2 && day === busyDay + 1) cost *= 2.1;

      PROJECTS.forEach((project, p) => {
        const share = Math.round(cost * service.split[p]);
        rows.push({ day, service: service.name, project, cost: share });
        previous.service[service.name] += share * service.lastMonth;
        previous.project[project] += share * service.lastMonth;
      });
    });
  }

  return { sample: true, currency: "JPY", year, monthIndex, daysInMonth, today, rows, previous };
}
