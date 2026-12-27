# One audit that finds unused files (#1303)

- `trickster audit` asks which topic, with its cost, and gives one table. Only the rows you tick change.
- `trickster map unused` lists code files that nothing imports.
- No file is called surely unused: a script cannot prove that nothing loads a file by its name. A row says why the
  file may still be used, when known, and every deletion is ticked by number.
