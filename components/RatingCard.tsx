// Performance Rating card for the latest review period (Overview, below the stat row; mirrored on the 1:1 guide).
// Period, rating and score come from the data; the review text is AI-generated sample copy from lib/model/reviews.ts.
import type { RatingCard as Rating } from "@/lib/model/derive";
import { RATINGS } from "@/lib/model/config";
import { RATING_MEANING, REVIEWS } from "@/lib/model/reviews";
import { ratingScore } from "@/lib/format";
import { AiSparkle } from "./AiSparkle";

const MAX = Object.keys(RATINGS).length; // 5-level scale

export function RatingCard({ rating, employeeId }: { rating: Rating | null; employeeId: string }) {
  const r = REVIEWS[employeeId];
  return (
    <section className="card rating" aria-label="Performance Rating">
      <div className="ct"><div><h3>Performance Rating</h3>{rating ? <p className="q">{rating.period_label}</p> : null}</div></div>
      {rating ? (
        <div className="rating-body">
          <div className="rating-main">
            <b className="rating-label">{rating.label}</b>
            <span className="rating-score">{ratingScore(rating.score)}</span>
            <span className="rating-steps" role="img" aria-label={`Score ${ratingScore(rating.score)}`}>
              {Array.from({ length: MAX }, (_, i) => <i key={i} className={i < rating.score ? "on" : ""} />)}
            </span>
          </div>
          <div className="review">
            <span className="ai-label"><AiSparkle />AI-Generated Summary</span>
            <h4>What This Rating Means</h4><p>{RATING_MEANING[rating.code]}</p>
            {r ? <>
              <h4>Review Summary</h4><p>{r.summary}</p>
              <details className="review-more">
                <summary>Show Full Review</summary>
                <h4>Manager Recommendation</h4><p>{r.manager}</p>
                <h4>Peer Recommendation</h4><p><span className="mut">{r.peer.role}:</span> {r.peer.text}</p>
                <h4>To Reach the Next Level</h4><p className="mut small">From the manager</p>
                <ul>{r.nextLevel.map((t, i) => <li key={i}>{t}</li>)}</ul>
              </details>
            </> : null}
          </div>
        </div>
      ) : <p className="mut">No Review Yet</p>}
    </section>
  );
}
