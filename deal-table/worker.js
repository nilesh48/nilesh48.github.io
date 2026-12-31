// Runs the tested Python engine off the main thread. Pyodide 0.27.8 is CPython 3.12,
// the same version the tests use.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.8/full/";
let engine = null;

async function load(files) {
  importScripts(PYODIDE + "pyodide.js");
  const python = await loadPyodide({ indexURL: PYODIDE });
  python.FS.mkdirTree("/engine/dealtable");
  await Promise.all(files.map(async (name) => {
    const response = await fetch("engine/dealtable/" + name);
    if (!response.ok) throw new Error("Could not load " + name);
    python.FS.writeFile("/engine/dealtable/" + name, await response.text());
  }));
  python.runPython("import sys; sys.path.insert(0, '/engine'); from dealtable.report import run_json");
  return python.globals.get("run_json");
}

self.onmessage = async ({ data }) => {
  if (data.type === "start") {
    engine = load(data.files);
    try {
      await engine;
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "failed", message: String(error) });
    }
    return;
  }
  try {
    const run = await engine;
    const text = run(JSON.stringify({ inputs: data.inputs, price: data.price }));
    self.postMessage({ type: "result", id: data.id, result: JSON.parse(text) });
  } catch (error) {
    self.postMessage({ type: "error", id: data.id, message: String(error) });
  }
};
