import Image from "next/image";
import type { StaticImageData } from "next/image";
import thenPhoto from "@/assets/team-then.jpg";
import nowPhoto from "@/assets/team-now.jpg";
import derek from "@/assets/derek-2.jpg";
import lucas from "@/assets/lucas-2.jpg";
import ryan from "@/assets/ryan-2.jpg";

type Member = {
  name: string;
  role: string;
  bio: string;
  photo: StaticImageData;
};

const team: Member[] = [
  {
    name: "Derek Liu",
    role: "Design, hardware, software",
    bio: "[Bio placeholder: add two or three sentences about Derek's role and experience.]",
    photo: derek,
  },
  {
    name: "Lucas Huang",
    role: "Business, filmmaker, hardware",
    bio: "[Bio placeholder: add two or three sentences about Lucas's role and experience.]",
    photo: lucas,
  },
  {
    name: "Ryan Lam",
    role: "Manufacturing, CAD, hardware",
    bio: "[Bio placeholder: add two or three sentences about Ryan's role and experience.]",
    photo: ryan,
  },
];

export default function Team() {
  return (
    <section id="team">
      <h2>Team</h2>
      <div className="thennow">
        <figure>
          <Image
            src={thenPhoto}
            alt="The three of us as kids, then"
            fill
            sizes="(max-width: 640px) 100vw, 50vw"
          />
          <figcaption>Then</figcaption>
        </figure>
        <figure>
          <Image
            src={nowPhoto}
            alt="The three of us today, now"
            fill
            sizes="(max-width: 640px) 100vw, 50vw"
          />
          <figcaption>Now</figcaption>
        </figure>
      </div>
      <div className="team">
        {team.map((m) => (
          <div className="person" key={m.name}>
            <div className="faces">
              <Image
                className="avatar"
                src={m.photo}
                alt={m.name}
                sizes="128px"
              />
            </div>
            <h3>{m.name}</h3>
            <em>{m.role}</em>
            <p>{m.bio}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
