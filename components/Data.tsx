// All figures below come from our controller comparison graphs (same heater workload for every controller).
// Pump duty = commanded pump PWM (a stand-in for coolant flow), not measured energy. 20 °C is the test's target temperature.

const controllers = [
  { name: "Constant", color: "var(--c-const)", peak: 20.06, pump: 100.0, heat: 100.0, above: 6.8, exposure: 0.42 },
  { name: "Reactive", color: "var(--c-react)", peak: 20.38, pump: 59.42, heat: 35.0, above: 60.8, exposure: 10.2 },
  { name: "PID", color: "var(--c-pid)", peak: 20.31, pump: 65.38, heat: 44.54, above: 42.7, exposure: 6.05 },
  { name: "Predictive", color: "var(--c-pred)", peak: 20.19, pump: 65.16, heat: 44.19, above: 31.5, exposure: 3.66, win: true },
];

const maxAbove = Math.max(...controllers.map((c) => c.above));
const maxExposure = Math.max(...controllers.map((c) => c.exposure));

function Cell({ text, pct, color }: { text: string; pct: number; color: string }) {
  return (
    <td>
      <span>{text}</span>
      <i style={{ width: pct + "%", background: color }} />
    </td>
  );
}

export default function Data() {
  return (
    <section id="data">
      <h2>The numbers</h2>
      <p className="lead">
        We ran the same heater workload through four ways of controlling the pump: constant speed,
        reactive, PID, and ThermalTwin&rsquo;s predictive controller. Here is what each one cost and
        what it bought.
      </p>

      <div className="rates">
        <article className="rate">
          <h3>Predictive vs. reactive</h3>
          <div className="big">5.1 s</div>
          <p className="unit">less time above the 20&nbsp;°C target for every extra 1 point of pump duty</p>
          <ul>
            <li>
              <b>Costs</b> +5.7 points of pump duty (65.2% vs 59.4%), or 9.7% more
            </li>
            <li>
              <b>Returns</b> 29.3 s less above target (60.8 s → 31.5 s), or 48% less
            </li>
            <li>Each extra 1% of pump duty cuts time above target by about 5%</li>
            <li>Heat exposure falls 64% (10.20 → 3.66 °C·s)</li>
          </ul>
        </article>

        <article className="rate">
          <h3>Predictive vs. PID</h3>
          <div className="big">11.2 s</div>
          <p className="unit">less time above the 20&nbsp;°C target, at no extra pump duty (65.2% vs 65.4%)</p>
          <ul>
            <li>
              <b>Costs</b> nothing: pump duty is 0.2 points lower
            </li>
            <li>
              <b>Returns</b> 26% less time above target (42.7 s → 31.5 s)
            </li>
            <li>Heat exposure falls 39.5% (6.05 → 3.66 °C·s)</li>
            <li>Peak temperature about 0.1 °C lower (20.19 vs 20.31 °C)</li>
          </ul>
        </article>
      </div>

      <div className="cmp-wrap">
        <table className="cmp">
          <thead>
            <tr>
              <th>Controller</th>
              <th>Peak temp (°C)</th>
              <th>Pump duty, full run</th>
              <th>Pump duty, heating only</th>
              <th>Time above 20&nbsp;°C</th>
              <th>Heat exposure above 20&nbsp;°C</th>
            </tr>
          </thead>
          <tbody>
            {controllers.map((c) => (
              <tr key={c.name} className={c.win ? "win" : undefined}>
                <th scope="row" style={{ color: c.color }}>
                  {c.name}
                </th>
                <td>
                  <span>{c.peak.toFixed(2)}</span>
                </td>
                <Cell text={c.pump.toFixed(2) + "%"} pct={c.pump} color={c.color} />
                <Cell text={c.heat.toFixed(2) + "%"} pct={c.heat} color={c.color} />
                <Cell text={c.above.toFixed(1) + " s"} pct={(c.above / maxAbove) * 100} color={c.color} />
                <Cell text={c.exposure.toFixed(2) + " °C·s"} pct={(c.exposure / maxExposure) * 100} color={c.color} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="note">
        Source: our controller comparison graphs. Unit rate = reduction in time above 20&nbsp;°C ÷ extra pump
        duty (percentage points, full run). Pump duty is commanded pump PWM, not measured energy or water.
        20&nbsp;°C is an illustrative target temperature; heat exposure is the area above it (°C·s).
      </p>
    </section>
  );
}
