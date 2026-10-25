const fs = require("fs");
const path = require("path");
const { listClientCatalog } = require("../src/challenges/catalog-loader");

const clientCatalog = listClientCatalog();
const indexPath = path.join(__dirname, "..", "src", "challenges", "catalog-index.json");
fs.writeFileSync(indexPath, JSON.stringify(clientCatalog, null, 2), "utf8");

const jsPath = path.join(__dirname, "..", "src", "js", "challenge-catalog.js");
const jsContent = `/*
 * Re-Sync Canonical Challenge Catalog (Client-Safe Projection)
 * Generated automatically. Contains zero hidden tests or private server keys.
 */
(function (global) {
  "use strict";

  global.ResyncCatalog = ${JSON.stringify(clientCatalog, null, 2)};
})(typeof window !== "undefined" ? window : global);
`;
fs.writeFileSync(jsPath, jsContent, "utf8");

console.log("Successfully updated client catalog with " + clientCatalog.length + " challenges.");
