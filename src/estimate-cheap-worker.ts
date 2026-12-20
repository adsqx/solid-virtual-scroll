import { estimateCheap, type EstimateReply, type EstimateRequest } from "./estimate-core.js";

const scope = self as unknown as {
  addEventListener(event: "message", listener: (event: MessageEvent<EstimateRequest>) => void): void;
  postMessage(reply: EstimateReply): void;
};
scope.addEventListener("message", ({ data }) => {
  try {
    scope.postMessage({id: data.id, ...estimateCheap(data)});
  } catch (error) {
    scope.postMessage({id: data.id, error: String(error)});
  }
});
