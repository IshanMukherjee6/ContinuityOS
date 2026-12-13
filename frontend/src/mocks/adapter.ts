import type { ActivityEvent, HandoverDetailResponse } from "../../../backend/src/types/handover";
import type { HandoverApi } from "../api/workflow";
import { buildLocalFixtureReadiness } from "../features/knowledge-debt/mockData.ts";
import { getLocalSimulatorContext, runLocalSimulation } from "../features/graduation-simulator/mockEngine.ts";
import type { SimulationRequest } from "../features/graduation-simulator/types";
import { members, seedRecords } from "./fixtures.ts";

export const sessionKey = "continuityos.demo.v1.member";
export const recordsKey = "continuityos.demo.v1.handovers";
const member = (id: string | null) => members.find(m => m.id === id);
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type RecordDetail = HandoverDetailResponse;

function validRecord({ handover: h, activity, attachments }: RecordDetail) {
  const strings = (items: unknown[]) => Array.isArray(items) && items.every(item => typeof item === "string");
  const date = (value: string) => typeof value === "string" && Number.isFinite(Date.parse(value));
  return !!h && !!h.handover_id && strings([h.handover_id, h.title, h.description, h.context])
    && member(h.sender_user_id) && Array.isArray(h.recipient_user_ids) && h.recipient_user_ids.every(member)
    && ["Draft", "Shared", "Acknowledged", "Archived"].includes(h.status)
    && date(h.created_at) && date(h.updated_at)
    && (h.shared_at === null || date(h.shared_at)) && (h.acknowledged_at === null || date(h.acknowledged_at))
    && (h.requirement_ids === undefined || strings(h.requirement_ids))
    && strings(h.completed_work) && strings(h.blockers) && strings(h.decisions)
    && (!h.category || typeof h.category === "string") && (!h.priority || typeof h.priority === "string")
    && Array.isArray(h.pending_tasks) && h.pending_tasks.every(t =>
      strings([t.id, t.title, t.description, t.status]) && (t.due_date === null || typeof t.due_date === "string"))
    && Array.isArray(h.references) && h.references.every(r => strings([r.label, r.url]))
    && Array.isArray(attachments) && !attachments.length
    && Array.isArray(activity) && activity.length > 0 && activity.every(e =>
      e.handover_id === h.handover_id && member(e.actor_user_id) && date(e.event_timestamp)
      && strings([e.event_id, e.event_type]));
}

