import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.PORT ||= "5000";
process.env.CLIENT_URL ||= "http://localhost:5173";
process.env.MONGO_URI = process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017/teamup_test";
process.env.JWT_SECRET = "teamup_test_secret_please_replace_in_real_env_123";
process.env.BCRYPT_SALT_ROUNDS = "10";

const [{ default: app }, { default: mongoose }, { default: User }, { default: Event }, { default: EventParticipant }] =
  await Promise.all([
    import("../src/app.js"),
    import("mongoose"),
    import("../src/models/User.js"),
    import("../src/models/Event.js"),
    import("../src/models/EventParticipant.js")
  ]);

test("foundation API enforces authentication, profiles, events and organiser approval", async (t) => {
  await mongoose.connect(process.env.MONGO_URI);
  try {
    await Promise.all([User.init(), Event.init(), EventParticipant.init()]);
    await Promise.all([
      User.deleteMany({}),
      Event.deleteMany({}),
      EventParticipant.deleteMany({})
    ]);

    const builderCredentials = {
      name: "Builder One",
      username: "builder_one",
      email: "builder.one@test.local",
      password: "BuilderPass123!"
    };

    const registered = await request(app).post("/api/v1/auth/register").send(builderCredentials);
    assert.equal(registered.status, 201);
    assert.equal(registered.body.data.user.role, "BUILDER");
    assert.ok(registered.body.data.accessToken);
    const builderToken = registered.body.data.accessToken;
    const builder = await User.findById(registered.body.data.user._id).select("+tokenVersion");

    await t.test("duplicate registration returns 409", async () => {
      const response = await request(app).post("/api/v1/auth/register").send(builderCredentials);
      assert.equal(response.status, 409);
    });

    await t.test("incorrect password returns 401", async () => {
      const response = await request(app).post("/api/v1/auth/login").send({
        email: builderCredentials.email,
        password: "WrongPassword123!"
      });
      assert.equal(response.status, 401);
    });

    await t.test("expired JWT is rejected", async () => {
      const expiredToken = jwt.sign(
        { sub: builder._id.toString(), role: "BUILDER", tokenVersion: 0 },
        process.env.JWT_SECRET,
        { expiresIn: "-1s" }
      );
      const response = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${expiredToken}`);
      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, "INVALID_TOKEN");
    });

    await t.test("builder cannot access admin organiser approval", async () => {
      const response = await request(app)
        .patch(`/api/v1/admin/organisers/${new mongoose.Types.ObjectId()}/approval`)
        .set("Authorization", `Bearer ${builderToken}`)
        .send({ approved: true });
      assert.equal(response.status, 403);
    });

    const invalidProfile = await request(app)
      .put("/api/v1/profile/me")
      .set("Authorization", `Bearer ${builderToken}`)
      .send({ experienceLevel: 9 });
    assert.equal(invalidProfile.status, 400);

    await User.updateOne(
      { _id: builder._id },
      { $set: { links: {
        github: "https://github.com/builder_one",
        linkedin: "https://linkedin.com/in/builder-one",
        portfolio: "https://builder-one.example"
      } } }
    );
    const publicProfile = await request(app).get("/api/v1/profile/builder_one");
    assert.equal(publicProfile.status, 200);
    assert.equal(Object.hasOwn(publicProfile.body.data.profile, "links"), false);

    const invalidPhoto = await request(app)
      .post("/api/v1/profile/photo")
      .set("Authorization", `Bearer ${builderToken}`)
      .attach("photo", Buffer.from("not an image"), {
        filename: "profile.txt",
        contentType: "text/plain"
      });
    assert.equal(invalidPhoto.status, 400);

    const organiserPassword = "OrganiserPass123!";
    const organiser = await User.create({
      name: "Pending Organiser",
      username: "pending_organiser",
      email: "pending.organiser@test.local",
      passwordHash: await User.hashPassword(organiserPassword),
      role: "ORGANISER",
      organiserApproved: false
    });

    await t.test("unapproved organiser cannot log in", async () => {
      const response = await request(app).post("/api/v1/auth/login").send({
        email: organiser.email,
        password: organiserPassword
      });
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, "ORGANISER_PENDING");
    });

    const admin = await User.create({
      name: "Test Admin",
      username: "test_admin",
      email: "admin@test.local",
      passwordHash: await User.hashPassword("AdminPass123!"),
      role: "ADMIN",
      organiserApproved: true
    });
    const adminToken = jwt.sign(
      { sub: admin._id.toString(), role: "ADMIN", tokenVersion: 0 },
      process.env.JWT_SECRET,
      { expiresIn: "5m" }
    );

    const approval = await request(app)
      .patch(`/api/v1/admin/organisers/${organiser._id}/approval`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ approved: true });
    assert.equal(approval.status, 200);
    assert.equal(approval.body.data.organiser.organiserApproved, true);

    const approvedLogin = await request(app).post("/api/v1/auth/login").send({
      email: organiser.email,
      password: organiserPassword
    });
    assert.equal(approvedLogin.status, 200);

    const startAt = new Date(Date.now() + 7 * 86400000);
    const endAt = new Date(startAt.getTime() + 2 * 86400000);
    const event = await Event.create({
      organiserId: organiser._id,
      name: "Integration Test Hackathon",
      startAt,
      endAt,
      teamDeadline: new Date(startAt.getTime() - 86400000),
      teamMin: 2,
      teamMax: 4,
      themes: ["AI"],
      status: "PUBLISHED"
    });
    const organiserToken = approvedLogin.body.data.accessToken;

    await t.test("event owner can update their event", async () => {
      const response = await request(app)
        .patch(`/api/v1/events/${event._id}`)
        .set("Authorization", `Bearer ${organiserToken}`)
        .send({ description: "Updated by the owner" });
      assert.equal(response.status, 200);
      assert.equal(response.body.data.event.description, "Updated by the owner");
    });

    await t.test("another account cannot update an organiser's event", async () => {
      const response = await request(app)
        .patch(`/api/v1/events/${event._id}`)
        .set("Authorization", `Bearer ${builderToken}`)
        .send({ description: "Not allowed" });
      assert.equal(response.status, 403);
    });

    const joined = await request(app)
      .post(`/api/v1/events/${event._id}/join`)
      .set("Authorization", `Bearer ${builderToken}`);
    assert.equal(joined.status, 201);

    await t.test("duplicate active event registration returns 409", async () => {
      const response = await request(app)
        .post(`/api/v1/events/${event._id}/join`)
        .set("Authorization", `Bearer ${builderToken}`);
      assert.equal(response.status, 409);
      assert.equal(response.body.error.code, "ALREADY_REGISTERED");
    });

    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${builderToken}`);
    assert.equal(logout.status, 200);

    const revokedSession = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${builderToken}`);
    assert.equal(revokedSession.status, 401);
    assert.equal(revokedSession.body.error.code, "SESSION_REVOKED");
  } finally {
    await mongoose.disconnect();
  }
});
