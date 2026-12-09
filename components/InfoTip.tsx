// Small gray circled "i" with a definition tooltip. Opens on hover and on keyboard focus (CSS only); the button is
// described by the tooltip text (aria-describedby), so screen readers read the definition too.
export function InfoTip({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <span className="itip">
      <button type="button" className="itip-btn" aria-label={label} aria-describedby={id}>i</button>
      <span role="tooltip" id={id} className="itip-tt">{children}</span>
    </span>
  );
}
