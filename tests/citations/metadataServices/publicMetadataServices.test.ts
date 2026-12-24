import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createPublicMetadataServices } from "../../../src/citations/metadataServices/publicMetadataServices.js";
import { loadCitationLookupEndpoints } from "../../../src/config/citationLookupConfiguration.js";
import { FakeMetadataServices } from "../../integration/fakeMetadataServices.js";

describe("looking a DOI up at doi.org", () => {
  let fake: FakeMetadataServices;

  beforeEach(async () => {
    fake = await FakeMetadataServices.start();
  });

  afterEach(async () => {
    await fake.stop();
  });

  const lookupDoi = (doi: string) =>
    createPublicMetadataServices(loadCitationLookupEndpoints(fake.environment()), () =>
      Promise.resolve(),
    ).lookupDoi(doi);

  it("says a DOI does not exist only when doi.org itself does not know it", async () => {
    fake.doisUnknownToTheirAgency.add("10.5555/agency");

    expect(await lookupDoi("10.5555/nowhere")).toEqual({
      outcome: "not-found",
      detail: "doi.org has no such DOI",
    });
    expect(await lookupDoi("10.5555/agency")).toEqual({
      outcome: "unavailable",
      detail: "the DOI exists, but its registration agency answered 404, so its metadata could not be read",
    });
  });
});
