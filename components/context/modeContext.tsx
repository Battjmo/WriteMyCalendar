import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
} from "react";

export type Mode = "calendar" | "text";

interface ModeState {
  mode: Mode;
}

type ModeAction = { type: "CHANGE_MODE"; payload: Mode };

interface ModeContextValue {
  state: ModeState;
  dispatch: (action: ModeAction) => void;
}

const initialState: ModeState = { mode: "calendar" };

const ModeContext = createContext<ModeContextValue>({
  state: initialState,
  dispatch: () => {},
});

const modeReducer = (state: ModeState, action: ModeAction): ModeState => {
  switch (action.type) {
    case "CHANGE_MODE":
      return { ...state, mode: action.payload };
    default:
      return state;
  }
};

export const ModeProvider = ({ children }: { children: React.ReactNode }) => {
  const [state, rawDispatch] = useReducer(modeReducer, initialState);

  useEffect(() => {
    AsyncStorage.getItem("mode")
      .then((saved) => {
        if (saved === "calendar" || saved === "text") {
          rawDispatch({ type: "CHANGE_MODE", payload: saved });
        }
      })
      .catch(() => {});
  }, []);

  // Persist every mode change so the choice survives restarts.
  const dispatch = useCallback((action: ModeAction) => {
    if (action.type === "CHANGE_MODE") {
      AsyncStorage.setItem("mode", action.payload).catch(() => {});
    }
    rawDispatch(action);
  }, []);

  return (
    <ModeContext.Provider value={{ state, dispatch }}>
      {children}
    </ModeContext.Provider>
  );
};

export const useModeContext = () => useContext(ModeContext);
