import mongoose from "mongoose";

const connectedState = 1;
const serverSelectionTimeoutMs = 10_000;

type CachedConnection = {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const globalForMongoose = globalThis as typeof globalThis & {
  mongooseCache?: CachedConnection;
};

function connectionCache() {
  const existing = globalForMongoose.mongooseCache;
  if (existing) {
    return existing;
  }

  const created: CachedConnection = { connection: null, promise: null };
  globalForMongoose.mongooseCache = created;
  return created;
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("החיבור למסד הנתונים זמין רק בצד השרת.");
  }
}

function readConnectionUri() {
  const value = process.env.MONGODB_URI;
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("חסרה הגדרת החיבור למסד הנתונים.");
  }

  return connectionUriForDriver(value.trim());
}

const reservedUserInfoCharacters = /[:/?#[\]@]/g;

function encodeUserInfo(value: string) {
  return value.replace(reservedUserInfoCharacters, (character) => {
    return `%${character.charCodeAt(0).toString(16).toUpperCase()}`;
  });
}

function connectionUriForDriver(uri: string) {
  const separator = "://";
  const separatorIndex = uri.indexOf(separator);
  if (separatorIndex === -1) {
    throw connectionFailed();
  }

  const protocol = uri.slice(0, separatorIndex + separator.length).toLowerCase();
  if (protocol !== "mongodb://" && protocol !== "mongodb+srv://") {
    throw connectionFailed();
  }

  const remainder = uri.slice(separatorIndex + separator.length);
  const hostIndex = remainder.lastIndexOf("@");
  if (hostIndex === -1) {
    return `${protocol}${remainder}`;
  }

  const userInfo = remainder.slice(0, hostIndex);
  const hostAndOptions = remainder.slice(hostIndex + 1);
  const passwordIndex = userInfo.indexOf(":");
  if (passwordIndex === -1) {
    return `${protocol}${encodeUserInfo(userInfo)}@${hostAndOptions}`;
  }

  const username = userInfo.slice(0, passwordIndex);
  const password = userInfo.slice(passwordIndex + 1);
  return `${protocol}${encodeUserInfo(username)}:${encodeUserInfo(password)}@${hostAndOptions}`;
}

function connectionFailed() {
  return new Error("החיבור למסד הנתונים נכשל.");
}

function isConnected(connection: typeof mongoose | null): connection is typeof mongoose {
  return connection?.connection.readyState === connectedState;
}

export async function connectDB(): Promise<typeof mongoose> {
  assertServerOnly();
  const cache = connectionCache();

  if (isConnected(cache.connection)) {
    return cache.connection;
  }

  if (!cache.promise) {
    const uri = readConnectionUri();
    cache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        serverSelectionTimeoutMS: serverSelectionTimeoutMs,
      })
      .then((connected) => {
        cache.connection = connected;
        return connected;
      })
      .catch(() => {
        cache.promise = null;
        cache.connection = null;
        throw connectionFailed();
      });
  }

  const pending = cache.promise;
  const connected = await pending;

  if (isConnected(connected)) {
    return connected;
  }

  if (cache.promise === pending) {
    cache.promise = null;
    cache.connection = null;
  }

  throw connectionFailed();
}
