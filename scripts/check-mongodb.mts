import mongoose from "mongoose";
import { connectDB } from "../lib/db/mongodb.ts";

const mode = process.argv[2] ?? "live";

function safeMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "unknown";
  const leaked = /mongodb(\+srv)?:\/\//i.test(message) || message.includes("@");
  return { message, leaked };
}

if (mode === "missing") {
  delete process.env.MONGODB_URI;
  try {
    await connectDB();
    console.log(JSON.stringify({ ok: false, reason: "unexpected-success" }));
  } catch (error: unknown) {
    console.log(JSON.stringify({ ok: true, ...safeMessage(error) }));
  }
  process.exit(0);
}

if (mode === "invalid") {
  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
  try {
    await connectDB();
    console.log(JSON.stringify({ ok: false, reason: "unexpected-success" }));
  } catch (error: unknown) {
    console.log(JSON.stringify({ ok: true, ...safeMessage(error) }));
  }
  process.exit(0);
}

const first = await connectDB();
const second = await connectDB();
const openConnections = mongoose.connections.filter((item) => item.readyState === 1).length;

console.log(
  JSON.stringify({
    ready: first.connection.readyState,
    reused: first === second,
    openConnections,
  }),
);

await mongoose.disconnect();
