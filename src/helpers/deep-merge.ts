import type { Proxified } from "../types";

export function deepMergeObject(magicast: Proxified<any>, object: any) {
  if (typeof object === "object" && object !== null) {
    for (const key in object) {
      const magicastValue = magicast[key];
      const objectValue = object[key];

      // Check for identity to prevent infinite recursion
      if (magicastValue === objectValue) {
        continue;
      }

      if (
        typeof magicastValue === "object"
        && magicastValue !== null
        && typeof objectValue === "object"
        && objectValue !== null
        // An array replacing an object (or vice versa) is a type change,
        // not a merge: recursing would keep the old shape and write the
        // new value's keys into it (e.g. `{ x: 1, "0": 9 }`).
        && Array.isArray(magicastValue) === Array.isArray(objectValue)
      ) {
        deepMergeObject(magicastValue, objectValue);
      }
      else {
        magicast[key] = objectValue;
      }
    }
  }
}
