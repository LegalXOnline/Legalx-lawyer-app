/**
 * Everything static lives in app.json. This adds the one thing that cannot be
 * committed: Firebase's google-services.json, which Android push needs.
 *
 * On EAS it is a secret file variable called GOOGLE_SERVICES_JSON; on this
 * computer it is a git-ignored file in this folder. Without either the app still
 * builds and runs, only without push. See docs/PUSH_SETUP.md.
 */
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const file = [process.env.GOOGLE_SERVICES_JSON, path.resolve('google-services.json')].find(
    (candidate) => candidate && fs.existsSync(candidate),
  );
  if (!file) return config;
  return { ...config, android: { ...config.android, googleServicesFile: file } };
};
