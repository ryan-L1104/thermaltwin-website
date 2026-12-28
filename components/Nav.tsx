import Image from "next/image";
import logoLight from "@/assets/logo-light.png";
import logoDark from "@/assets/logo-dark.png";

const links = [
  { href: "#problem", label: "Problem" },
  { href: "#solution", label: "Solution" },
  { href: "#demo", label: "Demo" },
  { href: "#data", label: "Data" },
  { href: "#process", label: "Process" },
  { href: "#team", label: "Team" },
];

export default function Nav() {
  return (
    <nav className="nav">
      <a className="logo" href="#home" aria-label="ThermalTwin home">
        <Image className="l-light" src={logoLight} alt="ThermalTwin" priority />
        <Image className="l-dark" src={logoDark} alt="" priority />
      </a>
      <div className="navlinks">
        {links.map((l) => (
          <a key={l.href} href={l.href}>
            {l.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
