import mongoose from "mongoose";
import { createSession, deleteSessionById, readSessionByToken } from "../lib/db/sessions.ts";
import {
  deleteTripById,
  getTripById,
  getTripForUser,
  listTripsByUserId,
  saveTrip,
  type NewTrip,
} from "../lib/db/trips.ts";
import { createUser, deleteUserById } from "../lib/db/users.ts";
import { connectDB } from "../lib/db/mongodb.ts";
import { Trip } from "../lib/models/Trip.ts";
import { Session } from "../lib/models/Session.ts";
import { User } from "../lib/models/User.ts";

const tripIds: string[] = [];
const sessionIds: string[] = [];
const userIds: string[] = [];
const password = `Own-${crypto.randomUUID()}-pass`;
const sharedBudget = 100000 + Math.floor(Math.random() * 800000);

function rememberTrip(id: string) {
  if (!tripIds.includes(id)) {
    tripIds.push(id);
  }
}

function trip(budget: number, destination = "אתונה"): NewTrip {
  return {
    destination,
    origin: "תל אביב",
    originCityCode: "TLV",
    destinationCityCode: "ATH",
    departureDate: new Date(2026, 11, 20),
    returnDate: new Date(2026, 11, 24),
    travelers: 2,
    budget,
  };
}

function redact(value: unknown) {
  return String(value)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, "[uri]")
    .replace(/[^\s:]+:[^@\s]+@/g, "[user]@");
}

