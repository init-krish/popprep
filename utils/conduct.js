// How the candidate behaved, separate from how much they know.
const BEHAVIOURS = ['ok', 'weak', 'skip', 'confused', 'off_topic', 'dismissive', 'abusive', 'distress'];
const MOODS = ['pleased', 'neutral', 'annoyed', 'angry', 'puzzled'];
const MAX_ABUSE = 3;

// A floor under the AI's judgement: unmistakable abuse (English and Hinglish) always counts.
const ABUSE = /\b(f+u+c+k\w*|f\*+k\w*|motherf\w+|mf(?:er)?|bitch\w*|a+ss+hole\w*|bastard\w*|dick ?head|cunt\w*|stfu|shut ?up|chut(?:iya|iye|ia)\w*|madarch\w+|behench\w+|bhench\w+|bhosd\w+|gaa?ndu\w*|harami\w*|kamin(?:a|e|i))\b/i;
const isAbusive = text => ABUSE.test(String(text || ''));

module.exports = { BEHAVIOURS, MOODS, MAX_ABUSE, isAbusive };
