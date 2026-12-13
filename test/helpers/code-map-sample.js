// The sample project of the code map's tests (docs/specs/code-map.md, Test plan): JavaScript, Python, C#, a language with no
// row (.rb) and a document, in a real git repository (folder with spaces and non-ASCII letters). One template per test file
// (projectTemplate); `copy(t)` takes a private copy and commits FILES in it. Numbers the tests rely on:
//   esc      src/lib/shared.js:2  comment "escape html text"  5 users: a, b, c (CRLF), e imports; d through the re-export src/lib/index.js
//   copyTree src/lib/shared.js:4  no comment                  3 users: a, b, c
//   LIMIT    src/lib/shared.js:6  comment "the page size"     2: a imports, mention.js holds the name
//   tidy     src/lib/private.js:2 comment "trim the ends"     1 user: a (only listed when its folder is named)
//   render   four homes src/r1.js..r4.js, each used by one file u1..u4 only
//   slugify  pkg/util.py:2 "make a url slug"                  4 users: pkg/main.py (.util), pkg/sub/deep.py (..util), app.py (pkg.util), cli.py (through pkg/__init__.py)
//   Greeter  cs/Greeter.cs:3 "Greets a customer by name"      3 users by name: cs/Program.cs, cs/Menu.cs, cs/Report.cs
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { projectTemplate, ROOT } = require("./project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const homes = Object.fromEntries([1, 2, 3, 4].flatMap((n) => [
  [`src/r${n}.js`, `function render() { return ${n}; }\nmodule.exports = { render };\n`],
  [`src/u${n}.js`, `const { render } = require("./r${n}");\nmodule.exports = render;\n`],
]));

const FILES = {
  "src/lib/shared.js": "// escape html text\nfunction esc(text) { return String(text); }\n\nfunction copyTree(from, to) { return [from, to]; }\n// the page size\nconst LIMIT = 20;\nmodule.exports = { esc, copyTree, LIMIT };\n",
  "src/lib/index.js": "module.exports = require(\"./shared\");\n",
  "src/lib/private.js": "// trim the ends\nfunction tidy(text) { return text.trim(); }\nmodule.exports = { tidy };\n",
  "src/a.js": "const { esc, copyTree, LIMIT } = require(\"./lib/shared\");\nconst { tidy } = require(\"./lib/private\");\nmodule.exports = [esc, copyTree, LIMIT, tidy];\n",
  "src/b.js": "const { esc, copyTree } = require(\"./lib/shared\");\nmodule.exports = [esc, copyTree];\n",
  "src/c.js": "const { esc, copyTree } = require(\"./lib/shared\");\r\nmodule.exports = [esc, copyTree];\r\n",
  "src/d.js": "const { esc } = require(\"./lib\");\nmodule.exports = esc;\n",
  "src/e.js": "import { esc } from \"./lib/shared.js\";\nexport default esc;\n",
  "src/mention.js": "// LIMIT is the page size\nmodule.exports = \"LIMIT\";\n",
  "src/dyn.js": "module.exports = (name) => require(\"./lib/\" + name);\n",
  "src/gone.js": "module.exports = 1; // a test deletes this file from disk, git still lists it\n",
  ...homes,
  "test/shared.test.js": "const { esc } = require(\"../src/lib/shared\");\nesc(\"x\");\n",
  "pkg/__init__.py": "from .util import *\n",
  "pkg/util.py": "# make a url slug\ndef slugify(text):\n    return text.lower()\n",
  "pkg/main.py": "from .util import slugify\nprint(slugify('A'))\n",
  "pkg/sub/__init__.py": "",
  "pkg/sub/deep.py": "from ..util import slugify\nprint(slugify('B'))\n",
  "app.py": "from pkg.util import slugify\nprint(slugify('C'))\n",
  "cli.py": "from pkg import slugify\nprint(slugify('D'))\n",
  "cs/Greeter.cs": "namespace Shop;\n// Greets a customer by name\npublic class Greeter { }\n",
  "cs/Program.cs": "using Shop;\nvar g = new Greeter();\n",
  "cs/Menu.cs": "using Shop;\nvar m = new Greeter();\n",
  "cs/Report.cs": "using Shop;\nvar r = new Greeter();\n",
  "rb/a.rb": "puts 1\n", "rb/b.rb": "puts 2\n", "rb/c.rb": "puts 3\n",
  "docs/notes.md": "The helper in `src/lib/shared.js` escapes text.\n",
};

const put = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };

/** { copy(t), dispose() }: copy(t) -> { main, git, put(file, text), run(args, options), lines(run) } on a committed copy of FILES */
function makeSample() {
  const template = projectTemplate();
  return {
    dispose: () => template.dispose(),
    copy(t) {
      const p = template.copy(t);
      for (const [file, text] of Object.entries(FILES)) put(p.main, file, text);
      p.git("add", "-A");
      p.git("commit", "-q", "-m", "sample");
      p.put = (file, text) => put(p.main, file, text);
      /** `trickster map <args>` from the sample (a child outside the checkout); { status, stdout, stderr } */
      p.run = (args, options = {}) => spawnSync(process.execPath, [CLI, "map", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, ...options });
      p.lines = (run) => String(run.stdout).split("\n").filter((line) => line !== ""); // a \r left in a line is a bug the tests see
      return p;
    },
  };
}

module.exports = { makeSample, FILES, put };
