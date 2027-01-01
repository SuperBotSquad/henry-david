import pkg from "../../package.json";

/** Single source of truth for the app version: the "version" field in package.json (bump it there + CHANGELOG.md). */
export const APP_VERSION: string = pkg.version;