try {
  await connectDB();
  const emailA = `owner-a-${crypto.randomUUID()}@example.com`;
  const emailB = `owner-b-${crypto.randomUUID()}@example.com`;
  const userA = await createUser({ username: "משתמש א", email: emailA, password });
  const userB = await createUser({ username: "משתמש ב", email: emailB, password });
  if (!userA.ok || !userB.ok) {
    throw new Error("יצירת משתמשי הבדיקה נכשלה.");
  }
  userIds.push(userA.id, userB.id);

  const sessionA = await createSession(userA.id);
  const sessionB = await createSession(userB.id);
  sessionIds.push(sessionA.id, sessionB.id);
  const viewerA = await readSessionByToken(sessionA.token);
  const viewerB = await readSessionByToken(sessionB.token);
  if (!viewerA || !viewerB || viewerA.userId !== userA.id || viewerB.userId !== userB.id) {
    throw new Error("מזהה המשתמש לא הגיע מהסשן.");
  }

  const payload = trip(sharedBudget);
  const [firstSave, secondSave] = await Promise.all([
    saveTrip(payload, `user:${viewerA.userId}`, viewerA.userId),
    saveTrip(payload, `user:${viewerA.userId}`, viewerA.userId),
  ]);
  const repeated = await saveTrip(payload, `user:${viewerA.userId}`, viewerA.userId);
  for (const result of [firstSave, secondSave, repeated]) {
    if (result.ok) {
      rememberTrip(result.id);
    }
  }
  if (!firstSave.ok || !secondSave.ok || !repeated.ok) {
    throw new Error("שמירת הטיול למשתמש הראשון נכשלה.");
  }
  const countA = await Trip.countDocuments({ userId: viewerA.userId, budget: sharedBudget });
  const duplicatesBlocked =
    firstSave.id === secondSave.id && repeated.id === firstSave.id && countA === 1;

  const otherUser = await saveTrip(payload, `user:${viewerB.userId}`, viewerB.userId);
  if (otherUser.ok) {
    rememberTrip(otherUser.id);
  }
  const countB = await Trip.countDocuments({ userId: viewerB.userId, budget: sharedBudget });
  const sharedDetailsAllowed =
    otherUser.ok && otherUser.id !== firstSave.id && countA === 1 && countB === 1;

  const listA = await listTripsByUserId(viewerA.userId);
  const listB = await listTripsByUserId(viewerB.userId);
  const ownA = await getTripForUser(firstSave.id, viewerA.userId);
  const blockedB = await getTripForUser(firstSave.id, viewerB.userId);
  const blockedA = otherUser.ok
    ? await getTripForUser(otherUser.id, viewerA.userId)
    : { ok: false as const, code: "database" as const };
  const missingUser = new mongoose.Types.ObjectId().toHexString();
  const foreignList = await listTripsByUserId(missingUser);
  const foreignRead = await getTripForUser(firstSave.id, missingUser);
  const invalidList = await listTripsByUserId("from-the-client");
  const separated =
    listA.ok &&
    listB.ok &&
    listA.trips.length === 1 &&
    listB.trips.length === 1 &&
    listA.trips[0]?.id === firstSave.id &&
    listB.trips[0]?.id === (otherUser.ok ? otherUser.id : "") &&
    !listA.trips.some((item) => item.id === (otherUser.ok ? otherUser.id : firstSave.id)) &&
    ownA.ok &&
    ownA.trip?.id === firstSave.id &&
    blockedB.ok &&
    blockedB.trip === null &&
    blockedA.ok &&
    blockedA.trip === null &&
    foreignList.ok &&
    foreignList.trips.length === 0 &&
    foreignRead.ok &&
    foreignRead.trip === null &&
    !invalidList.ok &&
    invalidList.code === "invalid";

  const legacy = await saveTrip(trip(sharedBudget + 1), `guest:legacy-${crypto.randomUUID()}`);
  if (legacy.ok) {
    rememberTrip(legacy.id);
  }
  const legacyDocument = legacy.ok ? await Trip.findById(legacy.id) : null;
  const listsAfterLegacyA = await listTripsByUserId(viewerA.userId);
  const listsAfterLegacyB = await listTripsByUserId(viewerB.userId);
  const legacyRead = legacy.ok ? await getTripForUser(legacy.id, viewerA.userId) : null;
  const legacyHidden =
    legacy.ok &&
    legacyDocument?.userId == null &&
    listsAfterLegacyA.ok &&
    listsAfterLegacyB.ok &&
    listsAfterLegacyA.trips.every((item) => item.id !== legacy.id) &&
    listsAfterLegacyB.trips.every((item) => item.id !== legacy.id) &&
    legacyRead?.ok === true &&
    legacyRead.trip === null;

  const invalidSave = await saveTrip(trip(sharedBudget + 2, "יעד לא חוקי"), "guest:invalid", "from-the-client");
  const stray = await Trip.findOne({ destination: "יעד לא חוקי", budget: sharedBudget + 2 });
  if (stray) {
    rememberTrip(stray.id);
  }

  const visibleText = JSON.stringify({ listA, listB, ownA, blockedB });
  const leaked =
    visibleText.includes(password) ||
    visibleText.includes(sessionA.token) ||
    visibleText.includes(sessionB.token) ||
    visibleText.includes("dedupeKey");

  console.log(
    JSON.stringify({
      duplicatesBlocked,
      sharedDetailsAllowed,
      separated,
      legacyHidden,
      invalidUserRejected: !invalidSave.ok && invalidSave.code === "invalid" && stray === null,
      leaked,
    }),
  );

  if (
    !duplicatesBlocked ||
    !sharedDetailsAllowed ||
    !separated ||
    !legacyHidden ||
    invalidSave.ok ||
    stray !== null ||
    leaked
  ) {
    process.exitCode = 1;
  }
} catch (error) {
  console.log(JSON.stringify({ failed: true, message: redact(error instanceof Error ? error.message : error) }));
  process.exitCode = 1;
} finally {
  try {
    const removed: boolean[] = [];
    for (const id of tripIds) {
      await deleteTripById(id);
      const after = await getTripById(id);
      removed.push(after.ok && after.trip === null);
    }
    for (const id of sessionIds) {
      await deleteSessionById(id);
      removed.push((await Session.findById(id)) === null);
    }
    for (const id of userIds) {
      await deleteUserById(id);
      removed.push((await User.findById(id)) === null);
    }
    if (tripIds.length > 0 || userIds.length > 0) {
      console.log(
        JSON.stringify({
          removed: removed.every(Boolean),
          trips: tripIds.length,
          sessions: sessionIds.length,
          users: userIds.length,
        }),
      );
      if (!removed.every(Boolean)) {
        process.exitCode = 1;
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}
