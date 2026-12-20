import {
  estimateCore,
  type EstimateReply,
  type EstimateRequest,
} from "./estimate-core.js";
const scope = self as unknown as {
  addEventListener(
    event: "message",
    listener: (event: MessageEvent<EstimateRequest>) => void,
  ): void;
  postMessage(reply: EstimateReply): void;
};
scope.addEventListener("message", async ({ data }) => {
  try {
    const result = await estimateCore(data);
    scope.postMessage({ id: data.id, ...result });
  } catch (error) {
    scope.postMessage({ id: data.id, error: String(error) });
  }
});
