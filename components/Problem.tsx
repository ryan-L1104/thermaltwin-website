const stats = [
  { big: "300,000", text: "gallons of water per day at a large data center" },
  { big: "2×", text: "data center electricity use expected by 2030 (IEA)" },
  {
    big: "100°C",
    text: "the most a transistor can run at before it slows down or breaks",
  },
];

export default function Problem() {
  return (
    <section id="problem">
      <h2>AI chips run hot, and cooling reacts too late.</h2>
      <p className="lede">
        A rack can jump from idle to full load in seconds. Most cooling only
        responds after temperatures rise, so operators overcool to stay safe,
        wasting water and electricity.
      </p>
      <div
        className="scale"
        role="img"
        aria-label="Temperature scale from 18 to 120 degrees Celsius with a 100 degree chip limit"
      >
        <div className="bar">
          <i style={{ left: "80%" }}>100°C chip limit</i>
        </div>
        <div className="ends">
          <span>18°C</span>
          <span>120°C</span>
        </div>
      </div>
      <div className="grid3">
        {stats.map((s) => (
          <div className="stat" key={s.big}>
            <div className="big">{s.big}</div>
            {s.text}
          </div>
        ))}
      </div>
    </section>
  );
}
