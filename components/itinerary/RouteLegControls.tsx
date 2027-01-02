"use client";

import { useRef, useState } from "react";
import { computeRouteAction } from "@/app/actions/compute-route";
import { recommendRouteAction } from "@/app/actions/recommend-route";
import { PendingMark } from "@/components/auth/PendingMark";
import { RouteModeIcon } from "@/components/itinerary/RouteModeIcon";
import { routeTravelModes, type RouteTravelMode } from "@/lib/google-maps/route-types";
import {
  driveTimeDisclaimer,
  formatLateArrivalWarning,
  formatRouteResultLine,
  missingScheduleRecommendMessage,
  routeTravelModeLabels,
} from "@/lib/itinerary/route-display";
import { durationSecondsToMinutes, readRouteGap, routeFitsSchedule } from "@/lib/itinerary/route-gap";
import {
  initialRouteLegState,
  requestRouteMode,
  requestRouteRecommend,
  resolveRecommendSuccess,
  resolveRouteFailure,
  resolveRouteSuccess,
  type RouteLegState,
} from "@/lib/itinerary/route-leg-state";

export function RouteLegControls({
  tripId,
  date,
  part,
  index,
  transitEnabled,
  transitMessage,
  originStartTime,
  originEndTime,
  originDurationMinutes,
  destinationStartTime,
}: {
  tripId: string;
  date: string;
  part: "morning" | "afternoon" | "evening";
  index: number;
  transitEnabled: boolean;
  transitMessage: string | null;
  originStartTime: string;
  originEndTime: string | null;
  originDurationMinutes: number | null;
  destinationStartTime: string;
}) {
  const [state, setState] = useState<RouteLegState>(initialRouteLegState);
  const stateRef = useRef(state);
  const pendingRef = useRef(false);
  const gap = readRouteGap(
    date,
    {
      startTime: originStartTime,
      endTime: originEndTime,
      durationMinutes: originDurationMinutes,
    },
    destinationStartTime,
  );

  function commit(next: RouteLegState) {
    stateRef.current = next;
    setState(next);
  }

  async function onSelect(travelMode: RouteTravelMode) {
    if (travelMode === "TRANSIT" && !transitEnabled) {
      return;
    }

    const next = requestRouteMode(stateRef.current, travelMode);
    if (!next.shouldFetch || pendingRef.current) {
      return;
    }

    pendingRef.current = true;
    commit(next.state);

    try {
      const result = await computeRouteAction({
        tripId,
        date,
        part,
        index,
        travelMode,
      });

      if (
        result.travelMode &&
        result.distanceMeters !== null &&
        result.durationSeconds !== null &&
        !result.message
      ) {
        commit(
          resolveRouteSuccess(stateRef.current, {
            travelMode: result.travelMode,
            distanceMeters: result.distanceMeters,
            durationSeconds: result.durationSeconds,
          }),
        );
        return;
      }

      commit(resolveRouteFailure(stateRef.current, result.message ?? "חישוב ההגעה אינו זמין כרגע."));
    } catch {
      commit(resolveRouteFailure(stateRef.current, "חישוב ההגעה אינו זמין כרגע."));
    } finally {
      pendingRef.current = false;
    }
  }

  async function onRecommend() {
    const next = requestRouteRecommend(stateRef.current);
    if (!next.shouldFetch || pendingRef.current) {
      return;
    }

    if (!gap.ok) {
      commit({
        selectedMode: null,
        pendingMode: null,
        result: null,
        message: missingScheduleRecommendMessage,
        recommended: false,
        explanation: null,
      });
      return;
    }

    pendingRef.current = true;
    commit(next.state);

    try {
      const result = await recommendRouteAction({
        tripId,
        date,
        part,
        index,
      });

      if (
        result.recommended &&
        result.travelMode &&
        result.distanceMeters !== null &&
        result.durationSeconds !== null &&
        result.explanation
      ) {
        commit(
          resolveRecommendSuccess(
            stateRef.current,
            {
              travelMode: result.travelMode,
              distanceMeters: result.distanceMeters,
              durationSeconds: result.durationSeconds,
            },
            result.explanation,
          ),
        );
        return;
      }

      commit(
        resolveRouteFailure(
          stateRef.current,
          result.message ?? result.explanation ?? "אין מספיק זמן בין הפעילויות למעבר סביר.",
        ),
      );
    } catch {
      commit(resolveRouteFailure(stateRef.current, "חישוב ההגעה אינו זמין כרגע."));
    } finally {
      pendingRef.current = false;
    }
  }

  const pending = state.pendingMode !== null;
  const recommending = state.pendingMode === "RECOMMEND";
  const resultLine =
    state.result &&
    formatRouteResultLine(state.result.travelMode, state.result.durationSeconds, state.result.distanceMeters);
  const durationMinutes = state.result ? durationSecondsToMinutes(state.result.durationSeconds) : null;
  const lateWarning =
    state.result && gap.ok && durationMinutes !== null && !routeFitsSchedule(state.result.durationSeconds, gap.gapMinutes)
      ? formatLateArrivalWarning(durationMinutes, gap.gapMinutes)
      : null;

  return (
    <div className="min-w-0 rounded-2xl bg-mist px-4 py-3 ring-1 ring-line">
      <p className="text-xs font-semibold text-sky-deep">הגעה לפעילות הבאה</p>
      <div
        role="group"
        aria-label="בחירת אמצעי הגעה"
        aria-busy={pending}
        className="mt-2 flex flex-wrap gap-2"
      >
        <button
          type="button"
          onClick={() => onRecommend()}
          disabled={pending}
          aria-busy={recommending}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy px-3 text-sm font-medium text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
        >
          {recommending ? <PendingMark /> : null}
          {recommending ? "ממליצים..." : "המלץ לי"}
        </button>
        {routeTravelModes.map((mode) => {
          const selected = state.selectedMode === mode;
          const modePending = state.pendingMode === mode;
          const transitDisabled = mode === "TRANSIT" && !transitEnabled;
          const disabled = pending || transitDisabled;

          return (
            <button
              key={mode}
              type="button"
              onClick={() => onSelect(mode)}
              disabled={disabled}
              aria-pressed={selected}
              aria-busy={modePending}
              title={transitDisabled && transitMessage ? transitMessage : undefined}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors disabled:opacity-60 ${
                selected
                  ? "bg-navy text-white"
                  : "bg-paper text-navy ring-1 ring-line hover:bg-sky-soft"
              }`}
            >
              {modePending ? <PendingMark /> : <RouteModeIcon mode={mode} />}
              {modePending ? "מחשבים..." : routeTravelModeLabels[mode]}
            </button>
          );
        })}
      </div>
      {!transitEnabled && transitMessage ? (
        <p className="mt-2 text-sm text-muted">{transitMessage}</p>
      ) : null}
      {pending ? (
        <p role="status" className="mt-2 text-sm text-muted">
          {recommending ? "בודקים את אמצעי ההגעה המתאים..." : "מחשבים את זמן ההגעה..."}
        </p>
      ) : null}
      {resultLine ? (
        <div className="mt-3 rounded-xl bg-paper p-3 ring-1 ring-line">
          {state.recommended && state.result ? (
            <p className="text-xs font-semibold text-sky-deep">
              מומלץ: {routeTravelModeLabels[state.result.travelMode]}
            </p>
          ) : null}
          {state.explanation ? <p className="mt-1 text-sm text-muted">{state.explanation}</p> : null}
          <p role="status" className="mt-1 text-sm font-medium text-navy">
            {resultLine}
          </p>
          {state.result?.travelMode === "DRIVE" ? (
            <p className="mt-2 text-sm text-muted">{driveTimeDisclaimer}</p>
          ) : null}
          <p className="mt-2 text-xs text-muted" translate="no">
            Google Maps
          </p>
        </div>
      ) : null}
      {lateWarning ? (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          {lateWarning}
        </p>
      ) : null}
      {state.message ? (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
