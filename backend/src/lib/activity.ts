import { randomUUID } from "crypto";
import type { ActivityEvent } from "../types/handover";
import { putActivityEvent } from "./dynamo";

export async function recordActivityEvent(
  event: Omit<ActivityEvent, "event_id" | "event_timestamp">
): Promise<ActivityEvent> {
  const fullEvent: ActivityEvent = {
    ...event,
    event_id: randomUUID(),
    event_timestamp: new Date().toISOString(),
  };

  await putActivityEvent(fullEvent);
  return fullEvent;
}
