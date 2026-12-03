import { DeckImpression } from './DeckImpression.js';
import { Match } from './Match.js';
import { Swipe } from './Swipe.js';
import { SwipeQuota } from './SwipeQuota.js';

export async function ensureMatchingIndexes() {
  await Promise.all([
    Swipe.init(),
    Match.init(),
    SwipeQuota.init(),
    DeckImpression.init(),
  ]);
}
