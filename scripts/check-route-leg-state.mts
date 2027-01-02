import {
  initialRouteLegState,
  requestRouteMode,
  requestRouteRecommend,
  resolveRecommendSuccess,
  resolveRouteFailure,
  resolveRouteSuccess,
} from "../lib/itinerary/route-leg-state.ts";

const started = requestRouteMode(initialRouteLegState, "WALK");
const duplicateWhilePending = requestRouteMode(started.state, "DRIVE");
const recommendWhilePending = requestRouteRecommend(started.state);
const walkSuccess = resolveRouteSuccess(started.state, {
  travelMode: "WALK",
  distanceMeters: 900,
  durationSeconds: 720,
});
const sameModeAgain = requestRouteMode(walkSuccess, "WALK");
const switchToDrive = requestRouteMode(walkSuccess, "DRIVE");
const driveSuccess = resolveRouteSuccess(switchToDrive.state, {
  travelMode: "DRIVE",
  distanceMeters: 3200,
  durationSeconds: 480,
});
const switchBackToWalk = requestRouteMode(driveSuccess, "WALK");
const failedStart = requestRouteMode(initialRouteLegState, "TRANSIT");
const failed = resolveRouteFailure(failedStart.state, "לא נמצא מסלול מתאים בין המקומות.");
const retry = requestRouteMode(failed, "TRANSIT");
const stale = resolveRouteSuccess(switchToDrive.state, {
  travelMode: "WALK",
  distanceMeters: 900,
  durationSeconds: 720,
});
const recommendStart = requestRouteRecommend(initialRouteLegState);
const recommendSuccess = resolveRecommendSuccess(
  recommendStart.state,
  { travelMode: "WALK", distanceMeters: 900, durationSeconds: 720 },
  "ההליכה קצרה מ-15 דקות ויש מספיק זמן עד הפעילות הבאה.",
);
const manualAfterRecommend = requestRouteMode(recommendSuccess, "WALK");

const report = {
  startsIdle:
    initialRouteLegState.selectedMode === null &&
    initialRouteLegState.pendingMode === null &&
    initialRouteLegState.result === null,
  clickStartsPending: started.shouldFetch && started.state.pendingMode === "WALK",
  duplicateIgnored: !duplicateWhilePending.shouldFetch && duplicateWhilePending.state.pendingMode === "WALK",
  recommendBlockedWhilePending: !recommendWhilePending.shouldFetch,
  successShowsWalk: walkSuccess.result?.travelMode === "WALK" && walkSuccess.pendingMode === null,
  sameDisplayedModeNoFetch: !sameModeAgain.shouldFetch && sameModeAgain.state.result?.travelMode === "WALK",
  switchClearsPrevious: switchToDrive.shouldFetch && switchToDrive.state.result === null,
  switchFetchesDrive: switchToDrive.state.pendingMode === "DRIVE",
  backToWalkFetchesAgain: switchBackToWalk.shouldFetch && switchBackToWalk.state.pendingMode === "WALK",
  errorKeepsButtons: failed.message === "לא נמצא מסלול מתאים בין המקומות." && failed.result === null,
  retryFetchesAgain: retry.shouldFetch && retry.state.pendingMode === "TRANSIT",
  staleSuccessIgnored: stale.pendingMode === "DRIVE" && stale.result === null,
  recommendStartsPending: recommendStart.shouldFetch && recommendStart.state.pendingMode === "RECOMMEND",
  recommendSuccessHighlighted: recommendSuccess.recommended && recommendSuccess.result?.travelMode === "WALK",
  manualWalkAfterRecommendFetches: manualAfterRecommend.shouldFetch,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