export function createDemo(storage: Store) {
  function write(records: RecordDetail[]) {
    try {
      storage.setItem(recordsKey, JSON.stringify(records));
    } catch {
      throw new Error("Cannot save demo data. Check browser storage space and permissions.");
    }
  }

  function read(): RecordDetail[] {
    const raw = storage.getItem(recordsKey);
    if (raw === null) {
      const records = seedRecords();
      write(records);
      return records;
    }
    try {
      const records: RecordDetail[] = JSON.parse(raw);
      if (Array.isArray(records) && records.length && records.every(validRecord)
          && new Set(records.map(r => r.handover.handover_id)).size === records.length) return records;
    } catch {
      // Leave invalid data intact until an explicit reset.
    }
    throw new Error("Local handovers could not be read. Use Reset demo data to restore the examples.");
  }

  const current = () => member(storage.getItem(sessionKey));
  function requireUser() {
    const user = current();
    if (!user) throw new Error("Sign in with a fictional identity first.");
    return user.id;
  }

  function find(records: RecordDetail[], id: string, actor: string) {
    const detail = records.find(r => r.handover.handover_id === id);
    const h = detail?.handover;
    if (!detail || !h || (h.sender_user_id !== actor &&
        (h.status === "Draft" || !h.recipient_user_ids.includes(actor)))) {
      throw new Error("This handover is unavailable for the selected identity.");
    }
    return detail;
  }

  function commit(records: RecordDetail[], detail: RecordDetail, actor: string, event: ActivityEvent["event_type"]) {
    const h = detail.handover;
    // Keep edit versions distinct even for two writes in the same millisecond.
    const now = new Date(Math.max(Date.now(), Date.parse(h.updated_at) + 1)).toISOString();
    h.updated_at = now;
    if (event === "created") h.created_at = now;
    if (event === "shared") h.shared_at = now;
    if (event === "acknowledged") h.acknowledged_at = now;
    detail.activity.push({
      event_id: crypto.randomUUID(), handover_id: h.handover_id,
      actor_user_id: actor, event_type: event, event_timestamp: now,
    });
    write(records);
    return h;
  }

  function summaries() {
    requireUser();
    return read().map(({ handover: { handover_id, status, acknowledged_at, requirement_ids } }) =>
      ({ handover_id, status, acknowledged_at, requirement_ids }));
  }

  const intelligence = {
    async fetchContext() { requireUser(); return getLocalSimulatorContext(); },
    async fetchReadiness() { return buildLocalFixtureReadiness(summaries()).report; },
    async fetchRequirements(departmentId?: string) {
      return buildLocalFixtureReadiness(summaries()).requirements.filter(r => !departmentId || r.department_id === departmentId);
    },
    async runSimulation(request: SimulationRequest) { return runLocalSimulation(request, summaries()); },
  };

  const api: HandoverApi = {
    async fetchHandovers(role) {
      const actor = requireUser();
      return read().map(r => r.handover).filter(h => role === "outgoing"
        ? h.sender_user_id === actor
        : h.recipient_user_ids.includes(actor) && (h.status === "Shared" || h.status === "Acknowledged")
      ).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    async fetchHandoverDetail(id) {
      const actor = requireUser();
      return find(read(), id, actor);
    },
    async saveHandoverDraft(id, input) {
      const actor = requireUser();
      const records = read();
      const now = new Date().toISOString();
      const detail: RecordDetail = id ? find(records, id, actor) : {
        handover: {
          handover_id: crypto.randomUUID(), sender_user_id: actor, recipient_user_ids: [],
          status: "Draft", title: "", description: "", priority: "Medium", context: "",
          completed_work: [], pending_tasks: [], blockers: [], decisions: [], references: [],
          created_at: now, updated_at: now, shared_at: null, acknowledged_at: null,
        },
        activity: [], attachments: [],
      };
      const h = detail.handover;
      if (h.sender_user_id !== actor || h.status !== "Draft") throw new Error("Only your own drafts can be edited.");
      if (id && input.expectedUpdatedAt !== undefined && h.updated_at !== input.expectedUpdatedAt) {
        throw new Error("This draft changed. Copy your edits and reopen the latest version.");
      }
      if (input.recipient_user_ids?.some(user => !member(user))) throw new Error("Choose a valid demo recipient.");
      if (input.requirement_ids !== undefined) {
        const valid = new Set(buildLocalFixtureReadiness([]).requirements.map(r => r.requirement_id));
        if (input.requirement_ids.length > 50 || input.requirement_ids.some(id => !valid.has(id))) {
          throw new Error("Choose a valid knowledge requirement.");
        }
        h.requirement_ids = [...new Set(input.requirement_ids)];
      }
      const fields = ["title", "description", "category", "priority", "recipient_user_ids", "context",
        "completed_work", "pending_tasks", "blockers", "decisions", "references"] as const;
      for (const field of fields) {
        if (input[field] !== undefined) Object.assign(h, { [field]: input[field] });
      }
      if (!id) records.push(detail);
      return commit(records, detail, actor, id ? "updated" : "created");
    },
    async shareHandover(id, recipients) {
      const actor = requireUser();
      const records = read();
      const detail = find(records, id, actor);
      const h = detail.handover;
      if (actor !== h.sender_user_id) throw new Error("Only the sender can share this handover.");
      if (h.status === "Shared" && JSON.stringify(recipients) === JSON.stringify(h.recipient_user_ids)) return h;
      if (h.status !== "Draft") throw new Error("Only drafts can be shared.");
      if (!h.title.trim()) throw new Error("Enter a title before sharing.");
      if (recipients.length !== 1 || recipients.some(id => !member(id)) || recipients.every(id => id === actor)) {
        throw new Error("Choose another society member as the recipient.");
      }
      if (!h.context.trim() && !h.pending_tasks.length) throw new Error("Add context or a pending task before sharing.");
      h.recipient_user_ids = recipients;
      h.status = "Shared";
      return commit(records, detail, actor, "shared");
    },
    async acknowledgeHandover(id) {
      const actor = requireUser();
      const records = read();
      const detail = find(records, id, actor);
      const h = detail.handover;
      if (!h.recipient_user_ids.includes(actor)) throw new Error("Only a recipient can acknowledge receipt.");
      if (h.status === "Acknowledged") return h;
      if (h.status !== "Shared") throw new Error("Only shared handovers can be acknowledged.");
      h.status = "Acknowledged";
      h.acknowledged_by = actor;
      return commit(records, detail, actor, "acknowledged");
    },
  };

  return {
    api, intelligence, members, current, sessionKey, recordsKey,
    organisation: "Aster Robotics Society",
    select(id: string | null) {
      if (id === null) storage.removeItem(sessionKey);
      else if (member(id)) storage.setItem(sessionKey, id);
      else throw new Error("Unknown demo identity.");
    },
    reset() { requireUser(); write(seedRecords()); },
  };
}

export type Demo = ReturnType<typeof createDemo>;
