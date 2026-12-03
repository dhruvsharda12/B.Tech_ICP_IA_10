import { sendSuccess } from "../utils/apiResponse.js";
export function healthCheck(req, res) {
  sendSuccess(res, { status: "ok", timestamp: new Date().toISOString() }, "TeamUp API is healthy");
}
