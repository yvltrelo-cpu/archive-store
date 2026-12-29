export default function Skeleton() {
  return (
    <div className="shop" aria-label="Loading">
      <div className="shop-in">
        <div className="logo"><div className="skeleton" style={{ width: 240, height: 70 }} /></div>
        <div className="navrow"><div className="cats">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" style={{ width: 64, height: 34, flex: "none" }} />)}</div></div>
        <div className="grid-products" style={{ "--cols": 5, "--gap": "28px" } as React.CSSProperties}>
          {Array.from({ length: 10 }, (_, i) => <div key={i} className="skeleton" style={{ aspectRatio: "3/4" }} />)}
        </div>
      </div>
    </div>
  );
}
