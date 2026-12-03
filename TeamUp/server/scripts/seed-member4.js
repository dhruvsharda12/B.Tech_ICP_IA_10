import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { connectMongo } from '../src/config/mongodb.js';
import { openUserMatch } from '../src/modules/chat/teamupDirectory.js';

const { ObjectId } = mongoose.Types;
const fixtureId = (key) => new ObjectId(createHash('sha256').update(key).digest('hex').slice(0, 24));
const messages = [
  'Hi! What are you thinking of building?',
  'I can help put together a prototype. Let’s compare ideas.',
  'Sounds good. I’ll sketch the first version.',
];

async function seed(connection, { Message, Report }) {
  const matches = await connection.collection('matches').find({
    ...openUserMatch, users: { $size: 2 },
  }, { projection: { _id: 1, users: 1 } }).sort({ _id: 1 }).limit(20).toArray();
  if (matches.length !== 20 || matches.some(({ users }) =>
    users.some((person) => !(person instanceof ObjectId)) || users[0].equals(users[1]))) {
    throw new Error('Seed the shared demo database with at least 20 valid matches before running this script');
  }
  await connection.transaction(async (session) => {
    for (const match of matches) {
      for (const [index, text] of messages.entries()) {
        const from = match.users[index % 2];
        const clientId = 'member4-demo-' + index;
        await Message.updateOne({ matchId: match._id, from, clientId }, {
          $setOnInsert: {
            text, readBy: index < 2 ? match.users : [from], createdAt: new Date(Date.now() - (3 - index) * 60_000),
          },
        }, { upsert: true, session });
      }
    }
    for (const [index, reason] of ['SPAM', 'HARASSMENT', 'INAPPROPRIATE_CONTENT'].entries()) {
      const [reporterId, reportedId] = matches[index].users;
      await Report.updateOne({ _id: fixtureId('member4:report:' + reason) }, {
        $setOnInsert: { reporterId, reportedId, reason, details: 'Demo fixture', status: 'OPEN' },
      }, { upsert: true, session });
    }
  });
}

const uri = process.env.MEMBER4_SEED_MONGODB_URI;
if (!uri || process.env.NODE_ENV === 'production') {
  console.error('Set MEMBER4_SEED_MONGODB_URI to the shared local demo database');
  process.exitCode = 1;
} else {
  let database;
  try {
    database = await connectMongo(uri);
    await seed(database.connection, database.models);
    console.log('Seeded chats for 20 matches and 3 sample reports');
  } catch (error) {
    console.error(error.message.startsWith('Seed the shared') ? error.message : 'Member 4 seed failed: ' + error.name);
    process.exitCode = 1;
  } finally {
    await database?.connection.close();
  }
}
