// The Shizue app's server: the background reads the app's brain from it, and the connect page waits
// on it.
export const BRAIN_SERVER = (import.meta.env.WXT_BRAIN_SERVER || 'https://api.shizue.ai').replace(
  /\/+$/,
  ''
);
