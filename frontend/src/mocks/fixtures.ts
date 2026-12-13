import type { ActivityEvent, Handover, HandoverDetailResponse } from "../../../backend/src/types/handover";

export const members = [
  { id: "aster-lina", name: "Lina Sen", role: "Outgoing leader" },
  { id: "aster-kai", name: "Kai Rao", role: "Incoming successor" },
  { id: "aster-noor", name: "Noor Vale", role: "Technical coordinator" },
];

const [leader, successor, coordinator] = members;

type Sample = Pick<Handover, "title" | "category" | "priority" | "status" | "context"> & {
  key: string;
  completed: string;
  next: string;
  blocker?: string;
  sender?: string;
  recipient?: string;
};

const samples: Sample[] = [
  {
    key: "sponsors", title: "Sponsor outreach and negotiation", category: "Sponsorship",
    priority: "High", status: "Draft", context: "Offer workshop sponsorship before proposing naming rights.",
    completed: "Outlined two partnership tiers", next: "Review the proposal with the treasurer",
    blocker: "The society budget is awaiting approval.",
  },
  {
    key: "deployment", title: "Deployment and maintenance of the scoring display",
    category: "Technical Operations", priority: "Critical", status: "Shared",
    sender: coordinator.id, recipient: leader.id,
    context: "Run a rehearsal with sample scores before each exhibition. Keep a spare display ready.",
    completed: "Tested the scoreboard in the lab", next: "Schedule the auditorium rehearsal",
  },
  {
    key: "exhibition", title: "Annual robotics exhibition planning", category: "Event Management",
    priority: "High", status: "Shared", context: "Separate the line-following track from the visitor queue.",
    completed: "Reserved the main hall", next: "Assign two volunteers to each demo station",
    blocker: "Waiting for the final team count.",
  },
  {
    key: "vendors", title: "Vendor coordination for demo kits", category: "Technical Operations",
    priority: "Medium", status: "Draft", context: "Check the component inventory before requesting quotes.",
    completed: "Counted the reusable motors", next: "Confirm the spare sensor quantities",
  },
  {
    key: "approvals", title: "Event approval procedures", category: "Event Management",
    priority: "High", status: "Acknowledged", context: "Submit the room plan with the event brief three weeks in advance.",
    completed: "Prepared a room plan template", next: "Confirm the faculty review date",
  },
  {
    key: "lessons", title: "Lessons from the winter showcase", category: "Sponsorship",
    priority: "Low", status: "Archived", context: "Partners preferred small guided tours to a single stage announcement.",
    completed: "Collected the partner feedback", next: "Include guided tours in the next brief",
  },
];

export function seedRecords(): HandoverDetailResponse[] {
  return samples.map((sample, index) => {
    const id = "aster-" + sample.key;
    const sender = sample.sender ?? leader.id;
    const recipient = sample.recipient ?? successor.id;
    const activity: ActivityEvent[] = [];
    function log(event_type: ActivityEvent["event_type"], actor = sender) {
      const event_timestamp = new Date(Date.UTC(2026, 10, 22 - index, 8 + activity.length)).toISOString();
      activity.push({ event_id: id + "-" + event_type, handover_id: id, event_type, actor_user_id: actor, event_timestamp });
      return event_timestamp;
    }
    const created_at = log("created");
    const shared_at = sample.status === "Draft" ? null : log("shared");
    const acknowledged_at = sample.status === "Acknowledged" || sample.status === "Archived"
      ? log("acknowledged", recipient) : null;
    if (sample.status === "Archived") log("archived");
    return {
      activity, attachments: [],
      handover: {
        handover_id: id, title: sample.title, description: sample.next, category: sample.category,
        priority: sample.priority, status: sample.status, sender_user_id: sender,
        recipient_user_ids: [recipient], context: sample.context, completed_work: [sample.completed],
        pending_tasks: [{
          id: id + "-task", title: sample.next, description: "", due_date: null,
          status: sample.blocker ? "Blocked" : "Pending", owner: recipient,
        }],
        blockers: sample.blocker ? [sample.blocker] : [], decisions: [], references: [],
        created_at, shared_at, acknowledged_at, acknowledged_by: acknowledged_at ? recipient : null,
        updated_at: activity[activity.length - 1].event_timestamp,
      },
    };
  });
}
