import "../src/config/env.js";
import { connectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import User from "../src/models/User.js";
import Skill from "../src/models/Skill.js";
import Event from "../src/models/Event.js";
import EventParticipant from "../src/models/EventParticipant.js";
import { calculateProfileCompleteness } from "../src/utils/profileCompleteness.js";

if (!env.SEED_DEMO_PASSWORD) {
  throw new Error("Set SEED_DEMO_PASSWORD (at least 12 characters) in server/.env before seeding demo accounts.");
}

await connectDatabase();

const skillCatalog = [
  ["JavaScript","Programming",["JS"]],["TypeScript","Programming",["TS"]],["Python","Programming",["Python 3"]],
  ["Java","Programming",[]],["C++","Programming",["CPP"]],["React","Frontend",["React.js"]],
  ["Vite","Frontend",[]],["HTML","Frontend",[]],["CSS","Frontend",[]],["Tailwind CSS","Frontend",["Tailwind"]],
  ["Node.js","Backend",["Node"]],["Express","Backend",["Express.js"]],["MongoDB","Database",["Mongo"]],
  ["PostgreSQL","Database",["Postgres"]],["SQL","Database",[]],["Redis","Database",[]],
  ["REST APIs","Backend",["REST"]],["GraphQL","Backend",[]],["Docker","DevOps",[]],
  ["Kubernetes","DevOps",["K8s"]],["AWS","Cloud",["Amazon Web Services"]],["Git","Tools",[]],
  ["GitHub Actions","DevOps",["Actions"]],["Figma","Design",[]],["UI/UX Design","Design",["Product Design"]],
  ["Flutter","Mobile",[]],["React Native","Mobile",[]],["TensorFlow","AI/ML",[]],
  ["PyTorch","AI/ML",[]],["Scikit-learn","AI/ML",["sklearn"]],["Pandas","Data",[]],
  ["NumPy","Data",[]],["Machine Learning","AI/ML",["ML"]],["Data Visualization","Data",[]]
];

const skillOps = skillCatalog.map(([name, category, aliases]) => ({
  updateOne: { filter: { name }, update: { $set: { name, category, aliases } }, upsert: true }
}));
await Skill.bulkWrite(skillOps);
const skills = await Skill.find({ name: { $in: skillCatalog.map(([name]) => name) } });
const skillByName = new Map(skills.map((skill) => [skill.name, skill._id]));

const passwordHash = await User.hashPassword(env.SEED_DEMO_PASSWORD);
const approvedOrganiser = await User.findOneAndUpdate(
  { email: "approved.organiser@teamup.demo" },
  { $set: { name: "Approved Organiser", username: "approved_organiser", passwordHash, role: "ORGANISER", organiserApproved: true, isBanned: false } },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);
await User.findOneAndUpdate(
  { email: "pending.organiser@teamup.demo" },
  { $set: { name: "Pending Organiser", username: "pending_organiser", passwordHash, role: "ORGANISER", organiserApproved: false, isBanned: false } },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);

const firstNames = ["Aarav","Aanya","Aditya","Aisha","Arjun","Diya","Kabir","Meera","Riya","Ishaan","Ananya","Dev","Saanvi","Vihaan","Ira","Reyansh","Myra","Kavya","Atharv","Nisha","Rahul","Priya","Aniket","Sneha","Siddharth","Tanvi","Yash","Simran","Karan","Ishita","Neha","Rohan","Shreya","Varun","Pooja","Manav","Avni","Gaurav","Tanya","Ritvik"];
const lastNames = ["Sharma","Verma","Gupta","Singh","Patel","Kumar","Jain","Mishra","Yadav","Mehta","Agarwal","Rao","Nair","Das","Joshi","Chauhan","Malhotra","Shah","Saxena","Kapoor"];
const builderRoles = ["FRONTEND","BACKEND","FULLSTACK","ML","DESIGN","MOBILE","DEVOPS","PITCH/PM"];
const colleges = ["GLA University","IIT Delhi","AKTU","Delhi University","Amity University","IIT Kanpur"];
const cities = ["Mathura","Delhi","Noida","Agra","Lucknow","Jaipur"];
const slots = ["WEEKDAY_EVE","WEEKEND_DAY","WEEKEND_EVE","WEEKDAY_MORNING"];
const interests = ["AI","EdTech","HealthTech","FinTech","ClimateTech","Open Source","Web3","Cybersecurity"];
const buildIdeas = ["an AI study assistant","a campus marketplace","a health tracking platform","a climate data dashboard","a developer productivity tool","an accessible learning app"];
const builders = [];

for (let i = 1; i <= 150; i += 1) {
  const number = String(i).padStart(3, "0");
  const role = builderRoles[(i - 1) % builderRoles.length];
  const secondRole = builderRoles[(i + 2) % builderRoles.length];
  const chosenSkills = [
    skillCatalog[(i * 3) % skillCatalog.length][0],
    skillCatalog[(i * 5 + 6) % skillCatalog.length][0],
    skillCatalog[(i * 7 + 11) % skillCatalog.length][0]
  ].filter((name, index, arr) => arr.indexOf(name) === index);
  const profile = {
    name: `${firstNames[(i - 1) % firstNames.length]} ${lastNames[Math.floor((i - 1) / firstNames.length) % lastNames.length]}`,
    email: `builder${number}@teamup.demo`,
    username: `builder${number}`,
    passwordHash,
    role: "BUILDER",
    headline: `${role.toLowerCase()} builder interested in collaborative hackathons`,
    skills: chosenSkills.map((name, index) => ({ skillId: skillByName.get(name), level: 2 + ((i + index) % 4) })),
    roles: i % 4 === 0 ? [role, secondRole] : [role],
    interests: [interests[i % interests.length], interests[(i + 3) % interests.length]],
    availability: [slots[i % slots.length], slots[(i + 1) % slots.length]],
    experienceLevel: 1 + (i % 4),
    college: colleges[i % colleges.length],
    city: cities[i % cities.length],
    links: { github: "", linkedin: "", portfolio: "" },
    whatToBuild: `I want to build ${buildIdeas[i % buildIdeas.length]}.`,
    isBanned: false,
    organiserApproved: false
  };
  profile.completeness = calculateProfileCompleteness(profile);
  const user = await User.findOneAndUpdate(
    { email: profile.email },
    { $set: profile },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  builders.push(user);
}

const now = Date.now();
const eventDefinitions = [
  { name: "TeamUp Innovation Hackathon 2027", offsetDays: 30, durationDays: 3, themes: ["AI","EdTech","HealthTech"] },
  { name: "Campus Buildathon 2027", offsetDays: 65, durationDays: 2, themes: ["FinTech","ClimateTech","Open Source"] }
];
const events = [];
for (const definition of eventDefinitions) {
  const startAt = new Date(now + definition.offsetDays * 86400000);
  const endAt = new Date(startAt.getTime() + definition.durationDays * 86400000);
  const teamDeadline = new Date(startAt.getTime() - 5 * 86400000);
  const event = await Event.findOneAndUpdate(
    { name: definition.name },
    { $set: {
      organiserId: approvedOrganiser._id,
      name: definition.name,
      description: "A collaborative hackathon for builders to form balanced teams and ship practical projects.",
      startAt, endAt, teamMin: 2, teamMax: 4, themes: definition.themes,
      teamDeadline, status: "PUBLISHED"
    } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  events.push(event);
}

for (let eventIndex = 0; eventIndex < events.length; eventIndex += 1) {
  const event = events[eventIndex];
  const participants = eventIndex === 0 ? builders : builders.slice(0, 90);
  const operations = participants.map((builder, index) => ({
    updateOne: {
      filter: { eventId: event._id, userId: builder._id },
      update: { $set: { membershipStatus: "ACTIVE", needs: [builderRoles[(index + 2) % builderRoles.length]] }, $setOnInsert: { joinedAt: new Date() } },
      upsert: true
    }
  }));
  await EventParticipant.bulkWrite(operations);
}

console.log(`Foundation seed complete: ${builders.length} builders, ${skills.length} skills, ${events.length} events.`);
console.log("Demo builder: builder001@teamup.demo");
console.log("Approved organiser: approved.organiser@teamup.demo");
console.log("Pending organiser: pending.organiser@teamup.demo");
console.log("All demo accounts use SEED_DEMO_PASSWORD from server/.env.");
process.exit(0);
