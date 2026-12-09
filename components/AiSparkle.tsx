// Sparkle icon marking AI-generated text.
export function AiSparkle({ size = 14 }: { size?: number }) {
  return (
    <svg className="ai-sparkle" width={size} height={size} viewBox="0 0 16 16" role="img" aria-label="AI-generated summary">
      <path d="M8 1.5l1.5 4 4 1.5-4 1.5L8 12.5 6.5 8.5l-4-1.5 4-1.5z" fill="currentColor" />
      <path d="M13 11l.6 1.4 1.4.6-1.4.6L13 15l-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" opacity=".7" />
    </svg>
  );
}
