import { describe, expect, it } from "vitest";

import {
  mayHaveActedOnRequest,
  OverleafWebRequestError,
  RequestNotSentError,
} from "../../../src/overleaf/web/overleafWebErrors.js";

describe("mayHaveActedOnRequest", () => {
  it.each([undefined, 500, 502, 504])("is true when the answer was lost or broken (status %s)", (status) => {
    expect(mayHaveActedOnRequest(new OverleafWebRequestError("No answer.", status))).toBe(true);
  });

  it.each([400, 403, 404, 422, 429])("is false for a refusal with status %s", (status) => {
    expect(mayHaveActedOnRequest(new OverleafWebRequestError("Refused.", status))).toBe(false);
  });

  it("is false for an error raised before anything was sent", () => {
    expect(mayHaveActedOnRequest(new RequestNotSentError("Too large."))).toBe(false);
    expect(mayHaveActedOnRequest(new Error("The file cannot be read."))).toBe(false);
  });
});
