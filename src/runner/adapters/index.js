/**
 * Language Adapter Registry
 */

const PythonAdapter = require("./python-adapter");
const JavaScriptAdapter = require("./javascript-adapter");
const JavaAdapter = require("./java-adapter");
const CSharpAdapter = require("./csharp-adapter");
const CAdapter = require("./c-adapter");
const CppAdapter = require("./cpp-adapter");

const adapters = {
  python: new PythonAdapter(),
  javascript: new JavaScriptAdapter(),
  java: new JavaAdapter(),
  csharp: new CSharpAdapter(),
  c: new CAdapter(),
  cpp: new CppAdapter(),
};

function getAdapter(languageId) {
  const normalized = String(languageId || "").toLowerCase().trim();
  if (normalized === "js" || normalized === "node") return adapters.javascript;
  if (normalized === "py") return adapters.python;
  if (normalized === "c++") return adapters.cpp;
  if (normalized === "cs") return adapters.csharp;
  return adapters[normalized] || null;
}

module.exports = {
  adapters,
  getAdapter,
};
