import "../src/config/env.js";
import { connectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import User from "../src/models/User.js";

if (!env.ADMIN_PASSWORD) {
  throw new Error("Set ADMIN_PASSWORD (at least 12 characters) in server/.env before seeding the admin.");
}

await connectDatabase();
const passwordHash = await User.hashPassword(env.ADMIN_PASSWORD);
const admin = await User.findOneAndUpdate(
  { email: env.ADMIN_EMAIL.toLowerCase() },
  {
    $set: {
      name: env.ADMIN_NAME,
      email: env.ADMIN_EMAIL.toLowerCase(),
      username: "teamup_admin",
      passwordHash,
      role: "ADMIN",
      organiserApproved: true,
      isBanned: false
    }
  },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);
console.log(`Admin account ready: ${admin.email}`);
process.exit(0);
