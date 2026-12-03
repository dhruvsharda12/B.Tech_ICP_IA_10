import { env } from "./config/env.js";
import { connectDatabase } from "./config/db.js";
import app from "./app.js";

await connectDatabase();
app.listen(env.PORT, () => console.log(`TeamUp API listening on port ${env.PORT}`));
