"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordActivityEvent = recordActivityEvent;
const crypto_1 = require("crypto");
const dynamo_1 = require("./dynamo");
async function recordActivityEvent(event) {
    const fullEvent = {
        ...event,
        event_id: (0, crypto_1.randomUUID)(),
        event_timestamp: new Date().toISOString(),
    };
    await (0, dynamo_1.putActivityEvent)(fullEvent);
    return fullEvent;
}
//# sourceMappingURL=activity.js.map