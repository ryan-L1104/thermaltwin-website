import ModelViewer from "./ModelViewer";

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

const rig = [
  {
    title: "Clamp",
    text: "Cooling blocks are clamped onto the temperature sensors and the chips.",
  },
  {
    title: "Heat",
    text: "The chips heat up, standing in for a busy AI server.",
  },
  {
    title: "Circulate",
    text: "Water sits in a reservoir and is pushed around the loop by a pump. A radiator cools it back down.",
  },
  {
    title: "Repeat",
    text: "The cycle keeps going for as long as the heaters are driven by the circuit.",
  },
  {
    title: "Redistribute",
    text: "When the heaters start to differ in temperature and cooling need, the pump and our system use the triple converters to send water to the heaters that need it most.",
  },
];

export default function Process() {
  return (
    <section id="process">
      <h2>How we built it</h2>
      <p className="lead">
        ThermalTwin is a software, so our process mainly consisted of creating a
        system to test its effectiveness. We started by designing a clamp
        mechanic, intended to lock the water circulation components and the
        heating devices together along with a temperature sensor that would give
        us the ideal configuration to simulate and take data to demonstrate the
        effectiveness of ThermalTwin.
      </p>

      <h3 className="hd center">How the test rig works</h3>
      <ol className="rig">
        {rig.map((r, i) => (
          <li key={r.title}>
            <span className="n">{String(i + 1).padStart(2, "0")}</span>
            <h4>{r.title}</h4>
            <p>{r.text}</p>
          </li>
        ))}
      </ol>

      <ModelViewer />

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
    </section>
  );
}
