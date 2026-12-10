/* Runtime smoke test for V39 local tenant isolation. Run: node tests-v39-local-first.js */
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

class FakeStorage {
  constructor() { this.data = new Map(); }
  getItem(key) { return this.data.has(String(key)) ? this.data.get(String(key)) : null; }
  setItem(key, value) { this.data.set(String(key), String(value)); }
  removeItem(key) { this.data.delete(String(key)); }
  clear() { this.data.clear(); }
  key(index) { return Array.from(this.data.keys())[index] || null; }
}
Object.defineProperty(FakeStorage.prototype, "length", {
  configurable: true, get() { return this.data.size; }
});

async function run() {
  const localStorage = new FakeStorage();
  const sessionStorage = new FakeStorage();
  const appended = [];
  const listeners = {};
  const document = {
    body: { appendChild(script) { appended.push(script.src); if (script.onload) script.onload(); } },
    createElement() { return {}; },
    documentElement: { setAttribute() {} },
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const window = { localStorage, sessionStorage, CORNER69_TENANT_CONFIG: {} };
  const context = {
    window, document, localStorage, sessionStorage, Storage: FakeStorage,
    URL, URLSearchParams, Promise,
    location: {
      hostname: "localhost", pathname: "/index.html",
      href: "http://localhost/index.html?mode=local&boutique=essai-1",
      search: "?mode=local&boutique=essai-1"
    },
    console
  };
  vm.runInNewContext(fs.readFileSync(require("path").resolve(__dirname, "../docs/tenant-loader.js"), "utf8"), context);
  await new Promise(resolve => setImmediate(resolve));

  assert.strictEqual(window.CORNER69_TENANT.localDemo, true);
  assert.strictEqual(window.CORNER69_TENANT.slug, "essai-1");
  assert.strictEqual(appended.length > 0, true);

  localStorage.setItem("commande.test", "ok");
  assert.strictEqual(localStorage.getItem("commande.test"), "ok");
  assert.strictEqual(localStorage.length, 1);
  assert.strictEqual(localStorage.key(0), "commande.test");
  assert.strictEqual(localStorage.data.has("corner69.local.essai-1.commande.test"), true);

  localStorage.data.set("unrelated.key", "keep");
  localStorage.clear();
  assert.strictEqual(localStorage.getItem("commande.test"), null);
  assert.strictEqual(localStorage.data.get("unrelated.key"), "keep");
  assert.strictEqual(typeof listeners.click, "function");
  const anchor = {
    href: "gestion.html",
    getAttribute(name) { return name === "href" ? this.href : null; }
  };
  listeners.click({ target: { closest() { return anchor; } } });
  assert.ok(anchor.href.indexOf("mode=local") >= 0);
  assert.ok(anchor.href.indexOf("boutique=essai-1") >= 0);

  console.log("PASS — démarrage local sans fetch");
  console.log("PASS — tenant de démonstration local identifié");
  console.log("PASS — stockage préfixé par boutique, length/key/clear isolés");
  console.log("PASS — navigation entre espaces conserve le slug de boutique");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
