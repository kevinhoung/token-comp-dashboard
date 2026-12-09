// Fictional people, one per scenario. Rules in config.ts turn these specs into grants and vesting.
// Levels are whole numbers, L1 to L8. Merits change pay only; promotions and downlevels change the level.
// Dates are fixed and rebased (valid through DATA_VALID_THROUGH).
// Everyone is reviewed at both company cycles (May 1 and Nov 1). Salary changes take effect on a cycle date, except
// the hire: one merit a year per person (Maya Nov, Theo May), none within 6 months after a promotion.
import type { RatingCode } from "./config.ts";
export type Scenario = "uplevel" | "downlevel" | "downlevel_uplevel" | "same_level";
export interface PersonaSpec {
  id: string; name: string; initials: string; location: string; currency: string; scenario: Scenario;
  hire: string; manager: string | null; email: string;
  managerName?: string; // People Manager who is not a profile in the sample (shown as text only)
  salary: { date: string; event: "hire" | "merit" | "promotion" | "downlevel"; title: string; level: string; amount: number }[];
  ratings?: Record<string, RatingCode>; // by cycle effective date; any other eligible cycle is ME
}

export const PERSONAS: PersonaSpec[] = [
  {
    id: "e_maya", name: "Maya Vale", initials: "MV", location: "Austin, US", currency: "USD", scenario: "uplevel",
    hire: "2022-10-01", manager: "e_theo", email: "maya.vale@example.com",
    salary: [
      { date: "2022-10-01", event: "hire", title: "Senior Engineer", level: "L4", amount: 156_000 },
      { date: "2023-11-01", event: "merit", title: "Senior Engineer", level: "L4", amount: 164_000 },
      { date: "2024-11-01", event: "merit", title: "Senior Engineer", level: "L4", amount: 172_000 },
      { date: "2025-11-01", event: "merit", title: "Senior Engineer", level: "L4", amount: 180_000 },
      // Promotion on the May cycle; no Nov 2026 merit (within 6 months after the promotion).
      { date: "2026-05-01", event: "promotion", title: "Staff Engineer", level: "L5", amount: 200_000 },
    ],
    ratings: {
      "2023-05-01": "ME", "2023-11-01": "ME", "2024-05-01": "ME", "2024-11-01": "ME", "2025-05-01": "ME",
      "2025-11-01": "EE", "2026-05-01": "EE", "2026-11-01": "ME",
    },
  },
  {
    id: "e_theo", name: "Theo Park", initials: "TP", location: "Berlin, Germany", currency: "EUR", scenario: "downlevel_uplevel",
    hire: "2021-06-01", manager: null, managerName: "Dana Cole", email: "theo.park@example.com",
    salary: [
      { date: "2021-06-01", event: "hire", title: "Engineering Manager", level: "L6", amount: 205_000 },
      { date: "2022-05-01", event: "downlevel", title: "Engineering Team Lead", level: "L5", amount: 171_000 }, // pay cut to L5 pay
      { date: "2023-05-01", event: "merit", title: "Engineering Team Lead", level: "L5", amount: 177_000 },
      { date: "2024-05-01", event: "merit", title: "Engineering Team Lead", level: "L5", amount: 183_000 },
      { date: "2025-05-01", event: "merit", title: "Engineering Team Lead", level: "L5", amount: 190_000 },
      { date: "2026-05-01", event: "merit", title: "Engineering Team Lead", level: "L5", amount: 196_000 },
      // Promotion back to L6 on the Nov cycle, 4.5 years after the downlevel.
      { date: "2026-11-01", event: "promotion", title: "Engineering Manager", level: "L6", amount: 230_000 },
    ],
    // DNME = no bonus that cycle; MME = half of target.
    ratings: {
      "2022-05-01": "DNME", "2022-11-01": "MME", "2023-05-01": "MME", "2023-11-01": "ME", "2024-05-01": "ME",
      "2024-11-01": "ME", "2025-05-01": "EE", "2025-11-01": "EE", "2026-05-01": "EE", "2026-11-01": "EE",
    },
  },
];
