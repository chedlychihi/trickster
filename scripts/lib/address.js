// The one place a password or token is taken out of a remote address before it is printed, logged or stored (#1233).
// Only for output: git itself is always given the address unchanged. scp-like `git@host:path` holds no secret.

// a scheme starts only after a non-scheme character: `\b` made a long `a.a.a.` line quadratic
const URL_USER = /(?<![a-z0-9+.-])([a-z][a-z0-9+.-]*:\/\/)([^/\s]*)@/gi;
const SSH_REFUSAL = /(^|\s)([^\s/@:'"]+):\S*@(?=[^\s/@:]+: Permission denied)/g;

/** `text` without the userinfo of its URLs, cut at the last @ before the host; ssh:// keeps the user. `mark` (a string):
 * left in the userinfo's place. ssh's own refusal names `user:password@host` without a scheme. */
function redact(text, mark) {
  const out = String(text).replace(URL_USER, (all, scheme, user) => {
    if (typeof mark === "string") return `${scheme}${mark}@`; // not a .map index
    return scheme.toLowerCase() === "ssh://" ? `${scheme}${user.split(":")[0]}@` : scheme;
  });
  return out.includes(": Permission denied") ? out.replace(SSH_REFUSAL, "$1$2@") : out;
}

/** A thrown child-process error, its quoted output redacted */
function clean(error) {
  for (const key of ["message", "stderr"]) if (error[key]) error[key] = redact(error[key]);
  return error;
}

module.exports = { redact, clean };
