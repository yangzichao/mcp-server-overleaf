import { describe, expect, it } from "vitest";

import { collectProjectsFromOptions } from "../../../src/setup/collectSetupInputs.js";
import { parseSetupOptions } from "../../../src/setup/parseSetupOptions.js";

const FIRST_ID = "64a1b2c3d4e5f6a7b8c9d0e1";
const SECOND_ID = "65b2c3d4e5f6a7b8c9d0e1f2";

const collect = (projects: readonly string[], registered: Readonly<Record<string, string>> = {}) =>
  collectProjectsFromOptions(
    parseSetupOptions(projects.flatMap((project) => ["--project", project])),
    new Map(Object.entries(registered)),
  ).map((project) => [project.projectName, project.overleafProjectId]);

describe("collectProjectsFromOptions", () => {
  it("numbers the projects nobody named", () => {
    expect(collect([FIRST_ID, SECOND_ID])).toEqual([
      ["paper", FIRST_ID],
      ["paper2", SECOND_ID],
    ]);
  });

  it("leaves a name that another registered project already has", () => {
    expect(collect([SECOND_ID], { paper: FIRST_ID })).toEqual([["paper2", SECOND_ID]]);
  });

  it("leaves a name that another project of the same command was given", () => {
    expect(collect([FIRST_ID, `paper=${SECOND_ID}`])).toEqual([
      ["paper2", FIRST_ID],
      ["paper", SECOND_ID],
    ]);
  });

  it("finds a registered project under the name it has", () => {
    expect(collect([FIRST_ID], { thesis: FIRST_ID })).toEqual([["thesis", FIRST_ID]]);
  });

  it("refuses one name for two projects", () => {
    expect(() => collect([`paper=${FIRST_ID}`, `paper=${SECOND_ID}`])).toThrow(
      'Two different projects are called "paper".',
    );
  });
});
