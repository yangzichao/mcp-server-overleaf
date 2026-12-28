import type { SourceLocation } from "../source/scannedSource.js";
import type { KeyOccurrence } from "./keyOccurrence.js";
import type { DuplicateKey, UndefinedKey } from "./referenceCheckReport.js";

/**
 * The set arithmetic behind the reference check: uses with no definition, definitions made
 * twice, and definitions never used.
 */

interface KeyDefinition {
  readonly key: string;
  readonly location: SourceLocation;
  /** Definitions whose comparable keys are equal define the same thing; the key itself by default. */
  readonly comparableKey?: string;
}

function groupBy<Item>(items: readonly Item[], groupName: (item: Item) => string): Item[][] {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const name = groupName(item);
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return [...groups.values()];
}

export function findDuplicateDefinitions(definitions: readonly KeyDefinition[]): DuplicateKey[] {
  return groupBy(definitions, ({ key, comparableKey }) => comparableKey ?? key)
    .filter((group) => group.length > 1)
    .map((group) => ({
      key: group[0]?.key ?? "",
      locations: group.map((definition) => definition.location),
    }));
}

export function findUndefinedUses(
  uses: readonly KeyOccurrence[],
  definedKeys: Iterable<string>,
  isDefined: (key: string) => boolean,
): UndefinedKey[] {
  const definedByLowerCase = new Map([...definedKeys].map((key) => [key.toLowerCase(), key]));
  return groupBy(uses, (use) => use.key)
    .filter((group) => !isDefined(group[0]?.key ?? ""))
    .map((group) => {
      const key = group[0]?.key ?? "";
      return {
        key,
        command: group[0]?.command ?? "",
        locations: group.map((occurrence) => occurrence.location),
        differsOnlyInCaseFrom: definedByLowerCase.get(key.toLowerCase()),
      };
    });
}

export function findUnusedDefinitions(
  definitions: readonly KeyOccurrence[],
  usedKeys: ReadonlySet<string>,
): string[] {
  return [...new Set(definitions.map((definition) => definition.key))].filter((key) => !usedKeys.has(key));
}
