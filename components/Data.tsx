const slots = [
  {
    title: "Chart: temperature over time",
    note: "Reactive control vs. ThermalTwin during a load spike.",
  },
  {
    title: "Stat: water saved",
    note: "Big number plus a one-line caption, such as “__% less coolant used.”",
  },
  {
    title: "Stat: energy saved",
    note: "Pump energy per test run, compared with a fixed-speed baseline.",
  },
];

export default function Data() {
  return (
    <section id="data">
      <h2>The numbers</h2>
      <p className="lede">Results from our scaled prototype will live here.</p>
      <div className="grid3">
        {slots.map((s) => (
          <div className="slot" key={s.title}>
            <div>
              <b>{s.title}</b>
              <small>{s.note}</small>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
