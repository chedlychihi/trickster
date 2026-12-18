// Recursive schema validation; each caller supplies its extension schema.
module.exports = (EXTENSION) => {
  const KINDS = Object.keys(EXTENSION);
  const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  /** Pushes "<key path>: <problem>" for every way `value` breaks `spec` */
  function check(spec, value, at, errors) {
    const fail = (problem) => errors.push(`${at}: ${problem}`);
    switch (spec.type) {
      case "union": { if (!spec.items.some((item) => { const bad = []; check(item, value, at, bad); return !bad.length; })) return fail("must be a string or list of strings"); break; }
      case "disabled": return value === false ? undefined : check(spec.item, value, at, errors);
      case "nullable": return value === null ? undefined : check(spec.item, value, at, errors);
      case "string": if (typeof value !== "string" || !value.trim()) return fail("must be a non-empty string"); break;
      case "boolean": if (typeof value !== "boolean") return fail("must be true or false"); break;
      case "number": if (typeof value !== "number" || !Number.isFinite(value)) return fail("must be a positive number"); break;
      case "integer":
        if (!Number.isInteger(value) || value < spec.min || value > spec.max) return fail(spec.max === Infinity ? `must be an integer of at least ${spec.min}` : `must be an integer from ${spec.min} to ${spec.max}`);
        break;
      case "custom": errors.push(...spec.check(value, at)); break; // a rule of its own (config-pages.js): full messages
      case "enum": if (!spec.values.includes(value)) return fail(`must be one of ${spec.values.map((item) => JSON.stringify(item)).join(", ")}`); break;
      case "array":
        if (!Array.isArray(value)) return fail("must be a list");
        value.forEach((item, index) => check(spec.items, item, `${at}[${index}]`, errors));
        break;
      case "map":
        if (!isObject(value)) return fail("must be an object");
        for (const [key, item] of Object.entries(value)) {
          if (spec.keys) check(spec.keys, key, `${at}.${key}`, errors);
          check(spec.values, item, `${at}.${key}`, errors);
        }
        break;
      case "extension": {
        if (!isObject(value)) return fail("must be an object");
        if (!Object.hasOwn(EXTENSION, value.kind)) return errors.push(`${at}.kind: must be one of ${KINDS.join(", ")}`);
        const { kind, ...rest } = value;
        return check(EXTENSION[kind], rest, at, errors);
      }
      case "object":
        if (!isObject(value)) return fail("must be an object");
        for (const key of Object.keys(value)) if (!Object.hasOwn(spec.keys, key)) errors.push(`${at ? `${at}.` : ""}${key}: unknown key${at === "prGate" ? " (CI and proof settings are per profile: prGate.profiles.<name>.ci.parallel, .proof)" : ""}`);
        for (const [key, child] of Object.entries(spec.keys)) {
          const where = at ? `${at}.${key}` : key;
          if (value[key] === undefined) { if (spec.required.includes(key)) errors.push(`${where}: missing`); }
          else check(child, value[key], where, errors);
        }
        break;
      default: throw new Error(`config schema: unknown type ${spec.type}`);
    }
    if (spec.test && !spec.test(value)) fail(spec.says + (spec.showValue === false ? "" : ` (${JSON.stringify(value)})`));
    if (!at && !errors.length && value?.ui?.screenshotLane) errors.push(...require("./config-profiles").errors(value.prGate, value));
  }

  return check;
};
