import type { RouteTravelMode } from "@/lib/google-maps/route-types";

export type RouteLegResult = {
  travelMode: RouteTravelMode;
  distanceMeters: number;
  durationSeconds: number;
};

export type RouteLegState = {
  selectedMode: RouteTravelMode | null;
  pendingMode: RouteTravelMode | null;
  result: RouteLegResult | null;
  message: string | null;
};

export const initialRouteLegState: RouteLegState = {
  selectedMode: null,
  pendingMode: null,
  result: null,
  message: null,
};

export function requestRouteMode(
  state: RouteLegState,
  travelMode: RouteTravelMode,
): { state: RouteLegState; shouldFetch: boolean } {
  if (state.pendingMode) {
    return { state, shouldFetch: false };
  }

  if (state.selectedMode === travelMode && state.result && !state.message) {
    return { state, shouldFetch: false };
  }

  return {
    state: {
      selectedMode: travelMode,
      pendingMode: travelMode,
      result: null,
      message: null,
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
  };
}

export function resolveRouteFailure(state: RouteLegState, message: string): RouteLegState {
  if (!state.pendingMode) {
    return state;
  }

  return {
    selectedMode: state.selectedMode,
    pendingMode: null,
    result: null,
    message,
  };
}
