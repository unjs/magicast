import type { Proxified } from "../types";

// These have no enumerable keys to merge, so they are assigned as a whole
function isMergeable(value: any) {
  return (
    typeof value === "object"
    && value !== null
    && ![RegExp, Date, Map, Set].some(type => value instanceof type)
  );
}

export function deepMergeObject(magicast: Proxified<any>, object: any) {
  if (typeof object === "object" && object !== null) {
    for (const key in object) {
      const magicastValue = magicast[key];
      const objectValue = object[key];

      // Check for identity to prevent infinite recursion
      if (magicastValue === objectValue) {
        continue;
      }

      if (isMergeable(magicastValue) && isMergeable(objectValue)) {
        deepMergeObject(magicastValue, objectValue);
      }
      else {
        magicast[key] = objectValue;
      }
    }
  }
}
