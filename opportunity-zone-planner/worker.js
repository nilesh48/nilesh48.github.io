// Runs the tested Python engine in the browser, off the main thread.
// Pyodide 0.27.8 is CPython 3.12, the same version the tests use.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.8/full/";

let ready = null;

async function start(files) {
  importScripts(PYODIDE + "pyodide.js");
  const py = await loadPyodide({ indexURL: PYODIDE });
  py.FS.mkdirTree("/engine/ozplanner");
  await Promise.all(files.map(async (name) => {
    const response = await fetch("engine/ozplanner/" + name);
    if (!response.ok) throw new Error("Could not load " + name);
    py.FS.writeFile("/engine/ozplanner/" + name, await response.text());
  }));
  py.runPython("import sys; sys.path.insert(0, '/engine'); from ozplanner.report import run_json");
  return py.globals.get("run_json");
}

self.onmessage = async (event) => {
  const { type, id, raw, files } = event.data;
  if (type === "start") {
    ready = start(files);
    try {
      await ready;
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "failed", message: String(error) });
    }
    return;
  }
  try {
    const run = await ready;
    self.postMessage({ type: "result", id, result: JSON.parse(run(JSON.stringify(raw))) });
  } catch (error) {
    self.postMessage({ type: "error", id, message: String(error) });
  }
};
