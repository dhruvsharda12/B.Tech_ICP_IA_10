import mongoose from 'mongoose';

const { ObjectId } = mongoose.Types;
const accountFields = { _id: 1, isBanned: 1, role: 1, organiserApproved: 1, isApproved: 1, tokenVersion: 1 };
export const openUserMatch = { status: { $in: ['ACTIVE', null] }, targetType: { $in: ['USER', null] } };
const matchFields = { _id: 1, users: 1 };
const toMatch = (row) => ({ id: String(row._id), participants: row.users?.map(String) ?? [] });

export function createTeamupDirectory(connection) {
  const accounts = connection.collection('users');
  const matches = connection.collection('matches');

  async function findAccount(id, session) {
    return accounts.findOne({ _id: new ObjectId(id) }, { projection: accountFields, session });
  }

  async function findMatch(id, session) {
    const row = await matches.findOne({ ...openUserMatch, _id: new ObjectId(id) },
      { projection: matchFields, session });
    return row && toMatch(row);
  }

  async function listMatches(userId, { before, limit }) {
    const filter = { ...openUserMatch, users: new ObjectId(userId) };
    if (before) filter._id = { $lt: new ObjectId(before) };
    const rows = await matches.find(filter, { projection: matchFields })
      .sort({ _id: -1 }).limit(limit).toArray();
    return rows.map(toMatch);
  }

  async function findPairMatches(first, second) {
    const rows = await matches.find({
      targetType: openUserMatch.targetType, users: { $all: [new ObjectId(first), new ObjectId(second)] },
    }, { projection: { _id: 1 } }).toArray();
    return rows.map((row) => String(row._id));
  }

  async function peek(id) {
    const user = await accounts.findOne({ _id: new ObjectId(id) },
      { projection: { name: 1, displayName: 1, headline: 1, roles: 1 } });
    return {
      id,
      displayName: user?.displayName || user?.name || 'Teammate',
      headline: user?.headline || '',
      roles: Array.isArray(user?.roles) ? user.roles.filter((role) => typeof role === 'string') : [],
    };
  }

  return { findAccount, findMatch, listMatches, findPairMatches, peek };
}
