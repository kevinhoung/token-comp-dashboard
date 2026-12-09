// AI-generated review copy for the Performance Rating card, keyed by persona id. Fictional sample text.
// Covers each person's latest review only (Nov 2026): Maya's first review as Staff Engineer after her May 1, 2026
// promotion; Theo's promotion back to Engineering Manager, effective Nov 1, 2026. Peers are named by role, not by person.
import type { RatingCode } from "./config.ts";

export interface ReviewCopy {
  summary: string;               // 2-3 sentences
  manager: string;               // 2 sentences
  peer: { role: string; text: string }; // 1-2 sentences
  nextLevel: [praise: string, growth: string, praise: string]; // compliment sandwich, from the manager
}

// One sentence per rating level.
export const RATING_MEANING: Record<RatingCode, string> = {
  DNME: "The work this period fell short of what the role requires, and a clear plan is needed to close the gap.",
  MME: "Most of the role's expectations were met, with one or two important areas still below the bar.",
  ME: "The role's expectations were fully met, with steady, reliable results all period.",
  EE: "Results went beyond what the role requires, with impact felt outside the immediate team.",
  GEE: "Results were far beyond the role's expectations and set a new standard for the level.",
};

export const REVIEWS: Record<string, ReviewCopy> = {
  e_maya: {
    summary: "In her first period as Staff Engineer, Maya took over the payments platform roadmap and shipped the first two milestones on time. She also kept the on-call rotation she redesigned running smoothly. Her work fully met the bar for her new level.",
    manager: "Maya settled into the Staff Engineer role quickly after her May 1, 2026 promotion. She is meeting the expectations of the new level, and the next step is wider reach across teams.",
    peer: { role: "Senior Engineer, Platform team", text: "Maya's design reviews are the clearest on the floor. She made our shared services easier to work with for every team that depends on them." },
    nextLevel: [
      "Your technical judgment is already trusted across the org.",
      "To grow as a Staff Engineer, write down and share the direction for systems you do not own, so other teams can move without you in the room.",
      "You already mentor well one on one, and that same clarity will carry this.",
    ],
  },
  e_theo: {
    summary: "Theo rebuilt a steady planning rhythm after his 2022 move to Engineering Team Lead, and his teams have hit their quarterly plans for two years running. He closed every open role on time this period and grew two leads into managers. That record is the reason for his promotion back to Engineering Manager.",
    manager: "Theo took the step back seriously and came out of it a stronger leader. I recommend him for Engineering Manager, effective Nov 1, 2026.",
    peer: { role: "Product Manager, Core team", text: "Theo flags schedule risk early now, so product can plan around it. He is easy to work with and always makes time for questions." },
    nextLevel: [
      "Your planning discipline is now one of the most reliable on the floor.",
      "To grow as an Engineering Manager, take on a second team and keep that same rhythm while you hire its next lead.",
      "Your people already trust you to keep them steady, which makes the larger scope very doable.",
    ],
  },
};
