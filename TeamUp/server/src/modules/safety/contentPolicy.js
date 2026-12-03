import { ApiError } from '../../shared/errors/ApiError.js';

const profanity = /(?<![\p{L}\p{N}])(?:fuck(?:er|ing|ed|s)?|shit(?:ty)?|bitch(?:es)?|asshole(?:s)?)(?![\p{L}\p{N}])/giu;
const shortener = /\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|cutt\.ly|rb\.gy|rebrand\.ly)\b/iu;
const externalLink = /(?:\b(?:https?|ftp):\/\/|\bwww\.|\b[\p{L}\p{N}](?:[\p{L}\p{N}-]*\.)+(?:com|net|org|io|app|dev|xyz|info|link|me|gg|in|co|zip|click)\b)/iu;

export function filterLanguage(text) {
  return text.normalize('NFKC').replace(profanity, (word) => '*'.repeat(word.length));
}

export function enforceMessagePolicy(text, firstMessage) {
  const normalized = text.normalize('NFKC').replace(/[\p{Cf}]/gu, '');
  if (shortener.test(normalized) || (firstMessage && externalLink.test(normalized))) {
    throw new ApiError(400, 'UNSAFE_LINK', 'Links are restricted in this message');
  }
  return filterLanguage(normalized);
}
