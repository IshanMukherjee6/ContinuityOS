import { createContext, useContext } from "react";
import type { Demo } from "../mocks/adapter";
import type { Identity } from "../auth/cognito";
import * as client from "./client";

export const DemoContext = createContext<Demo | undefined>(undefined);
export const IdentityContext = createContext<Identity | undefined>(undefined);

export function useWorkspace() {
  const demo = useContext(DemoContext);
  const identity = useContext(IdentityContext);
  return {
    demo,
    identity,
    api: demo?.api ?? client,
    intelligence: demo?.intelligence ?? client,
    displayName: (id: string) => identity?.id === id ? identity.name : demo?.members.find(m => m.id === id)?.name ?? "Society member",
  };
}
