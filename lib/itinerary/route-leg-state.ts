import type { RouteTravelMode } from "@/lib/google-maps/route-types";

export type RouteLegPending = RouteTravelMode | "RECOMMEND";

export type RouteLegResult = {
  travelMode: RouteTravelMode;
  distanceMeters: number;
  durationSeconds: number;
};

export type RouteLegState = {
  selectedMode: RouteTravelMode | null;
  pendingMode: RouteLegPending | null;
  result: RouteLegResult | null;
  message: string | null;
  recommended: boolean;
  explanation: string | null;
};

export const initialRouteLegState: RouteLegState = {
  selectedMode: null,
  pendingMode: null,
  result: null,
  message: null,
  recommended: false,
  explanation: null,
};

export function requestRouteMode(
  state: RouteLegState,
  travelMode: RouteTravelMode,
): { state: RouteLegState; shouldFetch: boolean } {
  if (state.pendingMode) {
    return { state, shouldFetch: false };
  }

  if (state.selectedMode === travelMode && state.result && !state.message && !state.recommended) {
    return { state, shouldFetch: false };
  }

  return {
    state: {
      selectedMode: travelMode,
      pendingMode: travelMode,
      result: null,
      message: null,
      recommended: false,
      explanation: null,
    },
    shouldFetch: true,
  };
}

export function requestRouteRecommend(state: RouteLegState): { state: RouteLegState; shouldFetch: boolean } {
  if (state.pendingMode) {
    return { state, shouldFetch: false };
  }

  return {
    state: {
      selectedMode: null,
      pendingMode: "RECOMMEND",
      result: null,
      message: null,
      recommended: false,
      explanation: null,
    },
    shouldFetch: true,
  };
}

export function resolveRouteSuccess(state: RouteLegState, result: RouteLegResult): RouteLegState {
  if (state.pendingMode !== result.travelMode) {
    return state;
  }

  return {
    selectedMode: result.travelMode,
    pendingMode: null,
    result,
    message: null,
    recommended: false,
    explanation: null,
  };
}

export function resolveRecommendSuccess(
  state: RouteLegState,
  result: RouteLegResult,
  explanation: string,
): RouteLegState {
  if (state.pendingMode !== "RECOMMEND") {
    return state;
  }

  return {
    selectedMode: result.travelMode,
    pendingMode: null,
    result,
    message: null,
    recommended: true,
    explanation,
  };
}

export function resolveRouteFailure(state: RouteLegState, message: string): RouteLegState {
  if (!state.pendingMode) {
    return state;
  }

  return {
    selectedMode: state.pendingMode === "RECOMMEND" ? null : state.selectedMode,
    pendingMode: null,
    result: null,
    message,
    recommended: false,
    explanation: null,
  };
}
