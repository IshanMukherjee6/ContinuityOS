import { createContext, useContext } from "react";
import type { Demo } from "../mocks/adapter";
import * as client from "./client";

export const DemoContext = createContext<Demo | undefined>(undefined);

export function useWorkspace() {
  const demo = useContext(DemoContext);
  return {
    demo,
    api: demo?.api ?? client,
    displayName: (id: string) => demo?.members.find(m => m.id === id)?.name ?? id,
  };
}
