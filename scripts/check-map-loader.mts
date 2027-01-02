import {
  loadGoogleMaps,
  resetGoogleMapsLoaderForTests,
  type MapsJsLoaderHost,
} from "../lib/google-maps/maps-js-loader.ts";

type FakeScript = {
  src: string;
  async: boolean;
  onerror: (() => void) | null;
  nonce?: string;
};

function createFakeHost() {
  const scripts: FakeScript[] = [];
  const host: MapsJsLoaderHost = {
    google: {},
    document: {
      createElement() {
        return { src: "", async: false, onerror: null };
      },
      head: {
        append(script) {
          scripts.push(script);
        },
      },
      querySelector() {
        return null;
      },
    },
  };
  return { host, scripts };
}

function finishOfficialCallback(host: MapsJsLoaderHost) {
  const maps = host.google?.maps;
  if (!maps) {
    throw new Error("missing-maps");
  }
  maps.importLibrary = async (name: string) => ({ name, ready: true });
  maps.__ib__?.();
}

resetGoogleMapsLoaderForTests();
const slow = createFakeHost();
let slowResolved: boolean = false;
const firstLoad = loadGoogleMaps("browser-key-not-real-0001", slow.host);
const second = loadGoogleMaps("browser-key-not-real-0001", slow.host);
const first = firstLoad.then(() => {
  slowResolved = true;
});

await Promise.resolve();
const pendingBeforeCallback = slowResolved === false;
const waitedForCallback = slow.scripts.length === 1 && slow.scripts[0]?.src.includes("callback=google.maps.__ib__");
const ignoredScriptLoad =
  typeof slow.host.google?.maps?.importLibrary === "function" && slowResolved === false;

finishOfficialCallback(slow.host);
await Promise.all([first, second]);
const resolvedAfterCallback = slowResolved;

resetGoogleMapsLoaderForTests();
const shared = createFakeHost();
const sharedFirst = loadGoogleMaps("browser-key-not-real-0001", shared.host);
const sharedSecond = loadGoogleMaps("browser-key-not-real-0001", shared.host);
await Promise.resolve();
finishOfficialCallback(shared.host);
await Promise.all([sharedFirst, sharedSecond]);

const report = {
  sharedPromise: firstLoad === second && sharedFirst === sharedSecond,
  singleScript: slow.scripts.length === 1 && shared.scripts.length === 1,
  waitsForOfficialCallback: pendingBeforeCallback && waitedForCallback && ignoredScriptLoad,
  resolvesAfterCallback: resolvedAfterCallback,
  importLibraryReady: typeof slow.host.google?.maps?.importLibrary === "function",
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
