const steps = [
  {
    label: "1. Sense",
    title: "Watch every server block",
    text: "Sensors feed live temperature, workload and coolant-flow data.",
  },
  {
    label: "2. Predict",
    title: "Forecast the next spike",
    text: "A self-calibrating model estimates the cooling each rack needs next.",
  },
  {
    label: "3. Adjust",
    title: "Send coolant where it counts",
    text: "Flow changes rack by rack, before overheating can start.",
  },
];

export default function Solution() {
  return (
    <section id="solution">
      <h2>An AI cooling controller that thinks ahead.</h2>
      <div className="grid3">
        {steps.map((s) => (
          <div className="step" key={s.label}>
            <span>{s.label}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </div>
      <div className="twin">
        <h3>A digital twin tests every change first.</h3>
        <p>
          A virtual copy of the cooling loop tries each strategy before it
          touches real hardware. Operators can start in advisory mode and
          approve settings before moving to full automatic control.
        </p>
      </div>
    </section>
  );
}
