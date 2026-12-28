const fixes = [
  {
    title: "Printed parts overheated",
    problem: "Our first 3D-printed parts were made of PLA filament, and they overheated.",
    fix: "We switched to PETG filament and designed a clamp system that simulates what a real server would be like.",
  },
  {
    title: "Leaks in early runs",
    problem: "Small gaps between parts let water run out during our first test runs.",
    fix: "We reduced the space between parts in CAD.",
  },
];

export default function Process() {
  return (
    <section id="process">
      <div className="two">
        <div>
          <h2>How we built it</h2>
          <p className="lead">
            ThermalTwin is a software, so our process mainly consisted of
            creating a system to test its effectiveness. We started by designing
            a clamp mechanic, intended to lock the water circulation components
            and the heating devices together along with a temperature sensor
            that would give us the ideal configuration to simulate and take data
            to demonstrate the effectiveness of ThermalTwin.
          </p>
          <h3 className="hd">What went wrong, and what we changed</h3>
          <div className="fix">
            {fixes.map((f) => (
              <article key={f.title}>
                <h4>{f.title}</h4>
                <p>
                  <b>Problem</b>
                  {f.problem}
                </p>
                <p>
                  <b>Fix</b>
                  {f.fix}
                </p>
              </article>
            ))}
          </div>
        </div>
        {/* FLAIR SLOT 3: 3D model. Embed a Spline/Sketchfab iframe, or a three.js scene of the pump loop. */}
        <div className="slot tall">
          <div>
            <b>3D model of the cooling loop</b>
            <small>
              Export your CAD as a .glb and let visitors rotate it here.
            </small>
          </div>
        </div>
      </div>
    </section>
  );
}
