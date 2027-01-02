export type MapsJsLibraryName = "maps" | "marker" | "core";

type MapsNamespace = {
  importLibrary?: (name: string, ...args: unknown[]) => Promise<unknown>;
  __ib__?: () => void;
};

type MapsScript = {
  src: string;
  async: boolean;
  onerror: (() => void) | null;
  nonce?: string;
};

export type MapsJsLoaderHost = {
  google?: {
    maps?: MapsNamespace;
  };
  document: {
    createElement: (tag: "script") => MapsScript;
    head: {
      append: (script: MapsScript) => void;
    };
    querySelector: (selector: string) => { nonce?: string } | null;
  };
};

let sharedLoader: Promise<void> | null = null;

export function loadGoogleMaps(apiKey: string, host?: MapsJsLoaderHost) {
  if (!sharedLoader) {
    sharedLoader = startGoogleMapsLoad(apiKey, host ?? readBrowserHost()).catch((error: unknown) => {
      sharedLoader = null;
      throw error;
    });
  }
  return sharedLoader;
}

export function resetGoogleMapsLoaderForTests() {
  sharedLoader = null;
}

async function startGoogleMapsLoad(apiKey: string, host: MapsJsLoaderHost) {
  installGoogleMapsBootstrap(apiKey, host);
  const importLibrary = host.google?.maps?.importLibrary;
  if (typeof importLibrary !== "function") {
    throw new Error("maps-import-library-missing");
  }
  await importLibrary("maps");
}

function installGoogleMapsBootstrap(apiKey: string, host: MapsJsLoaderHost) {
  const googleNamespace = host.google ?? {};
  host.google = googleNamespace;
  const maps = googleNamespace.maps ?? {};
  googleNamespace.maps = maps;

  if (typeof maps.importLibrary === "function") {
    return;
  }

  const requestedLibraries = new Set<string>();
  let scriptPromise: Promise<void> | null = null;

  const bootstrapImportLibrary = (name: string, ...args: unknown[]) => {
    requestedLibraries.add(name);
    return loadMapsScript().then(() => {
      const readyImport = maps.importLibrary;
      if (typeof readyImport !== "function" || readyImport === bootstrapImportLibrary) {
        throw new Error("maps-import-library-missing");
      }
      return readyImport(name, ...args);
    });
  };
  maps.importLibrary = bootstrapImportLibrary;

  function loadMapsScript() {
    if (scriptPromise) {
      return scriptPromise;
    }

    scriptPromise = new Promise<void>((resolve, reject) => {
      const params = new URLSearchParams();
      params.set("key", apiKey);
      params.set("v", "weekly");
      params.set("libraries", [...requestedLibraries].join(","));
      params.set("callback", `google.maps.__ib__`);

      const script = host.document.createElement("script");
      maps.__ib__ = resolve;
      script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
      script.async = true;
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("maps-load-failed"));
      };
      const nonce = host.document.querySelector("script[nonce]")?.nonce;
      if (nonce) {
        script.nonce = nonce;
      }
      host.document.head.append(script);
    });

    return scriptPromise;
  }
}

function readBrowserHost(): MapsJsLoaderHost {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("maps-load-failed");
  }

  return {
    get google() {
      return window.google as MapsJsLoaderHost["google"];
    },
    set google(value) {
      window.google = value as typeof window.google;
    },
    document: {
      createElement(tag) {
        return document.createElement(tag) as unknown as MapsScript;
      },
      head: {
        append(script) {
          document.head.appendChild(script as unknown as HTMLScriptElement);
        },
      },
      querySelector(selector) {
        const element = document.querySelector(selector);
        if (!(element instanceof HTMLScriptElement)) {
          return null;
        }
        return { nonce: element.nonce };
      },
    },
  };
}
