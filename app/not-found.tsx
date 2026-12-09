import Link from "next/link";
export default function NotFound() {
  return (
    <div className="center">
      <div className="card login" style={{ textAlign: "left" }}>
        <span className="tag" style={{ alignSelf: "flex-start" }}><i />Fictional sample data</span>
        <h1 style={{ fontSize: 24 }}>Not Available</h1>
        <p className="mut">This page doesn&apos;t exist, or the current demo persona isn&apos;t allowed to see it. People see their own page; a People Manager also sees their direct reports and their 1:1 guides.</p>
        <div className="chips"><Link className="btn" href="/">Go to My Page</Link></div>
      </div>
    </div>
  );
}
