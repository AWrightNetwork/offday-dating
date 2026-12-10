// Lets the app import the web app's shared, framework-free logic in ../lib (schedule parsing, city runs,
// overlap wording, plan rules) instead of copying it.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '..', 'lib')];
module.exports = config;
