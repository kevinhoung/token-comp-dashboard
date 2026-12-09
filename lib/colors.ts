// One color per event / grant word, used by every chart, legend and table dot (same word, same color everywhere).
// Keys: Fiat events (hire, merit, promotion, downlevel) and grant types (new_hire = Hire, promotion, bonus, refresh = Refresher).
export const EVENT_COLOR: Record<string, string> = {
  hire: "#0847F7",      // brand blue
  new_hire: "#0847F7",
  promotion: "#0B1020", // near-black navy
  downlevel: "#B26B00", // amber
  merit: "#5A6170",     // gray
  bonus: "#A9C2FF",     // light blue
  refresh: "#5B8CFF",   // mid blue
  vest: "#0847F7",      // vest diamonds: the Vested area color
};
